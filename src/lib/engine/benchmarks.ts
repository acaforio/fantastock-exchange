// BENCHMARK NEL MOTORE
// I benchmark scelti per la stagione si comprano all'acquisto della 1ª sessione (stesse chiusure dei giocatori) e si tengono fermi
// fino a fine stagione. A ogni sessione comincia una nuova «tappa»: valore, titoli e pesi del momento, con i prezzi di quel giorno
// (il risultato è lo stesso, ma uno split a stagione in corso non lo falsa). Il Factor Team in modalità «Ribilancia» a ogni tappa vende
// tutto e ricompra secondo la sua regola. I benchmark congelati prima delle tappe continuano con il solo acquisto iniziale.
// Sono in tabelle separate: premi, carte, Toro del giorno e classifiche dei giocatori
// non li vedono. Qualsiasi errore qui finisce nel registro del motore ma non lo ferma mai.
import { and, asc, eq, gt, gte, inArray, lte, or } from "drizzle-orm";
import { schema, type DB } from "@/db";
import { addDays, tradingDaysBetween, type ClosedDays } from "../calendar";
import { buyHoldings, computeSessionValues, makePriceLookup, type DayValue, type PriceAt } from "../scoring";
import { benchmarkLineup } from "../benchmarks";
import { baseEntryPrice, convertPriceAt, storedEntry, toBaseHolding } from "../fx";
import { FACTORS, isFactorKey } from "../factor-catalog";
import { currencyMap, fxContextFrom, fxSymbolsOf } from "./fx-context";

type Season = typeof schema.seasons.$inferSelect;
type Session = typeof schema.sessions.$inferSelect;
export type SeasonBenchmark = typeof schema.seasonBenchmarks.$inferSelect;
type Leg = typeof schema.seasonBenchmarkLegs.$inferSelect;
type Lineup = typeof schema.factorLineups.$inferSelect;
type Item = Leg["items"][number];
/** Un acquisto da cui partono i valori: una tappa, oppure l'unico acquisto dei benchmark senza tappe */
type Purchase = Pick<SeasonBenchmark, "entryDate" | "startValue" | "items">;

const MARGIN_DAYS = 10;

function pricesBetween(db: DB, symbols: string[], from: string, to: string) {
  if (!symbols.length) return Promise.resolve([]);
  return db
    .select()
    .from(schema.prices)
    .where(and(inArray(schema.prices.symbol, symbols), gte(schema.prices.date, from), lte(schema.prices.date, to)));
}

/** Ogni benchmark per conto suo: l'errore di uno non ferma gli altri e si segnala alla fine (nel registro del motore) */
async function each<T>(list: T[], nameOf: (x: T) => string, fn: (x: T) => Promise<unknown>) {
  const errors: string[] = [];
  for (const x of list) {
    try {
      await fn(x);
    } catch (err) {
      errors.push(`${nameOf(x)}: ${(err as Error).message}`);
    }
  }
  if (errors.length) throw new Error(errors.join(" · "));
}

/** Benchmark congelati della stagione */
export async function frozenBenchmarks(db: DB, seasonId: number): Promise<SeasonBenchmark[]> {
  return db.select().from(schema.seasonBenchmarks).where(eq(schema.seasonBenchmarks.seasonId, seasonId));
}

/** Tappe dei benchmark, in ordine di data */
async function legsOf(db: DB, benchmarkIds: number[]): Promise<Leg[]> {
  if (!benchmarkIds.length) return [];
  return db.select().from(schema.seasonBenchmarkLegs).where(inArray(schema.seasonBenchmarkLegs.seasonBenchmarkId, benchmarkIds)).orderBy(asc(schema.seasonBenchmarkLegs.entryDate));
}

/** Composizioni del Factor Team preparate per le sessioni non ancora comprate */
async function plannedSymbols(db: DB, season: Season): Promise<string[]> {
  if (season.factorTeam === "off") return [];
  const rows = await db
    .select({ items: schema.factorLineups.items })
    .from(schema.factorLineups)
    .innerJoin(schema.sessions, eq(schema.sessions.id, schema.factorLineups.sessionId))
    .where(and(eq(schema.sessions.seasonId, season.id), eq(schema.sessions.status, "upcoming")));
  return rows.flatMap((r) => (Array.isArray(r.items) ? r.items.flatMap((i) => i?.symbol ?? []) : []));
}

