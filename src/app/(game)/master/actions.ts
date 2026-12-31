"use server";

import bcrypt from "bcryptjs";
import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isFactorMode, type FactorMode } from "@/lib/factor-catalog";
import { and, asc, count, eq, inArray, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireMaster, requireSeasonCreator, type CurrentUser } from "@/lib/auth";
import { getNow, getTodayNY } from "@/lib/clock";
import { getExtraClosedDays, setSetting } from "@/lib/settings";
import { buildSeasonPlan, planSessionChanges, validateSeasonParams, type SeasonParamsInput, type SeasonPlan } from "@/lib/season-plan";
import { seasonEditable } from "@/lib/season-state";
import { canManageSeason, MAX_OPEN_SEASONS_PER_PLAYER, withinSeasonLimit } from "@/lib/season-access";
import { getSessions } from "@/lib/season";
import { draftProblems } from "@/lib/draft-check";
import { closedReason } from "@/lib/calendar";
import { isCardType } from "@/lib/cards-catalog";
import type { FormState } from "@/lib/validation";
import { forgetSeasonState } from "@/lib/engine/engine";
import { masterIds, notify, playerIds, seasonLink, seasonPlayerIds } from "@/lib/messages";
import { deleteRadio } from "@/lib/radio";
import { getFormat, getTranslations } from "@/i18n/server";
import { asTr } from "@/i18n/tr";
import { closedReasonText } from "@/lib/calendar";
import { newsRow, tx as txt, type TextValue } from "@/lib/notice-text";

/** Errori e conferme nella lingua di chi clicca (i messaggi della campanella e le notizie restano in italiano fino alla fase 4) */
const masterT = async () => asTr(await getTranslations("masterActions"));
/** Controlli dei parametri nella lingua di chi clicca */
async function planMessages() {
  const [t, f] = await Promise.all([getTranslations("seasonPlan"), getFormat()]);
  return { t: asTr(t), fmtDate: (d: string) => f.fmtDate(d) };
}

// ---------------- Stagione ----------------

function readSeasonForm(formData: FormData): SeasonParamsInput & {
  name: string;
  isTest: boolean;
  fairTiming: boolean;
  benchmarkIds: number[];
  factorTeam: FactorMode;
  minMarketCap: number;
  arena: boolean;
  arenaQuorumPct: number;
  arenaVisiblePct: number;
} {
  // I campi type="number" del browser inviano sempre il punto come separatore decimale
  const toNum = (v: FormDataEntryValue | null) => {
    const t = String(v ?? "").trim().replace(",", ".");
    return t === "" ? NaN : Number(t);
  };
  const num = (k: string) => toNum(formData.get(k));
  // Take Profit Arena: solo performance (niente premi, Toro del giorno e carte, qualunque cosa arrivi dal modulo)
  const arena = formData.get("mode") === "arena";
  const factorTeam = formData.get("factorTeam");
  return {
    arena,
    arenaQuorumPct: arena ? num("arenaQuorumPct") : 40,
    arenaVisiblePct: arena ? num("arenaVisiblePct") : 50,
    name: String(formData.get("name") ?? "").trim(),
    isTest: formData.get("isTest") === "on",
    fairTiming: formData.get("fairTiming") === "on",
    minMarketCap: num("minMarketCapM") * 1e6,
    benchmarkIds: [...new Set(formData.getAll("benchmarks").map(Number).filter((n) => Number.isInteger(n) && n > 0))],
    // l'Arena non mostra benchmark
    factorTeam: !arena && isFactorMode(factorTeam) ? factorTeam : "off",
    startDate: String(formData.get("startDate") ?? ""),
    seasonDays: num("seasonDays"),
    sessionDays: num("sessionDays"),
    rebalanceDays: num("rebalanceDays"),
    numStocks: num("numStocks"),
    maxChanges: num("maxChanges"),
    rewards: arena ? [0] : formData.getAll("rewards").map(toNum),
    rewardSharePct: num("rewardSharePct"),
    dailyReward: arena ? 0 : num("dailyReward"),
    enabledCards: arena ? [] : formData.getAll("cards").map(String).filter(isCardType),
    parachuteDailyPct: num("parachuteDailyPct"),
    parachuteMaxPct: num("parachuteMaxPct"),
    spikeSigma: num("spikeSigma"),
    spikeMinPct: num("spikeMinPct"),
    optionMarkupPct: num("optionMarkupPct"),
    optionVolFloorPct: num("optionVolFloorPct"),
    optionNewStockVolPct: num("optionNewStockVolPct"),
    optionRatePct: num("optionRatePct"),
    // liquidità remunerata: spenta = quota massima 0
    cashMaxPct: formData.get("cashOn") === "on" ? num("cashMaxPct") : 0,
    cashRatePct: formData.get("cashOn") === "on" ? num("cashRatePct") : 0,
    // effetto cambio: valuta base EUR o USD (spento: prezzi in valuta locale e importi in $)
    fxEnabled: formData.get("fxEnabled") === "on",
    baseCurrency: formData.get("fxEnabled") === "on" ? String(formData.get("baseCurrency") ?? "") : "USD",
    initialCapital: num("initialCapital"),
    missingPenaltyPct: num("missingPenaltyPct"),
  };
}

