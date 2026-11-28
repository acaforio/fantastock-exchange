import "server-only";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getSessions, type Season, type Session } from "./season";
import { getSeasonStandings, sortByPerformance, sortByReward, type SeasonRow } from "./standings";
import { getFundSeason } from "./fund";
import { arenaPlayers, getArenaStandings } from "./clan-fund";
import type { FundSeasonSummary } from "./fund-math";

/** Tutte le stagioni, dalla più recente */
export async function listSeasons(): Promise<Season[]> {
  const db = await getDb();
  return db.select().from(schema.seasons).orderBy(desc(schema.seasons.id));
}

export async function getSeasonById(id: number): Promise<Season | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const db = await getDb();
  const [season] = await db.select().from(schema.seasons).where(eq(schema.seasons.id, id));
  return season ?? null;
}

export type SeasonRecord = {
  season: Season;
  sessions: Session[];
  endDate: string | null; // ultimo giorno di gara
  byReward: SeasonRow[];
  byPerformance: SeasonRow[];
};

/** Classifiche finali di una stagione (solo sessioni concluse) */
export async function getSeasonRecord(season: Season): Promise<SeasonRecord> {
  const sessions = await getSessions(season.id);
  const rows = await getSeasonStandings(season, sessions, [], null);
  return {
    season,
    sessions,
    endDate: sessions.at(-1)?.endDate ?? null,
    byReward: sortByReward(rows),
    byPerformance: sortByPerformance(rows),
  };
}

export type HallOfFameRecord = SeasonRecord & { fund: FundSeasonSummary | null };

/** Stagioni concluse con i loro campioni e il Fondo della stagione, per l'Albo d'oro */
export async function getHallOfFame(): Promise<HallOfFameRecord[]> {
  const finished = (await listSeasons()).filter((s) => s.status === "finished");
  return Promise.all(
    finished.map(async (season) => {
      const record = await getSeasonRecord(season);
      return { ...record, fund: await getFundSeason(season, record.sessions, null) };
    }),
  );
}

export type Palmares = {
  season: Season;
  finished: boolean;
  rewardPos: number;
  perfPos: number;
  players: number;
  rewards: number;
  cumReturn: number;
  sessions: number;
  wins: number;
  podiums: number;
  dailyWins: number; // giornate da "Toro del giorno"
  rewardChampion: boolean;
  perfChampion: boolean;
  /** Take Profit Arena: niente premi né campioni Reward/Performance; posizione nella classifica individuale e vincitore (uno solo) */
  arena: { pos: number; players: number; champion: boolean } | null;
};

/** Bacheca dei trofei di un giocatore: una riga per ogni stagione a cui ha partecipato (sessioni concluse) */
export async function getPalmares(userId: number): Promise<Palmares[]> {
  const db = await getDb();
  const seasons = await listSeasons();
  const out: Palmares[] = [];
  for (const season of seasons) {
    const record = await getSeasonRecord(season);
    const mine = record.byReward.find((r) => r.userId === userId);
    if (!mine) continue;
    const rewardPos = record.byReward.indexOf(mine) + 1;
    const perfPos = record.byPerformance.findIndex((r) => r.userId === userId) + 1;
    const ids = record.sessions.map((s) => s.id);
    const [{ n }] = ids.length
      ? await db
          .select({ n: count() })
          .from(schema.dailyAwards)
          .where(and(eq(schema.dailyAwards.userId, userId), inArray(schema.dailyAwards.sessionId, ids)))
      : [{ n: 0 }];
    const finished = season.status === "finished";
    // Arena: classifica individuale come nelle Classifiche (penalità in fondo, a parità il contributo al Fondo)
    let arena: Palmares["arena"] = null;
    if (season.mode === "arena") {
      const players = arenaPlayers(await getArenaStandings(season, record.sessions, record.endDate ?? season.startDate, null));
      const me = players.find((p) => p.userId === userId);
      arena = { pos: me?.pos ?? players.length, players: players.length, champion: finished && me?.pos === 1 && !me.penalty };
    }
    out.push({
      season,
      finished,
      rewardPos,
      perfPos,
      players: record.byReward.length,
      rewards: mine.rewards,
      cumReturn: mine.cumReturn,
      sessions: mine.sessions,
      wins: mine.wins,
      podiums: mine.podiums,
      dailyWins: n,
      rewardChampion: !arena && finished && rewardPos === 1,
      perfChampion: !arena && finished && perfPos === 1,
      arena,
    });
  }
  return out;
}
