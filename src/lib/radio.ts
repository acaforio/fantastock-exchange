import "server-only";
// RADIO DEL CLAN: letture e controlli d'accesso comuni a pagine e azioni (regole pure in radio-rules.ts)
import { and, asc, desc, eq, gt, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { schema, type DB } from "@/db";
import type { CurrentUser } from "./auth";
import { RADIO_PAGE, radioMode, type RadioMode } from "./radio-rules";

export type RadioMessage = {
  id: number;
  userId: number | null;
  nickname: string | null;
  avatar: string | null;
  body: string;
  createdAt: string; // ISO (passa al browser)
  deletedBy: string | null; // author | master (testo nascosto)
};

export type RadioAccess = {
  season: typeof schema.seasons.$inferSelect;
  clan: typeof schema.clans.$inferSelect;
  pinnedId: number | null;
  mode: RadioMode;
  member: boolean;
  master: boolean;
  leader: boolean;
  canWrite: boolean;
};

/**
 * Chi entra nella Radio di un clan per un'Arena: i membri attuali del clan e il Master (che legge tutto e non scrive).
 * Il canale esiste solo se il clan è (o è stato) iscritto a quell'Arena. null = nessun accesso.
 */
export async function radioAccess(db: DB, user: Pick<CurrentUser, "id" | "role">, seasonId: number, clanId: number): Promise<RadioAccess | null> {
  if (!Number.isInteger(seasonId) || !Number.isInteger(clanId)) return null;
  const [row] = await db
    .select({ season: schema.seasons, clan: schema.clans, excluded: schema.seasonClans.excluded, pinnedId: schema.seasonClans.radioPinnedId })
    .from(schema.seasonClans)
    .innerJoin(schema.seasons, eq(schema.seasons.id, schema.seasonClans.seasonId))
    .innerJoin(schema.clans, eq(schema.clans.id, schema.seasonClans.clanId))
    .where(and(eq(schema.seasonClans.seasonId, seasonId), eq(schema.seasonClans.clanId, clanId), eq(schema.seasons.mode, "arena")));
  if (!row || row.clan.status === "dissolved" || row.clan.status === "rejected") return null;
  const master = user.role === "master";
  const [mem] = master
    ? [undefined]
    : await db
        .select({ userId: schema.clanMembers.userId })
        .from(schema.clanMembers)
        .where(and(eq(schema.clanMembers.clanId, clanId), eq(schema.clanMembers.userId, user.id)));
  const member = !!mem;
  if (!member && !master) return null;
  const mode = radioMode(row.season.status, row.excluded);
  return {
    season: row.season,
    clan: row.clan,
    pinnedId: row.pinnedId,
    mode,
    member,
    master,
    leader: row.clan.leaderId === user.id,
    canWrite: member && mode === "live",
  };
}

const toMessage = (r: { id: number; userId: number | null; nickname: string | null; avatar: string | null; body: string; createdAt: Date; deletedBy: string | null }): RadioMessage => ({
  id: r.id,
  userId: r.userId,
  nickname: r.nickname,
  avatar: r.avatar,
  body: r.deletedBy ? "" : r.body,
  createdAt: r.createdAt.toISOString(),
  deletedBy: r.deletedBy,
});

const columns = {
  id: schema.radioMessages.id,
  userId: schema.radioMessages.userId,
  nickname: schema.users.nickname,
  avatar: schema.users.avatar,
  body: schema.radioMessages.body,
  createdAt: schema.radioMessages.createdAt,
  deletedBy: schema.radioMessages.deletedBy,
};

/** Gli ultimi messaggi del canale (dal più vecchio al più nuovo) */
export async function listRadio(db: DB, seasonId: number, clanId: number, limit = RADIO_PAGE): Promise<RadioMessage[]> {
  const rows = await db
    .select(columns)
    .from(schema.radioMessages)
    .leftJoin(schema.users, eq(schema.users.id, schema.radioMessages.userId))
    .where(and(eq(schema.radioMessages.seasonId, seasonId), eq(schema.radioMessages.clanId, clanId)))
    .orderBy(desc(schema.radioMessages.id))
    .limit(limit);
  return rows.reverse().map(toMessage);
}

/** Novità dal browser: messaggi dopo `afterId` e messaggi cancellati dopo `since` */
export async function radioChanges(db: DB, seasonId: number, clanId: number, afterId: number, since: Date): Promise<RadioMessage[]> {
  const rows = await db
    .select(columns)
    .from(schema.radioMessages)
    .leftJoin(schema.users, eq(schema.users.id, schema.radioMessages.userId))
    .where(
      and(
        eq(schema.radioMessages.seasonId, seasonId),
        eq(schema.radioMessages.clanId, clanId),
        or(gt(schema.radioMessages.id, afterId), gt(schema.radioMessages.deletedAt, since)),
      ),
    )
    .orderBy(asc(schema.radioMessages.id))
    .limit(RADIO_PAGE);
  return rows.map(toMessage);
}

/** Segna letto il canale fino al messaggio `lastId` (mai indietro) */
export async function markRadioRead(db: DB, userId: number, seasonId: number, clanId: number, lastId: number) {
  if (!lastId) return;
  await db
    .insert(schema.radioReads)
    .values({ seasonId, clanId, userId, lastReadId: lastId })
    .onConflictDoUpdate({
      target: [schema.radioReads.seasonId, schema.radioReads.clanId, schema.radioReads.userId],
      set: { lastReadId: sql`greatest(${schema.radioReads.lastReadId}, ${lastId})` },
    });
}

/**
 * Messaggi non letti per canale (solo Arene aperte e clan del giocatore; non contano i propri e i cancellati).
 * Una sola lettura: serve al menu («Clan (3)»), alla pagina del clan e alla Dashboard.
 */
export async function radioUnread(db: DB, userId: number): Promise<{ seasonId: number; clanId: number; n: number }[]> {
  return db
    .select({ seasonId: schema.radioMessages.seasonId, clanId: schema.radioMessages.clanId, n: sql<number>`count(*)::int` })
    .from(schema.radioMessages)
    .innerJoin(schema.clanMembers, and(eq(schema.clanMembers.clanId, schema.radioMessages.clanId), eq(schema.clanMembers.userId, userId)))
    .innerJoin(schema.seasons, eq(schema.seasons.id, schema.radioMessages.seasonId))
    .innerJoin(schema.seasonClans, and(eq(schema.seasonClans.seasonId, schema.radioMessages.seasonId), eq(schema.seasonClans.clanId, schema.radioMessages.clanId)))
    .leftJoin(
      schema.radioReads,
      and(
        eq(schema.radioReads.seasonId, schema.radioMessages.seasonId),
        eq(schema.radioReads.clanId, schema.radioMessages.clanId),
        eq(schema.radioReads.userId, userId),
      ),
    )
    .where(
      and(
        inArray(schema.seasons.status, ["scheduled", "active", "noquorum"]),
        isNull(schema.radioMessages.deletedAt),
        ne(schema.radioMessages.userId, userId),
        gt(schema.radioMessages.id, sql`coalesce(${schema.radioReads.lastReadId}, 0)`),
      ),
    )
    .groupBy(schema.radioMessages.seasonId, schema.radioMessages.clanId);
}

/** Tutti i canali con almeno un messaggio (Master → Clan) */
export async function radioChannels(db: DB) {
  return db
    .select({
      seasonId: schema.radioMessages.seasonId,
      clanId: schema.radioMessages.clanId,
      seasonName: schema.seasons.name,
      seasonStatus: schema.seasons.status,
      clanName: schema.clans.name,
      clanLogo: schema.clans.logo,
      n: sql<number>`count(*)::int`,
      last: sql<string>`max(${schema.radioMessages.createdAt})`,
    })
    .from(schema.radioMessages)
    .innerJoin(schema.seasons, eq(schema.seasons.id, schema.radioMessages.seasonId))
    .innerJoin(schema.clans, eq(schema.clans.id, schema.radioMessages.clanId))
    .groupBy(schema.radioMessages.seasonId, schema.radioMessages.clanId, schema.seasons.name, schema.seasons.status, schema.clans.name, schema.clans.logo)
    .orderBy(desc(schema.radioMessages.seasonId), asc(schema.clans.name));
}

/** Cancella tutta la Radio di un clan (scioglimento: tutte le Arene) o di un solo canale (Master) */
export async function deleteRadio(db: DB, clanId: number, seasonId?: number) {
  const msgWhere = seasonId ? and(eq(schema.radioMessages.clanId, clanId), eq(schema.radioMessages.seasonId, seasonId)) : eq(schema.radioMessages.clanId, clanId);
  const readWhere = seasonId ? and(eq(schema.radioReads.clanId, clanId), eq(schema.radioReads.seasonId, seasonId)) : eq(schema.radioReads.clanId, clanId);
  const pinWhere = seasonId ? and(eq(schema.seasonClans.clanId, clanId), eq(schema.seasonClans.seasonId, seasonId)) : eq(schema.seasonClans.clanId, clanId);
  await db.delete(schema.radioMessages).where(msgWhere);
  await db.delete(schema.radioReads).where(readWhere);
  await db.update(schema.seasonClans).set({ radioPinnedId: null }).where(pinWhere);
}