type SeasonForm = ReturnType<typeof readSeasonForm>;

/** Controlli comuni a creazione e modifica; restituisce l'errore oppure i benchmark che esistono davvero nella libreria */
async function checkSeasonInput(p: SeasonForm, today: string, extra: string[]): Promise<{ error?: string; benchmarkIds: number[] }> {
  const [t, msg] = await Promise.all([masterT(), planMessages()]);
  if (!p.name || p.name.length > 60) return { error: t("nameRequired"), benchmarkIds: [] };
  if (!Number.isFinite(p.minMarketCap) || p.minMarketCap < 0) return { error: t("minCapInvalid"), benchmarkIds: [] };
  if (p.arena && !(p.arenaQuorumPct >= 1 && p.arenaQuorumPct <= 100)) return { error: t("quorum"), benchmarkIds: [] };
  if (p.arena && !(p.arenaVisiblePct >= 0 && p.arenaVisiblePct <= 100)) return { error: t("visible"), benchmarkIds: [] };
  const errors = validateSeasonParams(p, today, extra, msg);
  if (errors.length) return { error: errors.join(" · "), benchmarkIds: [] };
  // benchmark in confronto: solo quelli che esistono nella libreria
  const db = await getDb();
  const known = p.benchmarkIds.length
    ? await db.select({ id: schema.benchmarks.id }).from(schema.benchmarks).where(inArray(schema.benchmarks.id, p.benchmarkIds))
    : [];
  return { benchmarkIds: p.benchmarkIds.filter((id) => known.some((k) => k.id === id)) };
}

/** Colonne della stagione scelte nel modulo (le stesse per creazione e modifica) */
function seasonColumns(p: SeasonForm, plan: SeasonPlan, benchmarkIds: number[]) {
  return {
    name: p.name,
    isTest: p.isTest,
    fairTiming: p.fairTiming,
    startDate: plan.startDate,
    seasonDays: p.seasonDays,
    sessionDays: p.sessionDays,
    rebalanceDays: p.rebalanceDays,
    numSessions: plan.numSessions,
    numStocks: p.numStocks,
    maxChanges: p.maxChanges,
    rewards: p.rewards,
    rewardSharePct: p.rewardSharePct,
    dailyReward: p.dailyReward,
    enabledCards: p.enabledCards,
    parachuteDailyPct: p.parachuteDailyPct,
    parachuteMaxPct: p.parachuteMaxPct,
    spikeSigma: p.spikeSigma,
    spikeMinPct: p.spikeMinPct,
    optionMarkupPct: p.optionMarkupPct,
    optionVolFloorPct: p.optionVolFloorPct,
    optionNewStockVolPct: p.optionNewStockVolPct,
    optionRatePct: p.optionRatePct,
    cashMaxPct: p.cashMaxPct,
    cashRatePct: p.cashRatePct,
    fxEnabled: !!p.fxEnabled,
    baseCurrency: p.fxEnabled ? (p.baseCurrency ?? "EUR") : "USD",
    initialCapital: p.initialCapital,
    missingPenaltyPct: p.missingPenaltyPct,
    benchmarkIds,
    factorTeam: p.factorTeam,
    minMarketCap: p.minMarketCap,
    mode: p.arena ? "arena" : "classic",
    arenaQuorumPct: p.arenaQuorumPct,
    arenaVisiblePct: p.arenaVisiblePct,
  };
}

