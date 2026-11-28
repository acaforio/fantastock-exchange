import "server-only";
// CLAN (Take Profit Arena): letture comuni a pagine e azioni
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb, schema, type DB } from "@/db";
import { marketCloseInstant } from "./calendar";
import { nyseCloseInstant } from "./exchanges";
import type { Season, Session } from "./season";

export type Clan = typeof schema.clans.$inferSelect;
export type ClanMember = { userId: number; nickname: string; avatar: string; joinedAt: Date };
export type ClanWithMembers = Clan & { members: ClanMember[] };

export const isArena = (season: Pick<Season, "mode"> | null | undefined) => season?.mode === "arena";

/** Clan con i loro membri (dal più vecchio); senza filtro: quelli attivi */
export async function getClans(statuses: string[] = ["approved"]): Promise<ClanWithMembers[]> {
  const db = await getDb();
  const clans = await db.select().from(schema.clans).where(inArray(schema.clans.status, statuses)).orderBy(asc(schema.clans.id));
  if (!clans.length) return [];
  const members = await db
    .select({ clanId: schema.clanMembers.clanId, userId: schema.clanMembers.userId, joinedAt: schema.clanMembers.joinedAt, nickname: schema.users.nickname, avatar: schema.users.avatar })
    .from(schema.clanMembers)
    .innerJoin(schema.users, eq(schema.users.id, schema.clanMembers.userId))
    .where(inArray(schema.clanMembers.clanId, clans.map((c) => c.id)))
    .orderBy(asc(schema.clanMembers.joinedAt));
  return clans.map((c) => ({ ...c, members: members.filter((m) => m.clanId === c.id).map((m) => ({ userId: m.userId, nickname: m.nickname, avatar: m.avatar, joinedAt: m.joinedAt })) }));
}

export async function getClan(clanId: number): Promise<ClanWithMembers | null> {
  const db = await getDb();
  const [clan] = await db.select().from(schema.clans).where(eq(schema.clans.id, clanId));
  if (!clan) return null;
  const members = await db
    .select({ userId: schema.clanMembers.userId, joinedAt: schema.clanMembers.joinedAt, nickname: schema.users.nickname, avatar: schema.users.avatar })
    .from(schema.clanMembers)
    .innerJoin(schema.users, eq(schema.users.id, schema.clanMembers.userId))
    .where(eq(schema.clanMembers.clanId, clanId))
    .orderBy(asc(schema.clanMembers.joinedAt));
  return { ...clan, members };
}

/** Il clan del giocatore, oppure null */
export async function getMyClanId(db: DB, userId: number): Promise<number | null> {
  const [row] = await db.select({ clanId: schema.clanMembers.clanId }).from(schema.clanMembers).where(eq(schema.clanMembers.userId, userId));
  return row?.clanId ?? null;
}

/** Arene in programma, in corso o in attesa di essere rilanciate */
export async function openArenas(db: DB): Promise<Season[]> {
  return db
    .select()
    .from(schema.seasons)
    .where(and(eq(schema.seasons.mode, "arena"), inArray(schema.seasons.status, ["scheduled", "active", "noquorum"])));
}

/**
 * Arene aperte in cui il giocatore è nella rosa del suo clan. Regola dell'utente (7/11/2026): creare un clan ed entrarci
 * si può sempre; chi è nella rosa di un'Arena aperta non esce dal clan (prima si ritira dalla rosa, finché è aperta).
 */
export async function arenasInRoster(db: DB, userId: number): Promise<Season[]> {
  const rows = await db
    .select({ season: schema.seasons, clanId: schema.seasonEntries.clanId })
    .from(schema.seasonEntries)
    .innerJoin(schema.seasons, eq(schema.seasons.id, schema.seasonEntries.seasonId))
    .where(and(eq(schema.seasonEntries.userId, userId), eq(schema.seasons.mode, "arena"), inArray(schema.seasons.status, ["scheduled", "active", "noquorum"])));
  return rows.filter((r) => r.clanId != null).map((r) => r.season);
}

/** Arene aperte a cui il clan è iscritto (un clan iscritto non si scioglie) */
export async function arenasOfClan(db: DB, clanId: number): Promise<Season[]> {
  const rows = await db
    .select({ season: schema.seasons })
    .from(schema.seasonClans)
    .innerJoin(schema.seasons, eq(schema.seasons.id, schema.seasonClans.seasonId))
    .where(and(eq(schema.seasonClans.clanId, clanId), inArray(schema.seasons.status, ["scheduled", "active", "noquorum"])));
  return rows.map((r) => r.season);
}

/** Scadenza del 1° portafoglio dell'Arena: fino ad allora il Leader sceglie la rosa e ci si può ritirare */
export function arenaDeadline(season: Pick<Season, "fairTiming">, sessions: Pick<Session, "number" | "entryDate">[]): Date | null {
  const first = sessions.find((s) => s.number === 1);
  if (!first) return null;
  return season.fairTiming ? nyseCloseInstant(first.entryDate) : marketCloseInstant(first.entryDate);
}

export function arenaEnrollOpen(season: Pick<Season, "fairTiming" | "status">, sessions: Pick<Session, "number" | "entryDate" | "status">[], now: Date) {
  const deadline = arenaDeadline(season, sessions);
  return season.status === "scheduled" && sessions.every((s) => s.status === "upcoming") && !!deadline && now < deadline;
}

export type SeasonClan = { clan: Clan; excluded: boolean; roster: ClanMember[] };

/** Clan iscritti a un'Arena con la loro rosa (giocatori iscritti per quel clan) */
export async function getSeasonClans(seasonId: number): Promise<SeasonClan[]> {
  const db = await getDb();
  const rows = await db
    .select({ clan: schema.clans, excluded: schema.seasonClans.excluded })
    .from(schema.seasonClans)
    .innerJoin(schema.clans, eq(schema.clans.id, schema.seasonClans.clanId))
    .where(eq(schema.seasonClans.seasonId, seasonId))
    .orderBy(asc(schema.seasonClans.enrolledAt));
  if (!rows.length) return [];
  const roster = await db
    .select({ clanId: schema.seasonEntries.clanId, userId: schema.seasonEntries.userId, joinedAt: schema.seasonEntries.joinedAt, nickname: schema.users.nickname, avatar: schema.users.avatar })
    .from(schema.seasonEntries)
    .innerJoin(schema.users, eq(schema.users.id, schema.seasonEntries.userId))
    .where(eq(schema.seasonEntries.seasonId, seasonId))
    .orderBy(asc(schema.seasonEntries.joinedAt));
  return rows.map((r) => ({ ...r, roster: roster.filter((x) => x.clanId === r.clan.id).map((m) => ({ userId: m.userId, nickname: m.nickname, avatar: m.avatar, joinedAt: m.joinedAt })) }));
}

/** Clan per cui gioca ogni giocatore in un'Arena */
export function clanOfUser(clans: SeasonClan[], userId: number): Clan | null {
  return clans.find((c) => c.roster.some((m) => m.userId === userId))?.clan ?? null;
}
