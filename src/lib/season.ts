import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";

export type Season = typeof schema.seasons.$inferSelect;
export type Session = typeof schema.sessions.$inferSelect;

/** Stagioni in programma o in corso (anche più d'una in parallelo; anche le Arene in attesa di essere rilanciate), dalla più recente */
export async function getOpenSeasons(): Promise<Season[]> {
  const db = await getDb();
  return db
    .select()
    .from(schema.seasons)
    .where(inArray(schema.seasons.status, ["scheduled", "active", "noquorum"]))
    .orderBy(desc(schema.seasons.id));
}

/** Stagione aperta con questo id (null se non esiste o è conclusa) */
export async function getOpenSeasonById(seasonId: number): Promise<Season | null> {
  const db = await getDb();
  const [season] = await db
    .select()
    .from(schema.seasons)
    .where(and(eq(schema.seasons.id, seasonId), inArray(schema.seasons.status, ["scheduled", "active", "noquorum"])));
  return season ?? null;
}

/** Iscritto alla stagione? (stagioni senza iscrizione: tutti i giocatori, come sempre) */
export async function isEnrolled(season: Season, userId: number): Promise<boolean> {
  if (!season.enrollment) return true;
  const db = await getDb();
  const [row] = await db
    .select({ userId: schema.seasonEntries.userId })
    .from(schema.seasonEntries)
    .where(and(eq(schema.seasonEntries.seasonId, season.id), eq(schema.seasonEntries.userId, userId)));
  return !!row;
}

/** Ultima stagione (anche conclusa), per mostrare i risultati finali */
export async function getLatestSeason(): Promise<Season | null> {
  const db = await getDb();
  const [season] = await db.select().from(schema.seasons).orderBy(desc(schema.seasons.id)).limit(1);
  return season ?? null;
}

export async function getSessions(seasonId: number): Promise<Session[]> {
  const db = await getDb();
  return db.select().from(schema.sessions).where(eq(schema.sessions.seasonId, seasonId)).orderBy(asc(schema.sessions.number));
}
