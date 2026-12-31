import "server-only";
// Benchmark in classifica e nei grafici (fuori gara): valori di sessione e di stagione, serie giorno per giorno.
// Stessi riferimenti dei giocatori: sessione = dalla chiusura del giorno d'ingresso; stagione = dal capitale iniziale.
import { asc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getLiveInfo } from "./live";
import type { Season, Session } from "./season";
import { factorIssues, type FactorIssue } from "./factor-status";

export type BenchmarkRow = {
  id: number; // foto congelata della stagione (season_benchmarks)
  name: string;
  avatar: string;
  kind: string;
  source: string;
  factorKey: string | null; // solo Factor Team
  startValue: number;
  value: number;
  cumReturn: number;
  dailyReturn: number;
  date: string | null;
  provisional: boolean;
};

type Snap = { seasonBenchmarkId: number; date: string; value: number; dailyReturn: number; cumReturn: number; provisional: boolean };

/** Foto congelate della stagione e valori giornalieri (ufficiali fino a `upTo` + l'eventuale foto provvisoria valida) */
async function loadBenchmarks(season: Season, upTo: string, live: boolean) {
  // stagione senza benchmark: nessuna lettura in più (le pagine restano veloci come prima)
  if (!season.benchmarkIds?.length && season.factorTeam === "off") return { frozen: [] as (typeof schema.seasonBenchmarks.$inferSelect)[], snaps: [] as Snap[] };
  const db = await getDb();
  const frozen = await db.select().from(schema.seasonBenchmarks).where(eq(schema.seasonBenchmarks.seasonId, season.id)).orderBy(asc(schema.seasonBenchmarks.id));
  if (!frozen.length) return { frozen, snaps: [] as Snap[] };
  const [rows, liveInfo] = await Promise.all([
    db
      .select()
      .from(schema.benchmarkSnapshots)
      .where(inArray(schema.benchmarkSnapshots.seasonBenchmarkId, frozen.map((b) => b.id)))
      .orderBy(asc(schema.benchmarkSnapshots.date)),
    live ? getLiveInfo(season.id) : Promise.resolve(null),
  ]);
  const official = rows.filter((r) => !r.provisional && r.date <= upTo);
  const lastOfficial = official.at(-1)?.date ?? "";
  const provisional = liveInfo && liveInfo.seasonId === season.id ? rows.filter((r) => r.provisional && r.date === liveInfo.date && r.date > lastOfficial) : [];
  return { frozen, snaps: [...official, ...provisional] };
}

const atOrBefore = (snaps: Snap[], id: number, date: string) => snaps.filter((s) => s.seasonBenchmarkId === id && s.date <= date).at(-1);

/** Benchmark nella classifica di una sessione: rendimento dalla chiusura del giorno d'ingresso della sessione */
export async function getBenchmarkSessionRows(season: Season, session: Session, upTo: string, opts: { live?: boolean } = {}): Promise<BenchmarkRow[]> {
  const closed = session.status === "closed";
  const { frozen, snaps } = await loadBenchmarks(season, closed ? session.endDate : upTo, !!opts.live && !closed);
  return frozen
    .filter((b) => b.entryDate <= session.entryDate)
    .map((b) => {
      const start = session.entryDate === b.entryDate ? b.startValue : (atOrBefore(snaps, b.id, session.entryDate)?.value ?? b.startValue);
      const last = snaps.filter((s) => s.seasonBenchmarkId === b.id && s.date >= session.startDate && s.date <= session.endDate).at(-1);
      const value = last?.value ?? start;
      return {
        id: b.id,
        name: b.name,
        avatar: b.avatar,
        kind: b.kind,
        source: b.source,
        factorKey: b.factorKey,
        startValue: start,
        value,
        cumReturn: start > 0 ? value / start - 1 : 0,
        dailyReturn: last?.dailyReturn ?? 0,
        date: last?.date ?? null,
        provisional: !!last?.provisional,
      };
    });
}

