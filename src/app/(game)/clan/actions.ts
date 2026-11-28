"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray, ne } from "drizzle-orm";
import { getDb, schema, type DB } from "@/db";
import { requireUser } from "@/lib/auth";
import { getNow } from "@/lib/clock";
import { getSessions, getOpenSeasonById } from "@/lib/season";
import { isClanLogo } from "@/lib/clan-logos";
import { CLAN_MAX_MEMBERS, QUORUM_MIN, canWithdraw, rosterCheck } from "@/lib/arena";
import { arenaEnrollOpen, arenasInRoster, arenasOfClan, getClan, getMyClanId, getSeasonClans } from "@/lib/clans";
import { masterIds, notify } from "@/lib/messages";
import { deleteRadio } from "@/lib/radio";
import { seasonState } from "@/lib/season-state";
import { remindKey, seasonLink } from "@/lib/arena-roster";
import { tx } from "@/lib/notice-text";
import { getTranslations } from "@/i18n/server";
import { asTr, type Tr } from "@/i18n/tr";

/** Errori e conferme nella lingua di chi clicca (i messaggi della campanella restano in italiano fino alla fase 4) */
const clanT = async () => asTr(await getTranslations("clanActions"));

export type ClanResult = { ok?: boolean; error?: string; message?: string } | undefined;

const done = (message: string): ClanResult => {
  revalidatePath("/", "layout");
  return { ok: true, message };
};

/**
 * Regola dell'utente (7/11/2026): creare un clan ed entrarci si può sempre (chi entra dopo la scadenza di un'Arena non la gioca).
 * Esce dal clan solo chi non è nella rosa di un'Arena aperta; un clan iscritto a un'Arena aperta non si scioglie.
 */
async function leaveBlocked(db: DB, userId: number, t: Tr): Promise<string | null> {
  const arenas = await arenasInRoster(db, userId);
  return arenas.length ? t("leaveBlocked", { list: arenas.map((a) => a.name).join(t("listJoin")) }) : null;
}

/** Ogni giocatore ha un solo ruolo (Leader di un clan o membro di un clan): spiegazione di cosa fare prima */
async function roleMessage(clanId: number, userId: number, what: string, t: Tr) {
  const clan = await getClan(clanId);
  const leader = clan?.leaderId === userId;
  return t(leader ? "roleLeader" : "roleMember", { name: clan?.name ?? "", what });
}

// ---------------- Clan ----------------

/** Nome, motto e stemma dal modulo (creazione e modifica): stesse regole */
function readClanForm(formData: FormData, t: Tr): { name: string; motto: string; logo: string; error?: string } {
  const name = String(formData.get("name") ?? "").trim().replace(/\s+/g, " ");
  const motto = String(formData.get("motto") ?? "").trim().replace(/\s+/g, " ");
  const logo = String(formData.get("logo") ?? "");
  if (name.length < 2 || name.length > 40) return { name, motto, logo, error: t("nameLength") };
  if (motto.length > 80) return { name, motto, logo, error: t("mottoLength") };
  if (!isClanLogo(logo)) return { name, motto, logo, error: t("pickCrest") };
  return { name, motto, logo };
}

/** Nome già usato da un altro clan attivo? (`exceptId` = il clan che si sta modificando) */
async function nameTaken(db: DB, name: string, exceptId?: number): Promise<boolean> {
  const rows = await db
    .select({ id: schema.clans.id })
    .from(schema.clans)
    .where(and(eq(schema.clans.nameLower, name.toLowerCase()), ne(schema.clans.status, "dissolved")));
  return rows.some((r) => r.id !== exceptId);
}

/** Un clan sciolto con lo stesso nome libera il nome (l'indice unico conta anche i clan sciolti) */
async function freeDissolvedName(tx: Pick<DB, "update">, name: string) {
  await tx.update(schema.clans).set({ nameLower: `~${Date.now()}` }).where(and(eq(schema.clans.nameLower, name.toLowerCase()), eq(schema.clans.status, "dissolved")));
}