/** Chi ha fatto l'operazione, nelle notizie: «Il Master» oppure il nickname del giocatore «Privilege» */
function byWho(user: CurrentUser): TextValue {
  return user.role === "master" ? { k: "noticeParts.theMaster" } : user.nickname;
}

/** Pagina dove tornare: il Master al suo pannello, il giocatore «Privilege» alla pagina Organizza */
function homeOf(user: CurrentUser): string {
  return user.role === "master" ? "/master" : "/organizza";
}

export async function createSeason(_prev: FormState, formData: FormData): Promise<FormState> {
  // il Master e i giocatori «Privilege» aprono stagioni di ogni tipo
  const user = await requireSeasonCreator();
  const p = readSeasonForm(formData);
  const values = Object.fromEntries([...formData.entries()].map(([k, v]) => [k, String(v)]));
  const [today, extra] = await Promise.all([getTodayNY(), getExtraClosedDays()]);
  const { error, benchmarkIds } = await checkSeasonInput(p, today, extra);
  if (error) return { error, values };

  // più stagioni possono essere aperte insieme: ognuna con i suoi iscritti, sessioni e risultati
  const db = await getDb();
  if (user.role !== "master") {
    // un giocatore ha al massimo MAX_OPEN_SEASONS_PER_PLAYER stagioni aperte create da lui (il sito è pubblico)
    const [{ n }] = await db
      .select({ n: count() })
      .from(schema.seasons)
      .where(and(eq(schema.seasons.createdBy, user.id), inArray(schema.seasons.status, ["scheduled", "active", "noquorum"])));
    if (!withinSeasonLimit(user, n)) return { error: (await masterT())("tooManyOpen", { max: MAX_OPEN_SEASONS_PER_PLAYER }), values };
  }
  const plan = buildSeasonPlan(p, today, extra);
  const createdId = await db.transaction(async (tx) => {
    const [season] = await tx
      .insert(schema.seasons)
      .values({
        ...seasonColumns(p, plan, benchmarkIds),
        // gioca solo chi si iscrive con «Partecipo» (le stagioni create prima restano aperte a tutti); nell'Arena iscrive il Leader del clan
        enrollment: true,
        createdBy: user.id,
      })
      .returning({ id: schema.seasons.id });
    await tx.insert(schema.sessions).values(plan.sessions.map((s) => ({ ...s, seasonId: season.id })));
    await tx.insert(schema.events).values(newsRow(season.id, "season", txt("news.seasonOpened", { who: byWho(user), name: p.name, n: plan.numSessions })));
    return season.id;
  });
  const first = plan.sessions[0];
  await notify(db, (await playerIds(db)).filter((id) => id !== user.id), {
    kind: "stagione",
    seasonId: createdId,
    text: txt(p.arena ? "notices.newArena" : "notices.newSeason", { name: p.name, n: plan.numSessions, date: { date: first.entryDate }, time: { close: first.entryDate } }),
    link: `/guida/stagione/${createdId}`,
  });
  // stagione aperta da un giocatore: il Master lo sa e può modificarla o eliminarla
  if (user.role !== "master")
    await notify(db, await masterIds(db), {
      kind: "stagione",
      seasonId: createdId,
      text: txt("notices.seasonByPlayer", { nick: user.nickname, name: p.name }),
      link: `/master?aperta=${createdId}`,
    });
  revalidatePath("/", "layout");
  // la stagione appena creata si apre da sola nell'elenco
  redirect(`${homeOf(user)}?aperta=${createdId}`);
}

/** Stagione da gestire (modifica, eliminazione, rilancio): esiste e l'utente può gestirla (il Master tutte, il «Privilege» le sue) */
async function managedSeason(user: CurrentUser, seasonId: number) {
  const db = await getDb();
  const [season] = await db.select().from(schema.seasons).where(eq(schema.seasons.id, seasonId));
  if (!season || !canManageSeason(user, season)) return null;
  return season;
}