/**
 * Titoli dei benchmark della stagione: quelli in gara (con `withPrevious` anche quelli della tappa prima, che subito dopo un acquisto
 * si può ancora correggere), quelli preparati per la prossima sessione e, prima dell'acquisto, quelli scelti dal Master.
 */
export async function benchmarkSymbols(db: DB, season: Season, opts: { withPrevious?: boolean } = {}): Promise<string[]> {
  const frozen = await frozenBenchmarks(db, season.id);
  const legs = await legsOf(db, frozen.map((b) => b.id));
  const out = await plannedSymbols(db, season);
  for (const b of frozen) {
    const mine = legs.filter((l) => l.seasonBenchmarkId === b.id);
    const used = mine.length ? mine.slice(opts.withPrevious ? -2 : -1) : [b];
    out.push(...used.flatMap((x) => x.items.map((i) => i.symbol)));
  }
  const ids = season.benchmarkIds ?? [];
  if (!frozen.length && ids.length) {
    const items = await db.select({ symbol: schema.benchmarkItems.symbol }).from(schema.benchmarkItems).where(inArray(schema.benchmarkItems.benchmarkId, ids));
    out.push(...items.map((i) => i.symbol));
  }
  return [...new Set(out)].sort();
}

/** Descrizione della fonte, copiata nella foto congelata (`quoteType` del titolo per i benchmark indice o ETF) */
export function benchmarkSource(b: typeof schema.benchmarks.$inferSelect, quoteType?: string): string {
  if (b.kind === "13f" && b.reportPeriod) return `13F di ${b.filerName ?? b.name} al ${b.reportPeriod.split("-").reverse().join("/")}`;
  if (b.kind === "index") return quoteType === "ETF" ? "ETF" : "Indice di Borsa";
  return b.description?.trim() || "Portafoglio scelto dal Master";
}

/** Titoli, prezzi e cambi d'acquisto alla chiusura di `day` (con l'effetto cambio: prezzo locale e cambio, come per i giocatori) */
const buy = (startValue: number, lineup: { symbol: string; weight: number }[], priceAt: PriceAt, day: string): Item[] =>
  buyHoldings(startValue, lineup, priceAt, day).map((h) => withFx(h, storedEntry(priceAt, h.symbol, day, h.entryPrice)));

/** Acquisto di una sessione: i benchmark in gara passano alla nuova tappa, quelli nuovi entrano. */
export async function lockBenchmarks(db: DB, season: Season, sessions: Session[], session: Session, day: string, priceAt: PriceAt, extra?: ClosedDays): Promise<void> {
  const frozen = await frozenBenchmarks(db, season.id);
  const lineups = season.factorTeam === "off" ? [] : await db.select().from(schema.factorLineups).where(eq(schema.factorLineups.sessionId, session.id));
  const steps: [string, () => Promise<unknown>][] = [
    ["nuova tappa", () => startLegs(db, season, sessions, session, day, frozen, lineups, priceAt, extra)],
    ["Factor Team", () => freezeFactors(db, season, session, day, frozen, lineups, priceAt)],
  ];
  if (session.number === 1 && !frozen.some((b) => b.factorKey == null)) steps.unshift(["libreria", () => freezeChosen(db, season, session, day, priceAt)]);
  await each(steps, ([name]) => name, ([, fn]) => fn());
}

/** Foto congelata di un benchmark e sua prima tappa: o tutte e due o nessuna */
async function freeze(db: DB, session: Session, values: typeof schema.seasonBenchmarks.$inferInsert, moves: Leg["moves"]) {
  await db.transaction(async (t) => {
    const [b] = await t.insert(schema.seasonBenchmarks).values(values).onConflictDoNothing().returning({ id: schema.seasonBenchmarks.id });
    if (!b) return;
    await t.insert(schema.seasonBenchmarkLegs).values({
      seasonBenchmarkId: b.id,
      sessionId: session.id,
      entryDate: values.entryDate,
      startValue: values.startValue,
      origin: "plan",
      items: values.items,
      moves,
    });
  });
}

