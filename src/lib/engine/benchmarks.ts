// BENCHMARK NEL MOTORE
// I benchmark scelti per la stagione si comprano una sola volta, all'acquisto della 1ª sessione (stesse chiusure dei giocatori),
// e si tengono fermi fino a fine stagione. Sono in tabelle separate: premi, carte, Toro del giorno e classifiche dei giocatori
// non li vedono. Qualsiasi errore qui finisce nel registro del motore ma non lo ferma mai.
import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { schema, type DB } from "@/db";
import { addDays, tradingDaysBetween, type ClosedDays } from "../calendar";
import { buyHoldings, computeSessionValues, makePriceLookup, type DayValue, type Holding, type PriceAt } from "../scoring";
import { benchmarkLineup } from "../benchmarks";
import { baseEntryPrice, convertPriceAt, storedEntry, toBaseHolding } from "../fx";
import { currencyMap, fxContextFrom, fxSymbolsOf } from "./fx-context";

type Season = typeof schema.seasons.$inferSelect;
type Session = typeof schema.sessions.$inferSelect;
export type SeasonBenchmark = typeof schema.seasonBenchmarks.$inferSelect;

const MARGIN_DAYS = 10;

function pricesBetween(db: DB, symbols: string[], from: string, to: string) {
  if (!symbols.length) return Promise.resolve([]);
  return db
    .select()
    .from(schema.prices)
    .where(and(inArray(schema.prices.symbol, symbols), gte(schema.prices.date, from), lte(schema.prices.date, to)));
}

/** Benchmark congelati della stagione */
export async function frozenBenchmarks(db: DB, seasonId: number): Promise<SeasonBenchmark[]> {
  return db.select().from(schema.seasonBenchmarks).where(eq(schema.seasonBenchmarks.seasonId, seasonId));
}

/** Titoli dei benchmark della stagione: quelli congelati, oppure (prima dell'acquisto) quelli scelti dal Master */
export async function benchmarkSymbols(db: DB, season: Season): Promise<string[]> {
  const frozen = await frozenBenchmarks(db, season.id);
  if (frozen.length) return [...new Set(frozen.flatMap((b) => b.items.map((i) => i.symbol)))].sort();
  const ids = season.benchmarkIds ?? [];
  if (!ids.length) return [];
  const items = await db.select({ symbol: schema.benchmarkItems.symbol }).from(schema.benchmarkItems).where(inArray(schema.benchmarkItems.benchmarkId, ids));
  return [...new Set(items.map((i) => i.symbol))].sort();
}

/** Descrizione della fonte, copiata nella foto congelata (`quoteType` del titolo per i benchmark indice o ETF) */
export function benchmarkSource(b: typeof schema.benchmarks.$inferSelect, quoteType?: string): string {
  if (b.kind === "13f" && b.reportPeriod) return `13F di ${b.filerName ?? b.name} al ${b.reportPeriod.split("-").reverse().join("/")}`;
  if (b.kind === "index") return quoteType === "ETF" ? "ETF" : "Indice di Borsa";
  return b.description?.trim() || "Portafoglio scelto dal Master";
}

/** All'acquisto della 1ª sessione: foto congelata dei benchmark scelti (una sola volta per stagione) */
export async function lockBenchmarks(db: DB, season: Season, session: Session, day: string, priceAt: PriceAt): Promise<number> {
  if (session.number !== 1) return 0;
  const ids = season.benchmarkIds ?? [];
  if (!ids.length || (await frozenBenchmarks(db, season.id)).length) return 0;
  const [list, items] = await Promise.all([
    db.select().from(schema.benchmarks).where(inArray(schema.benchmarks.id, ids)),
    db.select().from(schema.benchmarkItems).where(inArray(schema.benchmarkItems.benchmarkId, ids)),
  ]);
  const indexSymbols = [...new Set(items.filter((i) => list.some((b) => b.id === i.benchmarkId && b.kind === "index")).map((i) => i.symbol))];
  const types = indexSymbols.length
    ? await db.select({ symbol: schema.stocks.symbol, quoteType: schema.stocks.quoteType }).from(schema.stocks).where(inArray(schema.stocks.symbol, indexSymbols))
    : [];
  let n = 0;
  for (const b of list) {
    const lineup = benchmarkLineup(
      items.filter((i) => i.benchmarkId === b.id).map((i) => ({ symbol: i.symbol, weight: i.weight, position: i.position })),
      season.numStocks,
    );
    if (!lineup.length) continue;
    const holdings = buyHoldings(season.initialCapital, lineup, priceAt, day);
    await db
      .insert(schema.seasonBenchmarks)
      .values({
        seasonId: season.id,
        benchmarkId: b.id,
        name: b.name,
        avatar: b.avatar,
        kind: b.kind,
        source: benchmarkSource(b, types.find((t) => t.symbol === lineup[0]?.symbol)?.quoteType),
        entryDate: day,
        startValue: season.initialCapital,
        // con l'effetto cambio: prezzo locale e cambio d'acquisto (come per i giocatori)
        items: holdings.map((h) => withFx(h, storedEntry(priceAt, h.symbol, day, h.entryPrice))),
      })
      .onConflictDoNothing();
    n++;
  }
  return n;
}

/** Prezzo d'acquisto salvato; il cambio solo con l'effetto cambio (senza, la composizione resta identica a prima) */
function withFx<T extends { entryPrice: number | null }>(h: T, e: { entryPrice: number | null; entryFx: number | null }): T & { entryFx?: number } {
  return e.entryFx == null ? { ...h, entryPrice: e.entryPrice } : { ...h, entryPrice: e.entryPrice, entryFx: e.entryFx };
}