/**
 * Modifica dei parametri di una stagione non ancora partita (fino alla scadenza del 1° portafoglio).
 * Le sessioni si aggiornano sul posto (le bozze della sessione 1 restano); le bozze che non rispettano più le regole
 * si annullano solo con la spunta di conferma, e i loro autori ricevono un messaggio.
 */
export async function updateSeason(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireSeasonCreator();
  const values = Object.fromEntries([...formData.entries()].map(([k, v]) => [k, String(v)]));
  const [season, t] = await Promise.all([managedSeason(user, Number(formData.get("seasonId"))), masterT()]);
  if (!season) return { error: t("seasonNotFoundOwn"), values };
  const db = await getDb();
  const [sessions, now, today, extra] = await Promise.all([getSessions(season.id), getNow(), getTodayNY(), getExtraClosedDays()]);
  if (!seasonEditable(season, sessions, now)) return { error: t("deadlinePassed"), values };

  const p = readSeasonForm(formData);
  const { error, benchmarkIds } = await checkSeasonInput(p, today, extra);
  if (error) return { error, values };

  // Classica ↔ Arena: solo finché nessuno si è iscritto (rose dei clan e «Partecipo» seguono regole diverse)
  if ((p.arena ? "arena" : "classic") !== season.mode && (await hasEntries(season.id)))
    return { error: t("modeLocked"), values };

  const plan = buildSeasonPlan(p, today, extra);
  const changes = planSessionChanges(sessions, plan.sessions);
  const columns = seasonColumns(p, plan, benchmarkIds);

  // bozze della sessione 1 da ricontrollare con le regole nuove (restano segrete: il «Privilege» vede solo quante sono)
  const first = sessions.find((s) => s.number === 1)!;
  const newFirst = plan.sessions[0];
  const drafts = await db
    .select({ id: schema.portfolios.id, userId: schema.portfolios.userId, name: schema.portfolios.name, nickname: schema.users.nickname })
    .from(schema.portfolios)
    .innerJoin(schema.users, eq(schema.users.id, schema.portfolios.userId))
    .where(and(eq(schema.portfolios.sessionId, first.id), eq(schema.portfolios.status, "draft")));
  const items = drafts.length
    ? await db.select().from(schema.portfolioItems).where(inArray(schema.portfolioItems.portfolioId, drafts.map((d) => d.id)))
    : [];
  const invalid: typeof drafts = [];
  for (const d of drafts) {
    const own = items.filter((i) => i.portfolioId === d.id).map((i) => ({ symbol: i.symbol, weight: i.weight }));
    if ((await draftProblems({ ...season, ...columns }, newFirst.entryDate, now, d.name, own)).length) invalid.push(d);
  }
  if (invalid.length && formData.get("dropDrafts") !== "on") {
    const who = user.role === "master" ? ` (${invalid.map((d) => d.nickname).join(", ")})` : "";
    return { error: t("invalidDrafts", { count: invalid.length, who }), values };
  }

  await db.transaction(async (tx) => {
    await tx.update(schema.seasons).set(columns).where(eq(schema.seasons.id, season.id));
    for (const u of changes.update) await tx.update(schema.sessions).set({ ...u.values, status: "upcoming" }).where(eq(schema.sessions.id, u.id));
    if (changes.insert.length) await tx.insert(schema.sessions).values(changes.insert.map((s) => ({ ...s, seasonId: season.id })));
    if (changes.remove.length) await tx.delete(schema.sessions).where(inArray(schema.sessions.id, changes.remove));
    for (const d of invalid) {
      await tx.delete(schema.portfolios).where(eq(schema.portfolios.id, d.id));
      // anche le versioni registrate: il motore («Prezzi senza vantaggio») non deve ripescarle
      await tx.delete(schema.portfolioVersions).where(and(eq(schema.portfolioVersions.sessionId, first.id), eq(schema.portfolioVersions.userId, d.userId)));
    }
    // composizioni del Factor Team da rifare con le regole nuove (alla prossima bussata della sveglia)
    await tx.delete(schema.factorLineups).where(inArray(schema.factorLineups.sessionId, sessions.map((s) => s.id)));
    // promemoria della scadenza di nuovo possibili (le date possono essere cambiate)
    await tx.delete(schema.appSettings).where(inArray(schema.appSettings.key, sessions.map((s) => `reminder:${s.id}`)));
    await tx.insert(schema.events).values(
      newsRow(season.id, "season", txt("news.seasonEdited", { who: byWho(user), name: p.name, n: plan.numSessions, start: { date: plan.startDate }, first: { date: newFirst.entryDate } })),
    );
  });
  await forgetSeasonState(db, season.id);
  if (invalid.length) {
    await notify(db, invalid.map((d) => d.userId), {
      kind: "portafoglio",
      seasonId: season.id,
      text: txt("notices.draftRedo", { name: p.name, date: { date: newFirst.entryDate }, time: { close: newFirst.entryDate } }),
      link: seasonLink(season.id, "/portafoglio"),
    });
  }
  // solo a chi partecipa (scelta dell'utente del 30/11: a tutti, a ogni modifica, diventava un modo di riempire la campanella)
  await notify(db, (await seasonPlayerIds(db, season)).filter((id) => id !== user.id), {
    kind: "stagione",
    seasonId: season.id,
    text: txt("notices.rulesUpdated", {
      name: p.name,
      who: byWho(user),
      n: plan.numSessions,
      start: { date: plan.startDate },
      date: { date: newFirst.entryDate },
      time: { close: newFirst.entryDate },
    }),
    link: `/guida/stagione/${season.id}`,
  });
  revalidatePath("/", "layout");
  redirect(`${homeOf(user)}?aperta=${season.id}&modificata=1`);
}