/** 1ª sessione: foto congelata dei benchmark scelti dalla libreria (una sola volta per stagione) */
async function freezeChosen(db: DB, season: Season, session: Session, day: string, priceAt: PriceAt) {
  const ids = season.benchmarkIds ?? [];
  if (!ids.length) return;
  const [list, items] = await Promise.all([
    db.select().from(schema.benchmarks).where(inArray(schema.benchmarks.id, ids)),
    db.select().from(schema.benchmarkItems).where(inArray(schema.benchmarkItems.benchmarkId, ids)),
  ]);
  const indexSymbols = [...new Set(items.filter((i) => list.some((b) => b.id === i.benchmarkId && b.kind === "index")).map((i) => i.symbol))];
  const types = indexSymbols.length
    ? await db.select({ symbol: schema.stocks.symbol, quoteType: schema.stocks.quoteType }).from(schema.stocks).where(inArray(schema.stocks.symbol, indexSymbols))
    : [];
  await each(list, (b) => b.name, async (b) => {
    const lineup = benchmarkLineup(
      items.filter((i) => i.benchmarkId === b.id).map((i) => ({ symbol: i.symbol, weight: i.weight, position: i.position })),
      season.numStocks,
    );
    if (!lineup.length) return;
    await freeze(
      db,
      session,
      {
        seasonId: season.id,
        benchmarkId: b.id,
        name: b.name,
        avatar: b.avatar,
        kind: b.kind,
        source: benchmarkSource(b, types.find((t) => t.symbol === lineup[0]?.symbol)?.quoteType),
        entryDate: day,
        startValue: season.initialCapital,
        items: buy(season.initialCapital, lineup, priceAt, day),
      },
      null,
    );
  });
}

/**
 * Factor Team: entrano i fattori che hanno una composizione preparata per questa sessione. Di norma tutti alla 1ª;
 * uno rimasto senza dati entra alla prima sessione utile, col capitale iniziale (come un giocatore iscritto in ritardo).
 */
async function freezeFactors(db: DB, season: Season, session: Session, day: string, frozen: SeasonBenchmark[], lineups: Lineup[], priceAt: PriceAt) {
  await each(lineups, (l) => l.factorKey, async (l) => {
    if (!isFactorKey(l.factorKey) || !l.items.length || frozen.some((b) => b.factorKey === l.factorKey)) return;
    const items = buy(season.initialCapital, l.items, priceAt, day);
    await freeze(
      db,
      session,
      { seasonId: season.id, factorKey: l.factorKey, ...FACTORS[l.factorKey], kind: "factor", source: "Factor Team", entryDate: day, startValue: season.initialCapital, items },
      l.moves,
    );
  });
}

/** Nuova tappa per i benchmark già in gara: si chiude quella in corso e si riparte dal suo valore finale */
async function startLegs(
  db: DB,
  season: Season,
  sessions: Session[],
  session: Session,
  day: string,
  frozen: SeasonBenchmark[],
  lineups: Lineup[],
  priceAt: PriceAt,
  extra?: ClosedDays,
) {
  const legs = await legsOf(db, frozen.map((b) => b.id));
  const days = seasonDays(sessions, day, extra);
  await each(frozen, (b) => b.name, async (b) => {
    const mine = legs.filter((l) => l.seasonBenchmarkId === b.id);
    const prev = mine.at(-1);
    if (!prev || prev.entryDate >= day) return; // senza tappe (stagioni di prima) o già comprata
    const end = await saveLegValues(db, b, prev, days, priceAt);
    const lineup = b.factorKey && season.factorTeam === "rebalance" ? lineups.find((l) => l.factorKey === b.factorKey && l.items.length) : undefined;
    const origin: Leg["origin"] = lineup ? "plan" : b.factorKey && season.factorTeam === "rebalance" ? "reset" : "drift";
    // «reset»: nessuna composizione pronta → stessi titoli con i pesi dell'ultimo acquisto
    const weights = lineup?.items ?? (origin === "reset" ? prev.items : driftWeights(prev, day, priceAt));
    await db
      .insert(schema.seasonBenchmarkLegs)
      .values({
        seasonBenchmarkId: b.id,
        sessionId: session.id,
        entryDate: day,
        startValue: end,
        origin,
        items: buy(end, weights, priceAt, day),
        moves: lineup?.moves ?? null,
      })
      .onConflictDoNothing();
  });
}