/** Benchmark nella classifica di stagione (Performance): valore / capitale iniziale */
export async function getBenchmarkSeasonRows(season: Season, upTo: string, opts: { live?: boolean } = {}): Promise<BenchmarkRow[]> {
  const { frozen, snaps } = await loadBenchmarks(season, upTo, !!opts.live);
  return frozen.map((b) => {
    const last = snaps.filter((s) => s.seasonBenchmarkId === b.id).at(-1);
    const value = last?.value ?? b.startValue;
    return {
      id: b.id,
      name: b.name,
      avatar: b.avatar,
      kind: b.kind,
      source: b.source,
      factorKey: b.factorKey,
      startValue: b.startValue,
      value,
      cumReturn: value / season.initialCapital - 1,
      dailyReturn: last?.dailyReturn ?? 0,
      date: last?.date ?? null,
      provisional: !!last?.provisional,
    };
  });
}

export type BenchmarkSeries = { id: number; name: string; factor: boolean; points: { date: string; cum: number }[] };

/** Linee dei benchmark per i grafici: di sessione (dal giorno d'ingresso della sessione) o di stagione (dal capitale iniziale) */
export async function getBenchmarkSeries(season: Season, upTo: string, opts: { session?: Session; live?: boolean } = {}): Promise<BenchmarkSeries[]> {
  const session = opts.session;
  const closed = session?.status === "closed";
  const { frozen, snaps } = await loadBenchmarks(season, closed ? session!.endDate : upTo, !!opts.live && !closed);
  return frozen
    .filter((b) => !session || b.entryDate <= session.entryDate)
    .map((b) => {
      const mine = snaps.filter((s) => s.seasonBenchmarkId === b.id);
      if (session) {
        const start = session.entryDate === b.entryDate ? b.startValue : (atOrBefore(snaps, b.id, session.entryDate)?.value ?? b.startValue);
        const inSession = mine.filter((s) => s.date >= session.startDate && s.date <= session.endDate);
        // si parte da 0% il giorno dell'acquisto, come i giocatori (anche con un solo giorno di gara c'è una linea)
        return { id: b.id, name: b.name, factor: !!b.factorKey, points: [{ date: session.entryDate, cum: 0 }, ...inSession.map((s) => ({ date: s.date, cum: s.value / start - 1 }))] };
      }
      return {
        id: b.id,
        name: b.name,
        factor: !!b.factorKey,
        points: [{ date: b.entryDate, cum: b.startValue / season.initialCapital - 1 }, ...mine.map((s) => ({ date: s.date, cum: s.value / season.initialCapital - 1 }))],
      };
    })
    .filter((s) => s.points.length > 0);
}

/** Fattori che non erano pronti alla partenza (nessuna lettura senza Factor Team) */
export async function getFactorIssues(season: Season, sessions: Session[]): Promise<FactorIssue[]> {
  if (season.factorTeam === "off" || season.mode === "arena") return [];
  const db = await getDb();
  const f = schema.seasonBenchmarks;
  return factorIssues(season, sessions, await db.select({ id: f.id, factorKey: f.factorKey, entryDate: f.entryDate }).from(f).where(eq(f.seasonId, season.id)));
}

/** Tappe di un benchmark (una per sessione comprata; vuoto nelle stagioni nate prima delle tappe) */
export async function getBenchmarkLegs(seasonBenchmarkId: number) {
  const db = await getDb();
  return db.select().from(schema.seasonBenchmarkLegs).where(eq(schema.seasonBenchmarkLegs.seasonBenchmarkId, seasonBenchmarkId)).orderBy(asc(schema.seasonBenchmarkLegs.entryDate));
}

/** Una foto congelata con i suoi valori (pagina del benchmark) */
export async function getSeasonBenchmark(id: number) {
  const db = await getDb();
  const [b] = await db.select().from(schema.seasonBenchmarks).where(eq(schema.seasonBenchmarks.id, id));
  if (!b) return null;
  const [season] = await db.select().from(schema.seasons).where(eq(schema.seasons.id, b.seasonId));
  return season ? { benchmark: b, season } : null;
}

/** Valori ufficiali di una foto congelata fino a `upTo` (+ la foto provvisoria valida) */
export async function getBenchmarkPoints(season: Season, seasonBenchmarkId: number, upTo: string, live: boolean) {
  const { snaps } = await loadBenchmarks(season, upTo, live);
  return snaps.filter((s) => s.seasonBenchmarkId === seasonBenchmarkId);
}