/** Creazione libera (dalla 2.3 niente approvazione del Master): chi lo crea ne è il Leader */
export async function createClan(_prev: ClanResult, formData: FormData): Promise<ClanResult> {
  const user = await requireUser();
  const t = await clanT();
  if (user.role === "master") return { error: t("masterNoClan") };
  const { name, motto, logo, error } = readClanForm(formData, t);
  if (error) return { error };
  const db = await getDb();
  // un solo ruolo per giocatore: Leader del proprio clan oppure membro di un clan
  const current = await getMyClanId(db, user.id);
  if (current) return { error: await roleMessage(current, user.id, t("whatCreate"), t) };
  if (await nameTaken(db, name)) return { error: t("nameTaken") };
  const clanId = await db.transaction(async (tx) => {
    await freeDissolvedName(tx, name);
    const [clan] = await tx
      .insert(schema.clans)
      .values({ name, nameLower: name.toLowerCase(), motto, logo, leaderId: user.id, status: "approved", decidedAt: new Date() })
      .returning({ id: schema.clans.id });
    await tx.insert(schema.clanMembers).values({ clanId: clan.id, userId: user.id });
    return clan.id;
  });
  // il Master lo sa (solo per informazione: non deve approvare nulla)
  await notify(db, await masterIds(db), {
    kind: "clan",
    clanId,
    text: tx("notices.clanBorn", { name, nick: user.nickname, motto: motto ? { k: "noticeParts.motto", p: { motto } } : "" }),
    link: `/clan/${clanId}`,
  });
  // si va subito alla pagina del nuovo clan
  revalidatePath("/", "layout");
  redirect(`/clan/${clanId}`);
}

/** Il Leader cambia nome, motto e stemma del clan (pagine, Fondo e classifiche mostrano subito i nuovi) */
export async function updateClan(_prev: ClanResult, formData: FormData): Promise<ClanResult> {
  const user = await requireUser();
  const db = await getDb();
  const [clan, t] = await Promise.all([getClan(Number(formData.get("clanId"))), clanT()]);
  if (!clan || clan.status === "dissolved" || clan.status === "rejected") return { error: t("notFound") };
  if (clan.leaderId !== user.id) return { error: t("onlyLeaderEdit") };
  const { name, motto, logo, error } = readClanForm(formData, t);
  if (error) return { error };
  if (name === clan.name && motto === clan.motto && logo === clan.logo) return { error: t("nothingChanged") };
  if (await nameTaken(db, name, clan.id)) return { error: t("nameTaken") };
  await db.transaction(async (tx) => {
    if (name.toLowerCase() !== clan.nameLower) await freeDissolvedName(tx, name);
    await tx.update(schema.clans).set({ name, nameLower: name.toLowerCase(), motto, logo }).where(eq(schema.clans.id, clan.id));
  });
  const renamed = name !== clan.name;
  await notify(db, clan.members.map((m) => m.userId).filter((id) => id !== user.id), {
    kind: "clan",
    clanId: clan.id,
    text: tx(renamed ? "notices.clanRenamed" : "notices.clanNewLook", {
      old: clan.name,
      name,
      nick: user.nickname,
      what: {
        join: [renamed && "noticeParts.name", motto !== clan.motto && "noticeParts.motto2", logo !== clan.logo && "noticeParts.crest"]
          .filter((k): k is string => !!k)
          .map((k) => ({ k })),
        sep: ", ",
      },
    }),
    link: `/clan/${clan.id}`,
  });
  return done(t("updated"));
}