/** Valore di una posizione: quantità × prezzo; senza prezzo d'acquisto resta l'importo iniziale */
const positionAt = (p: Purchase, i: Item, day: string, priceAt: PriceAt) =>
  i.shares != null && i.entryPrice != null ? i.shares * (priceAt(i.symbol, day) ?? baseEntryPrice(i)!) : (p.startValue * i.weight) / 100;

/** Pesi del momento (non arrotondati: la nuova tappa deve valere esattamente quanto la vecchia) */
function driftWeights(p: Purchase, day: string, priceAt: PriceAt): { symbol: string; weight: number }[] {
  const values = p.items.map((i) => positionAt(p, i, day, priceAt));
  const total = values.reduce((s, v) => s + v, 0);
  return total > 0 ? p.items.map((i, k) => ({ symbol: i.symbol, weight: (values[k] / total) * 100 })) : p.items;
}

/**
 * Valori giornalieri di una tappa. Non passa dal calcolo dei giocatori perché lì i pesi si arrotondano al centesimo
 * per trovare la liquidità: con i pesi del momento nascerebbe una liquidità finta a ogni sessione.
 */
function legValues(p: Purchase, days: string[], priceAt: PriceAt): DayValue[] {
  let before = p.startValue;
  return days.map((date) => {
    const value = p.items.reduce((s, i) => s + positionAt(p, i, date, priceAt), 0);
    const dailyReturn = before > 0 ? value / before - 1 : 0;
    before = value;
    return { date, rawValue: value, value, dailyReturn, cumReturn: value / p.startValue - 1 };
  });
}

/** Ricalcola e salva i valori ufficiali di una tappa (`days` = giorni di gara fino a quello che serve); restituisce il valore finale */
async function saveLegValues(db: DB, b: SeasonBenchmark, leg: Leg, days: string[], priceAt: PriceAt): Promise<number> {
  const repaired = repairBenchmarkHoldings(leg, priceAt);
  if (repaired) {
    await db.update(schema.seasonBenchmarkLegs).set({ items: repaired }).where(eq(schema.seasonBenchmarkLegs.id, leg.id));
    leg.items = repaired;
    if (leg.entryDate === b.entryDate) await db.update(schema.seasonBenchmarks).set({ items: repaired }).where(eq(schema.seasonBenchmarks.id, b.id));
  }
  const values = legValues(leg, days.filter((d) => d > leg.entryDate), priceAt);
  const snaps = schema.benchmarkSnapshots;
  await db.delete(snaps).where(and(eq(snaps.seasonBenchmarkId, b.id), or(gt(snaps.date, leg.entryDate), eq(snaps.provisional, true))));
  if (values.length) {
    await db.insert(snaps).values(values.map((v) => ({ seasonBenchmarkId: b.id, date: v.date, value: v.value, dailyReturn: v.dailyReturn, cumReturn: v.value / b.startValue - 1, provisional: false })));
  }
  return values.at(-1)?.value ?? leg.startValue;
}

