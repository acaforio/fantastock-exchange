import "server-only";
// Libreria dei benchmark del Master e benchmark congelati delle stagioni (letture per le pagine).
import { asc, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";

export type LibraryItem = { symbol: string; weight: number; aumPct: number | null; cusip: string | null; issuer: string | null };
export type LibraryBenchmark = typeof schema.benchmarks.$inferSelect & {
  items: LibraryItem[];
  usedIn: { seasonId: number; seasonName: string; entryDate: string; symbols: string[] }[];
};

/** Tutti i benchmark della libreria, con la composizione e le stagioni in cui sono stati congelati */
export async function getBenchmarkLibrary(): Promise<LibraryBenchmark[]> {
  const db = await getDb();
  const [list, items, frozen] = await Promise.all([
    db.select().from(schema.benchmarks).orderBy(asc(schema.benchmarks.sortOrder), asc(schema.benchmarks.id)),
    db.select().from(schema.benchmarkItems).orderBy(asc(schema.benchmarkItems.position)),
    db
      .select({
        benchmarkId: schema.seasonBenchmarks.benchmarkId,
        seasonId: schema.seasonBenchmarks.seasonId,
        seasonName: schema.seasons.name,
        entryDate: schema.seasonBenchmarks.entryDate,
        items: schema.seasonBenchmarks.items,
      })
      .from(schema.seasonBenchmarks)
      .innerJoin(schema.seasons, eq(schema.seasons.id, schema.seasonBenchmarks.seasonId))
      .orderBy(desc(schema.seasonBenchmarks.seasonId)),
  ]);
  return list.map((b) => ({
    ...b,
    items: items
      .filter((i) => i.benchmarkId === b.id)
      .map((i) => ({ symbol: i.symbol, weight: i.weight, aumPct: i.aumPct, cusip: i.cusip, issuer: i.issuer })),
    usedIn: frozen
      .filter((f) => f.benchmarkId === b.id)
      .map((f) => ({ seasonId: f.seasonId, seasonName: f.seasonName, entryDate: f.entryDate, symbols: f.items.map((i) => i.symbol) })),
  }));
}

export type SeasonBenchmarkRow = typeof schema.seasonBenchmarks.$inferSelect;

/** Benchmark congelati di una stagione (vuoto prima dell'acquisto della 1ª sessione) */
export async function getSeasonBenchmarks(seasonId: number): Promise<SeasonBenchmarkRow[]> {
  const db = await getDb();
  return db.select().from(schema.seasonBenchmarks).where(eq(schema.seasonBenchmarks.seasonId, seasonId)).orderBy(asc(schema.seasonBenchmarks.id));
}

/** Nomi dei benchmark scelti per una stagione (prima dell'acquisto: dalla libreria; dopo: le foto congelate) */
export async function getSeasonBenchmarkNames(season: { id: number; benchmarkIds: number[] }): Promise<string[]> {
  if (!season.benchmarkIds?.length) return []; // nessuna lettura in più per le stagioni senza benchmark
  const frozen = (await getSeasonBenchmarks(season.id)).filter((b) => !b.factorKey); // il Factor Team si racconta a parte
  if (frozen.length) return frozen.map((b) => b.name);
  const db = await getDb();
  const rows = await db.select({ id: schema.benchmarks.id, name: schema.benchmarks.name }).from(schema.benchmarks).where(inArray(schema.benchmarks.id, season.benchmarkIds));
  return season.benchmarkIds.flatMap((id) => rows.filter((r) => r.id === id).map((r) => r.name));
}