export async function joinClan(_prev: ClanResult, formData: FormData): Promise<ClanResult> {
  const user = await requireUser();
  const t = await clanT();
  if (user.role === "master") return { error: t("masterNoClan") };
  const db = await getDb();
  const clan = await getClan(Number(formData.get("clanId")));
  if (!clan || clan.status !== "approved") return { error: t("notAvailable") };
  const current = await getMyClanId(db, user.id);
  if (current) return { error: await roleMessage(current, user.id, t("whatJoin"), t) };
  if (clan.members.length >= CLAN_MAX_MEMBERS) return { error: t("full", { max: CLAN_MAX_MEMBERS }) };
  await db.insert(schema.clanMembers).values({ clanId: clan.id, userId: user.id });
  if (clan.leaderId) await notify(db, [clan.leaderId], { kind: "clan", clanId: clan.id, text: tx("notices.clanJoined", { nick: user.nickname, clan: clan.name }), link: `/clan/${clan.id}` });
  // si va subito alla pagina del clan di appartenenza
  revalidatePath("/", "layout");
  redirect(`/clan/${clan.id}`);
}

export async function leaveClan(_prev: ClanResult, formData: FormData): Promise<ClanResult> {
  const user = await requireUser();
  const db = await getDb();
  const [clanId, t] = await Promise.all([getMyClanId(db, user.id), clanT()]);
  const clan = clanId ? await getClan(clanId) : null;
  if (!clan || clan.id !== Number(formData.get("clanId"))) return { error: t("notInClan") };
  if (clan.leaderId === user.id && clan.members.length > 1) return { error: t("leaderFirst") };
  const blocked = await leaveBlocked(db, user.id, t);
  if (blocked) return { error: blocked };
  if (clan.leaderId === user.id && (await arenasOfClan(db, clan.id)).length) {
    return { error: t("leaveWouldDissolve") };
  }
  await db.delete(schema.clanMembers).where(and(eq(schema.clanMembers.clanId, clan.id), eq(schema.clanMembers.userId, user.id)));
  if (clan.leaderId === user.id) {
    // ultimo membro: il clan si scioglie
    await db.update(schema.clans).set({ status: "dissolved", decidedAt: new Date(), leaderId: null }).where(eq(schema.clans.id, clan.id));
    await deleteRadio(db, clan.id); // clan sciolto: le sue Radio si cancellano (scelta dell'utente)
    return done(t("leftDissolved", { name: clan.name }));
  }
  if (clan.leaderId) await notify(db, [clan.leaderId], { kind: "clan", clanId: clan.id, text: tx("notices.clanLeft", { nick: user.nickname, clan: clan.name }), link: `/clan/${clan.id}` });
  return done(t("left", { name: clan.name }));
}

export async function transferLeadership(_prev: ClanResult, formData: FormData): Promise<ClanResult> {
  const user = await requireUser();
  const db = await getDb();
  const [clanId, t] = await Promise.all([getMyClanId(db, user.id), clanT()]);
  const clan = clanId ? await getClan(clanId) : null;
  if (!clan || clan.leaderId !== user.id) return { error: t("onlyLeaderTransfer") };
  const to = Number(formData.get("userId"));
  const member = clan.members.find((m) => m.userId === to && m.userId !== user.id);
  if (!member) return { error: t("pickMember") };
  await db.update(schema.clans).set({ leaderId: to }).where(eq(schema.clans.id, clan.id));
  await notify(db, [to], { kind: "clan", clanId: clan.id, text: tx("notices.leaderNow", { clan: clan.name, nick: user.nickname }), link: `/clan/${clan.id}` });
  return done(t("newLeader", { nick: member.nickname }));
}