/** Qualcuno si è già iscritto (giocatori con «Partecipo» o clan con la rosa)? */
async function hasEntries(seasonId: number): Promise<boolean> {
  const db = await getDb();
  const [entries, clans] = await Promise.all([
    db.select({ userId: schema.seasonEntries.userId }).from(schema.seasonEntries).where(eq(schema.seasonEntries.seasonId, seasonId)).limit(1),
    db.select({ clanId: schema.seasonClans.clanId }).from(schema.seasonClans).where(eq(schema.seasonClans.seasonId, seasonId)).limit(1),
  ]);
  return entries.length + clans.length > 0;
}

/**
 * Take Profit Arena non partita (quorum): nuova data d'inizio. Le sessioni restano le stesse (date ricalcolate),
 * con iscrizioni, rose e bozze; la stagione torna in programma.
 */
export async function relaunchArena(_prev: FormState, formData: FormData): Promise<FormState> {
  // il Master, oppure il giocatore «Privilege» che l'ha creata
  const user = await requireSeasonCreator();
  const db = await getDb();
  const [season, t, msg, f] = await Promise.all([managedSeason(user, Number(formData.get("seasonId"))), masterT(), planMessages(), getFormat()]);
  if (!season || season.status !== "noquorum") return { error: t("relaunchOnly") };
  const startDate = String(formData.get("startDate") ?? "");
  const [today, extra] = await Promise.all([getTodayNY(), getExtraClosedDays()]);
  const params = { ...season, startDate, rewards: season.rewards, enabledCards: season.enabledCards };
  const errors = validateSeasonParams(params, today, extra, msg);
  if (errors.length) return { error: errors.join(" · ") };
  const plan = buildSeasonPlan(params, today, extra);
  const sessions = await db.select().from(schema.sessions).where(eq(schema.sessions.seasonId, season.id));
  if (plan.sessions.length !== sessions.length) return { error: t("relaunchSessions") };
  await db.transaction(async (tx) => {
    for (const planned of plan.sessions) {
      const s = sessions.find((x) => x.number === planned.number)!;
      await tx.update(schema.sessions).set({ ...planned, status: "upcoming" }).where(eq(schema.sessions.id, s.id));
    }
    await tx.update(schema.seasons).set({ status: "scheduled", startDate: plan.startDate }).where(eq(schema.seasons.id, season.id));
    // promemoria della scadenza di nuovo possibili
    await tx.delete(schema.appSettings).where(inArray(schema.appSettings.key, sessions.map((s) => `reminder:${s.id}`)));
  });
  await forgetSeasonState(db, season.id);
  const entries = await db.select({ userId: schema.seasonEntries.userId }).from(schema.seasonEntries).where(eq(schema.seasonEntries.seasonId, season.id));
  const first = plan.sessions[0];
  await notify(db, [...entries.map((e) => e.userId), ...(await playerIds(db))], {
    kind: "arena",
    seasonId: season.id,
    text: txt("notices.arenaRelaunched", { season: season.name, date: { date: first.entryDate }, time: { close: first.entryDate } }),
    link: "/clan",
  });
  revalidatePath("/", "layout");
  return { ok: true, message: t("relaunched", { date: f.fmtDate(plan.startDate) }) };
}

