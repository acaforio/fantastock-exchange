// Cambi dal database per motore e pagine (anche fuori da Next.js). Senza effetto cambio non legge nulla.
import { and, gte, inArray, lte } from "drizzle-orm";
import { schema, type DB } from "@/db";
import { fxSymbolsFor, isBaseCurrency, isFxSymbol, type FxContext } from "../fx";
import { makePriceLookup, type PriceRow } from "../scoring";

type FxSeason = { fxEnabled: boolean; baseCurrency: string };

/** Valuta Yahoo di ogni titolo (dall'anagrafica) */
export async function currencyMap(db: DB, symbols: string[]): Promise<Map<string, string>> {
  const list = symbols.filter((s) => !isFxSymbol(s));
  if (!list.length) return new Map();
  const rows = await db.select({ symbol: schema.stocks.symbol, currency: schema.stocks.currency }).from(schema.stocks).where(inArray(schema.stocks.symbol, list));
  return new Map(rows.filter((r) => r.currency).map((r) => [r.symbol, r.currency]));
}

/** Simboli dei cambi che servono per questi titoli (vuoto senza effetto cambio) */
export async function fxSymbolsOf(db: DB, season: FxSeason, symbols: string[]): Promise<string[]> {
  if (!season.fxEnabled || !isBaseCurrency(season.baseCurrency)) return [];
  const currencies = await currencyMap(db, symbols);
  return fxSymbolsFor(season.baseCurrency, [...currencies.values()]);
}

/** Contesto dei cambi dalle righe di prezzo già lette (le righe «XXX=X» sono i fixing) */
export function fxContextFrom(season: FxSeason, currencies: Map<string, string>, rows: PriceRow[]): FxContext | null {
  if (!season.fxEnabled || !isBaseCurrency(season.baseCurrency)) return null;
  return { base: season.baseCurrency, currencyOf: (s) => currencies.get(s) ?? null, rateAt: makePriceLookup(rows.filter((r) => isFxSymbol(r.symbol))) };
}

/**
 * Per le pagine: valute dei titoli e fixing dei cambi tra `from` e `to`, più i cambi della foto provvisoria (`live`).
 * null senza effetto cambio (nessuna lettura).
 */
export async function loadFxContext(
  db: DB,
  season: FxSeason,
  symbols: string[],
  from: string,
  to: string,
  live: { date: string } | null = null,
): Promise<FxContext | null> {
  if (!season.fxEnabled || !isBaseCurrency(season.baseCurrency)) return null;
  const currencies = await currencyMap(db, symbols);
  const fxSyms = fxSymbolsFor(season.baseCurrency, [...currencies.values()]);
  const [official, provisional] = fxSyms.length
    ? await Promise.all([
        db.select().from(schema.prices).where(and(inArray(schema.prices.symbol, fxSyms), gte(schema.prices.date, from), lte(schema.prices.date, to))),
        live ? db.select().from(schema.livePrices).where(inArray(schema.livePrices.symbol, fxSyms)) : Promise.resolve([]),
      ])
    : [[], []];
  const rows: PriceRow[] = official.map((r) => ({ symbol: r.symbol, date: r.date, close: r.close }));
  if (live) for (const p of provisional) if (p.date === live.date) rows.push({ symbol: p.symbol, date: p.date, close: p.price });
  return fxContextFrom(season, currencies, rows);
}