/** Giorni di gara della stagione fino a `upTo` (le sessioni sono consecutive) */
export function seasonDays(sessions: Session[], upTo: string, extra?: ClosedDays): string[] {
  const sorted = [...sessions].sort((a, b) => a.number - b.number);
  if (!sorted.length) return [];
  const end = upTo < sorted.at(-1)!.endDate ? upTo : sorted.at(-1)!.endDate;
  return end >= sorted[0].startDate ? tradingDaysBetween(sorted[0].startDate, end, extra) : [];
}

/** Prezzi d'acquisto allineati alla chiusura del giorno d'ingresso (come per i giocatori) */
export function repairBenchmarkHoldings(b: SeasonBenchmark, priceAt: PriceAt): Holding[] | null {
  let changed = false;
  const items = b.items.map((h) => {
    const price = priceAt(h.symbol, b.entryDate);
    if (!price || !(price > 0)) return h;
    const current = baseEntryPrice(h);
    if (current != null && Math.abs(price - current) <= price * 1e-9) return h;
    changed = true;
    return { ...withFx(h, storedEntry(priceAt, h.symbol, b.entryDate, price)), shares: (b.startValue * h.weight) / 100 / price };
  });
  return changed ? items : null;
}

/** Valori giornalieri di un benchmark: buy & hold dall'ingresso, nessuna carta */
export function benchmarkValues(b: SeasonBenchmark, days: string[], priceAt: PriceAt): DayValue[] {
  return computeSessionValues({ startValue: b.startValue, holdings: b.items.map(toBaseHolding), days, priceAt });
}

/** Ricalcolo ufficiale dei benchmark della stagione fino all'ultimo giorno elaborato */
export async function recomputeBenchmarks(db: DB, season: Season, sessions: Session[], upTo: string, extra?: ClosedDays): Promise<number> {
  const frozen = await frozenBenchmarks(db, season.id);
  if (!frozen.length) return 0;
  const symbols = [...new Set(frozen.flatMap((b) => b.items.map((i) => i.symbol)))];
  const from = addDays(frozen.reduce((m, b) => (b.entryDate < m ? b.entryDate : m), upTo), -MARGIN_DAYS);
  const fxSyms = await fxSymbolsOf(db, season, symbols);
  const rows = await pricesBetween(db, [...symbols, ...fxSyms], from, upTo);
  const priceAt = convertPriceAt(makePriceLookup(rows), fxContextFrom(season, await currencyMap(db, symbols), rows));
  const days = seasonDays(sessions, upTo, extra);
  for (const b of frozen) {
    const repaired = repairBenchmarkHoldings(b, priceAt);
    if (repaired) {
      await db.update(schema.seasonBenchmarks).set({ items: repaired }).where(eq(schema.seasonBenchmarks.id, b.id));
      b.items = repaired;
    }
    const values = benchmarkValues(b, days.filter((d) => d > b.entryDate), priceAt);
    await db.delete(schema.benchmarkSnapshots).where(eq(schema.benchmarkSnapshots.seasonBenchmarkId, b.id));
    if (values.length) {
      await db
        .insert(schema.benchmarkSnapshots)
        .values(values.map((v) => ({ seasonBenchmarkId: b.id, date: v.date, value: v.value, dailyReturn: v.dailyReturn, cumReturn: v.cumReturn, provisional: false })));
    }
  }
  return frozen.length;
}

/**
 * Foto provvisoria: valore dei benchmark con i prezzi live di oggi (`livePrices`), sostituisce la foto precedente.
 */
export async function liveBenchmarks(
  db: DB,
  season: Season,
  sessions: Session[],
  day: string,
  livePrices: { symbol: string; price: number }[],
  extra?: ClosedDays,
): Promise<number> {
  const frozen = await frozenBenchmarks(db, season.id);
  if (!frozen.length) return 0;
  const symbols = [...new Set(frozen.flatMap((b) => b.items.map((i) => i.symbol)))];
  const from = addDays(frozen.reduce((m, b) => (b.entryDate < m ? b.entryDate : m), day), -MARGIN_DAYS);
  const fxSyms = await fxSymbolsOf(db, season, symbols);
  const official = (await pricesBetween(db, [...symbols, ...fxSyms], from, day)).filter((r) => r.date < day);
  // i prezzi live comprendono i cambi del momento (foto provvisoria)
  const rows = [...official, ...livePrices.map((q) => ({ symbol: q.symbol, date: day, close: q.price }))];
  const priceAt = convertPriceAt(makePriceLookup(rows), fxContextFrom(season, await currencyMap(db, symbols), rows));
  const days = seasonDays(sessions, day, extra);
  const ids = frozen.map((b) => b.id);
  await db.delete(schema.benchmarkSnapshots).where(and(inArray(schema.benchmarkSnapshots.seasonBenchmarkId, ids), eq(schema.benchmarkSnapshots.provisional, true)));
  let n = 0;
  for (const b of frozen) {
    const v = benchmarkValues(b, days.filter((d) => d > b.entryDate), priceAt).at(-1);
    if (!v || v.date !== day) continue;
    await db
      .insert(schema.benchmarkSnapshots)
      .values({ seasonBenchmarkId: b.id, date: day, value: v.value, dailyReturn: v.dailyReturn, cumReturn: v.cumReturn, provisional: true })
      .onConflictDoUpdate({
        target: [schema.benchmarkSnapshots.seasonBenchmarkId, schema.benchmarkSnapshots.date],
        set: { value: v.value, dailyReturn: v.dailyReturn, cumReturn: v.cumReturn, provisional: true },
      });
    n++;
  }
  return n;
}