export async function deleteSeason(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireSeasonCreator();
  const id = Number(formData.get("seasonId"));
  const confirm = String(formData.get("confirm") ?? "").trim();
  const db = await getDb();
  const [season, t] = await Promise.all([managedSeason(user, id), masterT()]);
  if (!season) return { error: t("seasonNotFound") };
  // il giocatore «Privilege» elimina le sue stagioni solo prima della partenza; dopo, solo il Master
  if (user.role !== "master" && season.status !== "noquorum") {
    const [sessions, now] = await Promise.all([getSessions(season.id), getNow()]);
    if (!seasonEditable(season, sessions, now)) return { error: t("deleteOnlyMaster") };
  }
  if (confirm !== season.name) return { error: t("confirmName", { name: season.name }) };
  await db.delete(schema.seasons).where(eq(schema.seasons.id, id));
  await forgetSeasonState(db, id);
  revalidatePath("/", "layout");
  return { ok: true, message: t("deleted") };
}

/** Fase di prova finita: cancella tutte le stagioni segnate "di prova" (con sessioni, portafogli, classifiche, carte, notizie). Gli account restano. */
export async function resetTestData(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireMaster();
  const t = await masterT();
  if (!["AZZERA", "RESET"].includes(String(formData.get("confirm") ?? "").trim().toUpperCase())) return { error: t("confirmReset") };
  const db = await getDb();
  const removed = await db.delete(schema.seasons).where(eq(schema.seasons.isTest, true)).returning({ id: schema.seasons.id, name: schema.seasons.name });
  if (!removed.length) return { error: t("noTestSeasons") };
  for (const r of removed) await forgetSeasonState(db, r.id);
  revalidatePath("/", "layout");
  // il riquadro sparisce insieme alle stagioni di prova: la conferma la mostra la pagina Master
  redirect(`/master?azzerato=${encodeURIComponent(removed.map((r) => `"${r.name}"`).join(", "))}`);
}

// ---------------- Giocatori ----------------

const WORDS = ["toro", "orso", "lupo", "squalo", "balena", "falco", "volpe", "leone", "tigre", "gufo"];

async function targetUser(userId: number, masterId: number) {
  const t = await masterT();
  if (userId === masterId) throw new Error(t("notYourself"));
  const db = await getDb();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId));
  if (!user) throw new Error(t("playerNotFound"));
  return { db, user };
}

export type PlayerActionResult = { error?: string; message?: string; tempPassword?: string };

