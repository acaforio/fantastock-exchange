"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireMaster, requireUser } from "@/lib/auth";
import { notify } from "@/lib/messages";
import { deleteRadio, markRadioRead, radioAccess, radioChanges, type RadioMessage } from "@/lib/radio";
import { cleanRadioBody, radioClosedNote, radioHref, radioWait } from "@/lib/radio-rules";
import { getTranslations } from "@/i18n/server";
import { tx } from "@/lib/notice-text";
import { asTr } from "@/i18n/tr";

/** Frasi della Radio nella lingua di chi scrive (errori) */
const radioT = async () => asTr(await getTranslations("radio"));

export type RadioUpdate = { messages: RadioMessage[]; pinnedId: number | null; serverTime: string; error?: string };

async function changes(userId: number, member: boolean, seasonId: number, clanId: number, afterId: number, since: string, pinnedId: number | null): Promise<RadioUpdate> {
  const db = await getDb();
  const serverTime = new Date().toISOString();
  const sinceDate = Number.isNaN(Date.parse(since)) ? new Date(0) : new Date(since);
  const messages = await radioChanges(db, seasonId, clanId, Math.max(0, afterId | 0), sinceDate);
  const last = messages.reduce((m, x) => Math.max(m, x.id), 0);
  if (member && last) await markRadioRead(db, userId, seasonId, clanId, last);
  return { messages, pinnedId, serverTime };
}

/** La pagina aperta chiede le novità (ogni 20 secondi, solo se è visibile) e segna letto */
export async function pollRadio(seasonId: number, clanId: number, afterId: number, since: string): Promise<RadioUpdate> {
  const user = await requireUser();
  const db = await getDb();
  const access = await radioAccess(db, user, seasonId, clanId);
  if (!access) return { messages: [], pinnedId: null, serverTime: new Date().toISOString(), error: (await radioT())("noListen") };
  return changes(user.id, access.member, seasonId, clanId, afterId, since, access.pinnedId);
}

/** Un membro del clan scrive (solo con l'Arena aperta) */
export async function sendRadio(seasonId: number, clanId: number, text: string, afterId: number, since: string): Promise<RadioUpdate> {
  const user = await requireUser();
  const db = await getDb();
  const now = new Date();
  const fail = (error: string): RadioUpdate => ({ messages: [], pinnedId: null, serverTime: now.toISOString(), error });
  const [access, t] = await Promise.all([radioAccess(db, user, seasonId, clanId), radioT()]);
  if (!access) return fail(t("noWrite"));
  if (access.master) return fail(t("masterNoWrite"));
  if (!access.canWrite) return fail(radioClosedNote(access.mode, false, t));
  const clean = cleanRadioBody(text, t);
  if ("error" in clean) return fail(clean.error);
  const [last] = await db
    .select({ createdAt: schema.radioMessages.createdAt })
    .from(schema.radioMessages)
    .where(eq(schema.radioMessages.userId, user.id))
    .orderBy(desc(schema.radioMessages.id))
    .limit(1);
  const wait = radioWait(last?.createdAt, now);
  if (wait) return fail(t("slowDown", { n: Math.ceil(wait / 1000) }));
  await db.insert(schema.radioMessages).values({ seasonId, clanId, userId: user.id, body: clean.body });
  return changes(user.id, true, seasonId, clanId, afterId, since, access.pinnedId);
}

