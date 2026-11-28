import "server-only";
import { cache } from "react";
import { and, eq, inArray, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { listSeasons, getSeasonRecord } from "./archive";
import { moneyCurrency } from "./fx";
import { playerStats, type PlayerStats, type StatDay, type StatSession } from "./player-stats";
import { arenaPlayers, getArenaStandings } from "./clan-fund";

export type PlayerStatsRow = PlayerStats & { nickname: string; avatar: string };

/**
 * Statistiche di carriera di tutti i giocatori (Albo d'oro → Players, pagina del giocatore).
 * Solo sessioni chiuse delle stagioni vere; poche letture in blocco, nessuna in un ciclo per giocatore.
 */
export const getPlayerStats = cache(async (): Promise<PlayerStatsRow[]> => {
  const db = await getDb();
  const [users, seasons] = await Promise.all([
    db.select({ id: schema.users.id, nickname: schema.users.nickname, avatar: schema.users.avatar }).from(schema.users).where(ne(schema.users.role, "master")),
    listSeasons(),
  ]);
  const real = seasons.filter((s) => !s.isTest);
  if (!real.length || !users.length) return users.map((u) => ({ ...u, ...playerStats([u.id], { sessions: [], days: [], dailyWins: [], champions: [] })[0] }));
  const sessions = await db
    .select()
    .from(schema.sessions)
    .where(and(inArray(schema.sessions.seasonId, real.map((s) => s.id)), eq(schema.sessions.status, "closed")));
  const sessionIds = sessions.map((s) => s.id);
  const finished = real.filter((s) => s.status === "finished");
  const classicFinished = finished.filter((s) => s.mode !== "arena");
  const arenaFinished = finished.filter((s) => s.mode === "arena");
  const [results, days, awards, records] = await Promise.all([
    sessionIds.length
      ? db
          .select({ r: schema.sessionResults, status: schema.portfolios.status })
          .from(schema.sessionResults)
          .innerJoin(schema.portfolios, eq(schema.portfolios.id, schema.sessionResults.portfolioId))
          .where(inArray(schema.sessionResults.sessionId, sessionIds))
      : [],
    sessionIds.length
      ? db
          .select({ userId: schema.portfolios.userId, date: schema.dailySnapshots.date, dailyReturn: schema.dailySnapshots.dailyReturn })
          .from(schema.dailySnapshots)
          .innerJoin(schema.portfolios, eq(schema.portfolios.id, schema.dailySnapshots.portfolioId))
          .where(inArray(schema.portfolios.sessionId, sessionIds))
      : [],
    sessionIds.length ? db.select({ userId: schema.dailyAwards.userId }).from(schema.dailyAwards).where(inArray(schema.dailyAwards.sessionId, sessionIds)) : [],
    Promise.all(classicFinished.map((s) => getSeasonRecord(s))),
  ]);
  // Take Profit Arena concluse: una vittoria a ogni giocatore della rosa del clan vincitore; un titolo al vincitore della classifica individuale
  const arenaResults = await Promise.all(
    arenaFinished.map(async (s) => {
      const own = sessions.filter((x) => x.seasonId === s.id);
      const end = own.reduce((m, x) => (x.endDate > m ? x.endDate : m), s.startDate);
      const standings = await getArenaStandings(s, own, end, null);
      const best = arenaPlayers(standings)[0];
      return { roster: standings[0]?.roster.map((m) => m.userId) ?? [], champion: best && !best.penalty ? best.userId : null };
    }),
  );
  const arenaWins = [...arenaResults.flatMap((a) => a.roster).reduce((m, id) => m.set(id, (m.get(id) ?? 0) + 1), new Map<number, number>())].map(([userId, n]) => ({ userId, n }));
  const arenaChampions = arenaResults.map((a) => a.champion).filter((id): id is number => id != null);

  // Fondo della stagione in ogni sessione: portafogli in gara, senza carte e senza penalità (come in Classifiche)
  const fundOf = new Map<number, number | null>();
  for (const id of sessionIds) {
    const live = results.filter((x) => x.r.sessionId === id && x.status === "live");
    const start = live.reduce((s, x) => s + x.r.startValue, 0);
    const end = live.reduce((s, x) => s + (x.r.rawEndValue ?? x.r.endValue), 0);
    fundOf.set(id, start > 0 ? end / start - 1 : null);
  }
  const playersOf = new Map<number, number>();
  for (const x of results) playersOf.set(x.r.sessionId, (playersOf.get(x.r.sessionId) ?? 0) + 1);

  const statSessions: StatSession[] = results.map(({ r }) => {
    const session = sessions.find((s) => s.id === r.sessionId)!;
    const season = real.find((s) => s.id === session.seasonId)!;
    return {
      userId: r.userId,
      seasonId: season.id,
      sessionNumber: session.number,
      rank: r.rank,
      players: playersOf.get(r.sessionId) ?? 1,
      returnPct: r.returnPct,
      reward: r.reward,
      dailyReward: r.dailyReward,
      currency: moneyCurrency(season),
      fundReturn: fundOf.get(r.sessionId) ?? null,
    };
  });
  const dailyWins = [...awards.reduce((m, a) => m.set(a.userId, (m.get(a.userId) ?? 0) + 1), new Map<number, number>())].map(([userId, n]) => ({ userId, n }));
  const champions = records.flatMap((rec) => [
    ...(rec.byReward[0] ? [{ userId: rec.byReward[0].userId, kind: "reward" as const }] : []),
    ...(rec.byPerformance[0] ? [{ userId: rec.byPerformance[0].userId, kind: "performance" as const }] : []),
  ]);
  const stats = playerStats(
    users.map((u) => u.id),
    { sessions: statSessions, days: days as StatDay[], dailyWins, champions, arenaWins, arenaChampions },
  );
  return stats.map((s) => ({ ...s, ...users.find((u) => u.id === s.userId)! }));
});