/** Scioglimento: dal Leader o dal Master, se il clan non è iscritto a un'Arena aperta */
export async function dissolveClan(_prev: ClanResult, formData: FormData): Promise<ClanResult> {
  const user = await requireUser();
  const db = await getDb();
  const [clan, t] = await Promise.all([getClan(Number(formData.get("clanId"))), clanT()]);
  if (!clan || clan.status === "dissolved") return { error: t("notFound") };
  const master = user.role === "master";
  if (!master && clan.leaderId !== user.id) return { error: t("onlyLeaderDissolve") };
  if (String(formData.get("confirm") ?? "").trim() !== clan.name) return { error: t("confirmName", { name: clan.name }) };
  if ((await arenasOfClan(db, clan.id)).length) {
    return { error: t("inArena") };
  }
  const note = String(formData.get("note") ?? "").trim().slice(0, 200) || null;
  await db.transaction(async (tx) => {
    await tx.delete(schema.clanMembers).where(eq(schema.clanMembers.clanId, clan.id));
    await tx.update(schema.clans).set({ status: "dissolved", decidedAt: new Date(), note, nameLower: `~${clan.id}~${clan.nameLower}`.slice(0, 40) }).where(eq(schema.clans.id, clan.id));
  });
  await deleteRadio(db, clan.id); // clan sciolto: le sue Radio si cancellano (scelta dell'utente)
  await notify(db, clan.members.map((m) => m.userId).filter((id) => id !== user.id), {
    kind: "clan",
    clanId: clan.id,
    text: tx("notices.clanDissolved", {
      clan: clan.name,
      by: master ? (note ? { k: "noticeParts.byMasterNote", p: { note } } : { k: "noticeParts.byMaster" }) : { k: "noticeParts.byLeader", p: { nick: user.nickname } },
    }),
    link: "/clan",
  });
  return done(t("dissolved", { name: clan.name }));
}

// ---------------- Iscrizione all'Arena ----------------

async function arenaFor(seasonId: number) {
  const season = await getOpenSeasonById(seasonId);
  if (!season || season.mode !== "arena") return null;
  const [sessions, now, clans] = await Promise.all([getSessions(season.id), getNow(), getSeasonClans(season.id)]);
  return { season, sessions, now, clans, open: arenaEnrollOpen(season, sessions, now) };
}

/** Rose degli altri clan iscritti (non esclusi) */
const otherSizes = (clans: Awaited<ReturnType<typeof getSeasonClans>>, clanId: number) => clans.filter((c) => c.clan.id !== clanId && !c.excluded).map((c) => c.roster.length);

/** Il Leader iscrive il clan (o cambia la rosa) fino alla scadenza del 1° portafoglio; la rosa deve rispettare il quorum */
export async function enrollClan(_prev: ClanResult, formData: FormData): Promise<ClanResult> {
  const user = await requireUser();
  const db = await getDb();
  const [a, t] = await Promise.all([arenaFor(Number(formData.get("seasonId"))), clanT()]);
  if (!a) return { error: t("arenaNotOpen") };
  if (!a.open) return { error: t("enrollClosed") };
  const clanId = await getMyClanId(db, user.id);
  const clan = clanId ? await getClan(clanId) : null;
  if (!clan || clan.leaderId !== user.id || clan.status !== "approved") return { error: t("onlyLeaderEnroll") };
  const picked = formData.getAll("roster").map(Number);
  const roster = clan.members.filter((m) => picked.includes(m.userId));
  const check = rosterCheck(roster.length, otherSizes(a.clans, clan.id), a.season.arenaQuorumPct);
  if (roster.length < QUORUM_MIN || !check.ok) {
    return {
      error: t("quorumFail", { largest: check.largest, need: check.need, picked: roster.length }),
    };
  }
  const before = a.clans.find((c) => c.clan.id === clan.id)?.roster.map((m) => m.userId) ?? [];
  const removed = before.filter((id) => !roster.some((m) => m.userId === id));
  const sessionIds = a.sessions.map((s) => s.id);
  await db.transaction(async (tx) => {
    await tx.insert(schema.seasonClans).values({ seasonId: a.season.id, clanId: clan.id }).onConflictDoNothing();
    if (removed.length) {
      await tx.delete(schema.seasonEntries).where(and(eq(schema.seasonEntries.seasonId, a.season.id), inArray(schema.seasonEntries.userId, removed)));
      await tx.delete(schema.portfolios).where(and(inArray(schema.portfolios.userId, removed), inArray(schema.portfolios.sessionId, sessionIds)));
    }
    for (const m of roster) {
      await tx
        .insert(schema.seasonEntries)
        .values({ seasonId: a.season.id, userId: m.userId, clanId: clan.id, joinedAt: a.now })
        .onConflictDoUpdate({ target: [schema.seasonEntries.seasonId, schema.seasonEntries.userId], set: { clanId: clan.id } });
    }
  });
  const added = roster.filter((m) => !before.includes(m.userId)).map((m) => m.userId);
  await notify(db, added, {
    kind: "arena",
    seasonId: a.season.id,
    clanId: clan.id,
    text: tx("notices.rosterAdded", { clan: clan.name, season: a.season.name }),
    link: "/portafoglio",
  });
  await notify(db, removed, { kind: "arena", seasonId: a.season.id, clanId: clan.id, text: tx("notices.rosterRemoved", { clan: clan.name, season: a.season.name }), link: `/clan/${clan.id}` });
  await warnQuorum(db, a.season, clan.id);
  return done(before.length ? t("rosterUpdated") : t("enrolled", { name: clan.name, arena: a.season.name }));
}