/** Tappa in corso e quella prima, fino al giorno `upTo` */
function currentLegs(legs: Leg[], b: SeasonBenchmark, upTo: string): { leg: Leg | null; prev: Leg | null } {
  const mine = legs.filter((l) => l.seasonBenchmarkId === b.id && l.entryDate <= upTo);
  return { leg: mine.at(-1) ?? null, prev: mine.at(-2) ?? null };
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
export function repairBenchmarkHoldings(b: Purchase, priceAt: PriceAt): Item[] | null {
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

/** Valori giornalieri di un benchmark senza tappe: buy & hold dall'ingresso, nessuna carta */
export function benchmarkValues(b: SeasonBenchmark, days: string[], priceAt: PriceAt): DayValue[] {
  return computeSessionValues({ startValue: b.startValue, holdings: b.items.map(toBaseHolding), days, priceAt });
}

/** Ricalcolo ufficiale dei benchmark della stagione fino all'ultimo giorno elaborato */
export async function recomputeBenchmarks(db: DB, season: Season, sessions: Session[], upTo: string, extra?: ClosedDays): Promise<number> {
  const frozen = await frozenBenchmarks(db, season.id);
  if (!frozen.length) return 0;
  const legs = await legsOf(db, frozen.map((b) => b.id));
  const runs = frozen.map((b) => {
    const { leg, prev } = currentLegs(legs, b, upTo);
    // subito dopo l'acquisto (nessun giorno di gara) una chiusura arrivata in ritardo corregge anche la fine della tappa prima;
    // più tardi no: i suoi prezzi non si riscaricano più e uno split li renderebbe incoerenti
    return { b, leg, prev: leg && leg.entryDate === upTo ? prev : null };
  });
  const used: Purchase[] = runs.flatMap((r) => [r.leg ?? r.b, ...(r.prev ? [r.prev] : [])]);
  const symbols = [...new Set(used.flatMap((p) => p.items.map((i) => i.symbol)))];
  const from = addDays(used.reduce((m, p) => (p.entryDate < m ? p.entryDate : m), upTo), -MARGIN_DAYS);
  const fxSyms = await fxSymbolsOf(db, season, symbols);
  const rows = await pricesBetween(db, [...symbols, ...fxSyms], from, upTo);
  const priceAt = convertPriceAt(makePriceLookup(rows), fxContextFrom(season, await currencyMap(db, symbols), rows));
  const days = seasonDays(sessions, upTo, extra);
  await each(runs, (r) => r.b.name, async ({ b, leg, prev }) => {
    if (leg) {
      if (prev) {
        const end = await saveLegValues(db, b, prev, days, priceAt);
        if (Math.abs(end - leg.startValue) > leg.startValue * 1e-9) {
          leg.startValue = end;
          leg.items = buy(end, leg.origin === "drift" ? driftWeights(prev, leg.entryDate, priceAt) : leg.items, priceAt, leg.entryDate);
          await db.update(schema.seasonBenchmarkLegs).set({ startValue: end, items: leg.items }).where(eq(schema.seasonBenchmarkLegs.id, leg.id));
        }
      }
      await saveLegValues(db, b, leg, days, priceAt);
      return;
    }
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
  });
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
  const legs = await legsOf(db, frozen.map((b) => b.id));
  const runs = frozen.map((b) => ({ b, leg: currentLegs(legs, b, day).leg }));
  const used: Purchase[] = runs.map((r) => r.leg ?? r.b);
  const symbols = [...new Set(used.flatMap((p) => p.items.map((i) => i.symbol)))];
  const from = addDays(used.reduce((m, p) => (p.entryDate < m ? p.entryDate : m), day), -MARGIN_DAYS);
  const fxSyms = await fxSymbolsOf(db, season, symbols);
  const official = (await pricesBetween(db, [...symbols, ...fxSyms], from, day)).filter((r) => r.date < day);
  // i prezzi live comprendono i cambi del momento (foto provvisoria)
  const rows = [...official, ...livePrices.map((q) => ({ symbol: q.symbol, date: day, close: q.price }))];
  const priceAt = convertPriceAt(makePriceLookup(rows), fxContextFrom(season, await currencyMap(db, symbols), rows));
  const days = seasonDays(sessions, day, extra);
  const ids = frozen.map((b) => b.id);
  await db.delete(schema.benchmarkSnapshots).where(and(inArray(schema.benchmarkSnapshots.seasonBenchmarkId, ids), eq(schema.benchmarkSnapshots.provisional, true)));
  let n = 0;
  for (const { b, leg } of runs) {
    const mine = days.filter((d) => d > (leg ?? b).entryDate);
    const last = (leg ? legValues(leg, mine, priceAt) : benchmarkValues(b, mine, priceAt)).at(-1);
    if (!last || last.date !== day) continue;
    const v = { ...last, cumReturn: last.value / b.startValue - 1 };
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