/** Cancella un messaggio: l'autore il suo, il Master qualsiasi */
export async function deleteRadioMessage(messageId: number, afterId: number, since: string): Promise<RadioUpdate> {
  const user = await requireUser();
  const db = await getDb();
  const now = new Date().toISOString();
  const t = await radioT();
  const [msg] = await db.select().from(schema.radioMessages).where(eq(schema.radioMessages.id, messageId));
  if (!msg) return { messages: [], pinnedId: null, serverTime: now, error: t("notFound") };
  const access = await radioAccess(db, user, msg.seasonId, msg.clanId);
  const own = msg.userId === user.id;
  if (!access || (!access.master && !own)) return { messages: [], pinnedId: null, serverTime: now, error: t("onlyOwn") };
  if (!msg.deletedAt) {
    await db.update(schema.radioMessages).set({ deletedAt: new Date(), deletedBy: access.master && !own ? "master" : "author" }).where(eq(schema.radioMessages.id, messageId));
  }
  let pinnedId = access.pinnedId;
  if (pinnedId === messageId) {
    await db.update(schema.seasonClans).set({ radioPinnedId: null }).where(and(eq(schema.seasonClans.seasonId, msg.seasonId), eq(schema.seasonClans.clanId, msg.clanId)));
    pinnedId = null;
  }
  return changes(user.id, access.member, msg.seasonId, msg.clanId, afterId, since, pinnedId);
}

/** Il Leader fissa in cima un messaggio (o lo toglie con messageId = null); i compagni ricevono un avviso nei Messaggi */
export async function pinRadio(seasonId: number, clanId: number, messageId: number | null, afterId: number, since: string): Promise<RadioUpdate> {
  const user = await requireUser();
  const db = await getDb();
  const now = new Date().toISOString();
  const [access, t] = await Promise.all([radioAccess(db, user, seasonId, clanId), radioT()]);
  if (!access?.leader || !access.member) return { messages: [], pinnedId: null, serverTime: now, error: t("onlyLeaderPin") };
  if (!access.canWrite) return { messages: [], pinnedId: access.pinnedId, serverTime: now, error: radioClosedNote(access.mode, false, t) };
  let body = "";
  if (messageId != null) {
    const [msg] = await db.select().from(schema.radioMessages).where(eq(schema.radioMessages.id, messageId));
    if (!msg || msg.seasonId !== seasonId || msg.clanId !== clanId || msg.deletedAt) return { messages: [], pinnedId: access.pinnedId, serverTime: now, error: t("notFound") };
    body = msg.body;
  }
  await db.update(schema.seasonClans).set({ radioPinnedId: messageId }).where(and(eq(schema.seasonClans.seasonId, seasonId), eq(schema.seasonClans.clanId, clanId)));
  if (messageId != null) {
    const members = await db.select({ userId: schema.clanMembers.userId }).from(schema.clanMembers).where(eq(schema.clanMembers.clanId, clanId));
    await notify(
      db,
      members.map((m) => m.userId).filter((id) => id !== user.id),
      {
        kind: "clan",
        seasonId,
        clanId,
        text: tx("notices.radioPinned", { nick: user.nickname, radio: { k: "radio.name" }, clan: access.clan.name, text: body.length > 160 ? `${body.slice(0, 157)}…` : body }),
        link: radioHref(clanId, seasonId),
      },
    );
  }
  return changes(user.id, true, seasonId, clanId, afterId, since, messageId);
}

/** Master → Clan: cancella tutta la Radio di un clan per un'Arena (per alleggerire il database); per confermare si scrive il nome del clan */
export async function clearRadio(_prev: { ok?: boolean; error?: string; message?: string } | undefined, formData: FormData) {
  await requireMaster();
  const db = await getDb();
  const seasonId = Number(formData.get("seasonId"));
  const clanId = Number(formData.get("clanId"));
  const [[clan], t] = await Promise.all([db.select().from(schema.clans).where(eq(schema.clans.id, clanId)), radioT()]);
  if (!clan) return { error: t("clanNotFound") };
  if (String(formData.get("confirm") ?? "").trim() !== clan.name) return { error: t("confirmName", { name: clan.name }) };
  await deleteRadio(db, clanId, seasonId);
  // la riga del canale sparisce: l'esito si mostra in cima alla pagina
  revalidatePath("/master/clan");
  redirect(`/master/clan?radio=${encodeURIComponent(clan.name)}#radio`);
}