/** Se un clan più grande alza il quorum, avvisa i Leader dei clan che ora sono sotto */
async function warnQuorum(db: DB, season: { id: number; name: string; arenaQuorumPct: number }, changedClanId: number) {
  const clans = await getSeasonClans(season.id);
  for (const c of clans) {
    if (c.clan.id === changedClanId || c.excluded || !c.clan.leaderId) continue;
    const check = rosterCheck(c.roster.length, otherSizes(clans, c.clan.id), season.arenaQuorumPct);
    if (!check.ok) {
      await notify(db, [c.clan.leaderId], {
        kind: "arena",
        seasonId: season.id,
        clanId: c.clan.id,
        text: tx("notices.quorumRisk", { clan: c.clan.name, season: season.name, largest: check.largest, need: check.need, size: c.roster.length }),
        link: `/clan/${c.clan.id}`,
      });
    }
  }
}

/** Il Leader ritira il clan dall'Arena (prima della scadenza) */
export async function unenrollClan(_prev: ClanResult, formData: FormData): Promise<ClanResult> {
  const user = await requireUser();
  const db = await getDb();
  const [a, t] = await Promise.all([arenaFor(Number(formData.get("seasonId"))), clanT()]);
  if (!a || !a.open) return { error: t("closed") };
  const clanId = await getMyClanId(db, user.id);
  const clan = clanId ? await getClan(clanId) : null;
  if (!clan || clan.leaderId !== user.id) return { error: t("onlyLeaderUnenroll") };
  const entry = a.clans.find((c) => c.clan.id === clan.id);
  if (!entry) return { error: t("notEnrolled") };
  const ids = entry.roster.map((m) => m.userId);
  await db.transaction(async (tx) => {
    if (ids.length) await tx.delete(schema.portfolios).where(and(inArray(schema.portfolios.userId, ids), inArray(schema.portfolios.sessionId, a.sessions.map((s) => s.id))));
    await tx.delete(schema.seasonEntries).where(and(eq(schema.seasonEntries.seasonId, a.season.id), eq(schema.seasonEntries.clanId, clan.id)));
    await tx.delete(schema.seasonClans).where(and(eq(schema.seasonClans.seasonId, a.season.id), eq(schema.seasonClans.clanId, clan.id)));
  });
  await notify(db, ids.filter((id) => id !== user.id), { kind: "arena", seasonId: a.season.id, clanId: clan.id, text: tx("notices.clanWithdrawn", { clan: clan.name, season: a.season.name }), link: `/clan/${clan.id}` });
  return done(t("unenrolled"));
}

