// MESSAGGI: notifiche importanti per il gioco, una riga per destinatario (sezione Messaggi, pallino delle non lette).
// Scelte dell'utente (1/11/2026): Scadenze, Carte, Clan e Arena. Solo nell'app (niente email né notifiche sul telefono).
import { and, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { schema, type DB } from "@/db";
import { italianText, renderText, type StoredText } from "./notice-text";

/** Collegamento che sceglie la stagione e apre la pagina (con più stagioni aperte il messaggio porta al posto giusto) */
export const seasonLink = (seasonId: number, to: string) => `/vai-stagione/${seasonId}?to=${encodeURIComponent(to)}`;

export type MessageKind = "stagione" | "scadenza" | "portafoglio" | "carta" | "attacco" | "clan" | "arena" | "account";

export type NewMessage = {
  kind: MessageKind;
  /**
   * Frase del dizionario (es. `tx("notices.clanJoined", { nick, clan })`, con «.title» e, se serve, «.body»):
   * si salva chiave + valori e chi legge la vede nella sua lingua. Titolo e testo italiani si ricavano da qui.
   */
  text?: StoredText;
  title?: string;
  body?: string | null;
  link?: string | null;
  seasonId?: number | null;
  clanId?: number | null;
};

/**
 * Invia lo stesso messaggio a più utenti. Mai bloccante: un errore si registra e basta
 * (le notifiche si aggiungono dopo il lavoro vero del motore e delle mosse, senza poterlo fermare).
 */
export async function notify(db: DB, userIds: number[], msg: NewMessage): Promise<number> {
  const ids = [...new Set(userIds)].filter((id) => Number.isInteger(id) && id > 0);
  if (!ids.length) return 0;
  // testo italiano di sempre (colonne title/body: le legge anche una versione precedente del sito)
  const title = msg.text ? italianText({ key: `${msg.text.key}.title`, params: msg.text.params }) : (msg.title ?? "");
  const body = msg.text ? renderText("it", { key: `${msg.text.key}.body`, params: msg.text.params }) : (msg.body ?? null);
  try {
    await db.insert(schema.messages).values(
      ids.map((userId) => ({
        userId,
        kind: msg.kind,
        title: title.slice(0, 160),
        body,
        textKey: msg.text?.key ?? null,
        textParams: msg.text?.params ?? null,
        link: msg.link ?? null,
        seasonId: msg.seasonId ?? null,
        clanId: msg.clanId ?? null,
      })),
    );
    return ids.length;
  } catch (err) {
    console.error(`Messaggi non inviati (${title}):`, (err as Error).message);
    return 0;
  }
}

/** Giocatori (non bloccati, senza il Master) */
export async function playerIds(db: DB): Promise<number[]> {
  const rows = await db.select({ id: schema.users.id }).from(schema.users).where(and(ne(schema.users.role, "master"), eq(schema.users.blocked, false)));
  return rows.map((r) => r.id);
}

/**
 * Chi partecipa a una stagione: gli iscritti (e, in un'Arena, i Leader dei clan iscritti); nelle stagioni vecchie senza iscrizione tutti i giocatori.
 * Per i messaggi che riguardano solo chi gioca (es. «Regole aggiornate»: scelta dell'utente del 30/11, prima andava a tutti a ogni modifica).
 */
export async function seasonPlayerIds(db: DB, season: { id: number; enrollment: boolean }): Promise<number[]> {
  if (!season.enrollment) return playerIds(db);
  const [entries, leaders, active] = await Promise.all([
    db.select({ id: schema.seasonEntries.userId }).from(schema.seasonEntries).where(eq(schema.seasonEntries.seasonId, season.id)),
    db
      .select({ id: schema.clans.leaderId })
      .from(schema.seasonClans)
      .innerJoin(schema.clans, eq(schema.clans.id, schema.seasonClans.clanId))
      .where(eq(schema.seasonClans.seasonId, season.id)),
    playerIds(db),
  ]);
  const wanted = new Set([...entries, ...leaders].map((r) => r.id).filter((id): id is number => id != null));
  return active.filter((id) => wanted.has(id));
}

/** Il Master (o i Master) */
export async function masterIds(db: DB): Promise<number[]> {
  const rows = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.role, "master"));
  return rows.map((r) => r.id);
}

export async function unreadCount(db: DB, userId: number): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.messages)
    .where(and(eq(schema.messages.userId, userId), isNull(schema.messages.readAt)));
  return row?.n ?? 0;
}

export async function listMessages(db: DB, userId: number, opts: { onlyUnread?: boolean; limit?: number } = {}) {
  return db
    .select()
    .from(schema.messages)
    .where(and(eq(schema.messages.userId, userId), opts.onlyUnread ? isNull(schema.messages.readAt) : undefined))
    .orderBy(desc(schema.messages.id))
    .limit(opts.limit ?? 100);
}

export async function markRead(db: DB, userId: number, ids: number[] | "all") {
  await db
    .update(schema.messages)
    .set({ readAt: new Date() })
    .where(and(eq(schema.messages.userId, userId), isNull(schema.messages.readAt), ids === "all" ? undefined : inArray(schema.messages.id, ids.length ? ids : [-1])));
}