export async function resetPassword(userId: number): Promise<PlayerActionResult> {
  const master = await requireMaster();
  try {
    const { db } = await targetUser(userId, master.id);
    const temp = `${WORDS[randomInt(WORDS.length)]}-${randomInt(1000, 10000)}`;
    await db
      .update(schema.users)
      .set({ passwordHash: await bcrypt.hash(temp, 10), mustChangePassword: true, failedLogins: 0, loginLockedUntil: null, recoveryFailed: 0, recoveryLockedUntil: null })
      .where(eq(schema.users.id, userId));
    revalidatePath("/master/giocatori");
    return { tempPassword: temp, message: (await masterT())("tempPassword") };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function setBlocked(userId: number, blocked: boolean): Promise<PlayerActionResult> {
  const master = await requireMaster();
  try {
    const { db } = await targetUser(userId, master.id);
    await db.update(schema.users).set({ blocked }).where(eq(schema.users.id, userId));
    revalidatePath("/master/giocatori");
    return { message: (await masterT())(blocked ? "blocked" : "unblocked") };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** Stato «Privilege» (dato e tolto dal Master): il giocatore può creare e gestire le sue stagioni, e continua a giocare */
export async function setPrivileged(userId: number, privileged: boolean): Promise<PlayerActionResult> {
  const master = await requireMaster();
  try {
    const { db, user } = await targetUser(userId, master.id);
    if (user.role === "master") throw new Error((await masterT())("masterCreates"));
    await db.update(schema.users).set({ privileged }).where(eq(schema.users.id, userId));
    await notify(db, [userId], {
      kind: "stagione",
      text: txt(privileged ? "notices.privilegeOn" : "notices.privilegeOff"),
      link: privileged ? "/organizza" : "/profilo",
    });
    revalidatePath("/", "layout");
    return { message: (await masterT())(privileged ? "nowPrivilege" : "nowOrdinary", { nick: user.nickname }) };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function removeCustomAvatar(userId: number): Promise<PlayerActionResult> {
  await requireMaster();
  const db = await getDb();
  await db.delete(schema.userAvatars).where(eq(schema.userAvatars.userId, userId));
  await db
    .update(schema.users)
    .set({ avatar: "a-bull:slate" })
    .where(eq(schema.users.id, userId));
  revalidatePath("/", "layout");
  return { message: (await masterT())("imageRemoved") };
}

export async function deleteUser(userId: number): Promise<PlayerActionResult> {
  const master = await requireMaster();
  try {
    const { db, user } = await targetUser(userId, master.id);
    // Leader di un clan: il ruolo passa al membro entrato prima; se era solo, il clan si scioglie (come quando l'ultimo esce)
    const led = await db.select().from(schema.clans).where(and(eq(schema.clans.leaderId, userId), ne(schema.clans.status, "dissolved")));
    for (const clan of led) {
      const [heir] = await db
        .select({ userId: schema.clanMembers.userId })
        .from(schema.clanMembers)
        .where(and(eq(schema.clanMembers.clanId, clan.id), ne(schema.clanMembers.userId, userId)))
        .orderBy(asc(schema.clanMembers.joinedAt))
        .limit(1);
      if (heir) {
        await db.update(schema.clans).set({ leaderId: heir.userId }).where(eq(schema.clans.id, clan.id));
        await notify(db, [heir.userId], { kind: "clan", clanId: clan.id, text: txt("notices.leaderAfterDelete", { clan: clan.name, nick: user.nickname }), link: `/clan/${clan.id}` });
      } else {
        await db
          .update(schema.clans)
          .set({ status: "dissolved", decidedAt: new Date(), leaderId: null, nameLower: `~${clan.id}~${clan.nameLower}`.slice(0, 40) })
          .where(eq(schema.clans.id, clan.id));
        await deleteRadio(db, clan.id);
      }
    }
    // portafogli, iscrizioni e messaggi se ne vanno con lui; le stagioni che ha creato restano e le gestisce il Master
    await db.delete(schema.users).where(eq(schema.users.id, userId));
    revalidatePath("/", "layout");
    return { message: (await masterT())("playerDeleted") };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

// ---------------- Calendario ----------------

export async function addClosedDay(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireMaster();
  const day = String(formData.get("day") ?? "");
  const [t, th] = await Promise.all([masterT(), getTranslations("holidays")]);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { error: t("dateInvalid") };
  const days = await getExtraClosedDays();
  const reason = closedReason(day, days);
  if (reason) return { error: t("alreadyClosed", { reason: closedReasonText(reason, asTr(th)) }) };
  await setSetting("extra_closed_days", [...days, day].sort());
  revalidatePath("/master/calendario");
  return { ok: true, message: t("closureAdded") };
}

export async function removeClosedDay(day: string) {
  await requireMaster();
  const days = await getExtraClosedDays();
  await setSetting(
    "extra_closed_days",
    days.filter((d) => d !== day),
  );
  revalidatePath("/master/calendario");
}