/** Un giocatore della rosa si ritira: solo prima della scadenza e solo se il clan resta nel quorum */
export async function leaveRoster(_prev: ClanResult, formData: FormData): Promise<ClanResult> {
  const user = await requireUser();
  const db = await getDb();
  const [a, t] = await Promise.all([arenaFor(Number(formData.get("seasonId"))), clanT()]);
  if (!a || !a.open) return { error: t("rosterClosed") };
  const mine = a.clans.find((c) => c.roster.some((m) => m.userId === user.id));
  if (!mine) return { error: t("notInRoster") };
  const check = canWithdraw(mine.roster.length, otherSizes(a.clans, mine.clan.id), a.season.arenaQuorumPct);
  if (!check.ok) {
    const values = { name: mine.clan.name, need: check.need, largest: check.largest };
    await notify(db, [user.id], {
      kind: "arena",
      seasonId: a.season.id,
      clanId: mine.clan.id,
      text: tx("notices.cantWithdraw", { reason: { k: "clanActions.cantWithdraw", p: values } }),
      link: `/clan/${mine.clan.id}`,
    });
    return { error: t("cantWithdraw", values) };
  }
  await db.transaction(async (tx) => {
    await tx.delete(schema.portfolios).where(and(eq(schema.portfolios.userId, user.id), inArray(schema.portfolios.sessionId, a.sessions.map((s) => s.id))));
    await tx.delete(schema.seasonEntries).where(and(eq(schema.seasonEntries.seasonId, a.season.id), eq(schema.seasonEntries.userId, user.id)));
  });
  if (mine.clan.leaderId) {
    await notify(db, [mine.clan.leaderId], { kind: "arena", seasonId: a.season.id, clanId: mine.clan.id, text: tx("notices.rosterLeft", { nick: user.nickname, season: a.season.name }), link: `/clan/${mine.clan.id}` });
  }
  return done(t("withdrawn"));
}

/**
 * «Sollecita»: il Leader manda un messaggio a un membro della rosa che non ha ancora registrato il portafoglio
 * della sessione in ribilanciamento (al massimo una volta l'ora per membro e sessione).
 */
export async function remindMember(_prev: ClanResult, formData: FormData): Promise<ClanResult> {
  const user = await requireUser();
  const db = await getDb();
  const [season, t] = await Promise.all([getOpenSeasonById(Number(formData.get("seasonId"))), clanT()]);
  if (!season || season.mode !== "arena") return { error: t("arenaNotFound") };
  const [sessions, clans, now] = await Promise.all([getSessions(season.id), getSeasonClans(season.id), getNow()]);
  const mine = clans.find((c) => c.clan.leaderId === user.id && !c.excluded);
  const targetId = Number(formData.get("userId"));
  const member = mine?.roster.find((m) => m.userId === targetId);
  if (!mine || !member) return { error: t("onlyLeaderNudge") };
  const state = seasonState(sessions, now, { fairTiming: season.fairTiming });
  const rebalance = state.rebalance;
  if (!rebalance) return { error: t("rebalanceClosed") };
  const key = remindKey(rebalance.session.id, targetId);
  const [last] = await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, key));
  if (last && now.getTime() - Date.parse(String(last.value)) < 60 * 60_000) return { error: t("nudgedRecently", { nick: member.nickname }) };
  await db
    .insert(schema.appSettings)
    .values({ key, value: now.toISOString() })
    .onConflictDoUpdate({ target: schema.appSettings.key, set: { value: now.toISOString() } });
  await notify(db, [targetId], {
    kind: "scadenza",
    seasonId: season.id,
    clanId: mine.clan.id,
    text: tx("notices.nudge", {
      nick: user.nickname,
      n: rebalance.session.number,
      season: season.name,
      clan: mine.clan.name,
      at: { at: rebalance.deadline.toISOString() },
      tail: { k: rebalance.session.number === 1 ? "noticeParts.nudgeFirst" : "noticeParts.nudgeCopy" },
    }),
    link: seasonLink(season.id, "/portafoglio"),
  });
  return done(t("nudged", { nick: member.nickname }));
}
