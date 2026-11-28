// Effetto cambio (funzioni pure, usate dal motore e dalle pagine). Senza effetto cambio nulla cambia: prezzi in valuta locale.
//
// Da Yahoo si scarica UNA serie per valuta, «XXX=X» = unità di XXX per 1 dollaro, presa alla chiusura di Wall Street
// di ogni giorno di Borsa USA (il fixing del giorno, uguale per tutti i titoli). Da lì ogni coppia è coerente con le altre:
// valuta base USD → USD/XXX così com'è; base EUR → EUR/XXX = (USD/XXX) ÷ (USD/EUR) dello stesso momento.
import type { Tr } from "@/i18n/tr";
import { majorCurrency } from "./market-cap-rules";
import type { PriceAt } from "./scoring";

export type BaseCurrency = "EUR" | "USD";
export const BASE_CURRENCIES: BaseCurrency[] = ["EUR", "USD"];
export const isBaseCurrency = (v: unknown): v is BaseCurrency => v === "EUR" || v === "USD";

/** Valuta in cui una stagione mostra importi e valori: la base con l'effetto cambio, altrimenti dollari come sempre */
export function moneyCurrency(season: { fxEnabled: boolean; baseCurrency: string } | null | undefined): BaseCurrency {
  return season?.fxEnabled && isBaseCurrency(season.baseCurrency) ? season.baseCurrency : "USD";
}

/** Simbolo Yahoo del cambio di una valuta (intera) contro il dollaro: unità della valuta per 1 USD */
export const fxSymbol = (major: string) => `${major}=X`;
export const isFxSymbol = (symbol: string) => symbol.endsWith("=X");

/** Valute quotate in centesimi su Yahoo (pence, centesimi di rand, agorot): il prezzo va diviso per 100 */
const MINOR = new Set(["GBp", "GBX", "ZAc", "ILA"]);
export const minorDivisor = (currency: string) => (MINOR.has(currency) ? 100 : 1);

/**
 * Valute con un cambio Yahoo affidabile (verifica del 31/10/2026 su 44 valute, serie oraria e giornaliera degli ultimi 20 giorni).
 * Escluse: BGN (Bulgaria, dal 2026 nell'euro: Yahoo non ha più dati) e qualunque valuta non elencata.
 */
export const FX_CURRENCIES = new Set(
  "USD EUR GBP JPY CHF CAD AUD HKD SEK NOK DKK PLN CZK HUF ZAR ILS INR KRW TWD SGD BRL MXN CNY NZD TRY SAR IDR THB MYR PHP CLP ARS COP PEN EGP QAR KWD AED ISK VND PKR NGN KES RON".split(" "),
);

/** La valuta del titolo ha un cambio utilizzabile? (con l'effetto cambio i titoli nelle altre valute non si possono scegliere) */
export function fxSupported(currency: string | null | undefined): boolean {
  return !!currency && FX_CURRENCIES.has(majorCurrency(currency));
}

/** Messaggio per un titolo in una valuta senza cambio */
/** `t` = traduttore dell'area «fx» */
export function fxUnsupportedMessage(symbol: string, currency: string | null | undefined, base: BaseCurrency, t: Tr): string {
  const cur = currency ? majorCurrency(currency) : t("unknownCurrency");
  return t("unsupported", { symbol, cur, base });
}

export type FxContext = {
  base: BaseCurrency;
  currencyOf: (symbol: string) => string | null; // valuta Yahoo del titolo (anche GBp…)
  rateAt: PriceAt; // fixing dei cambi «XXX=X» (unità per 1 USD), ultimo disponibile ≤ giorno
};

/** Fattore di conversione: valuta base per 1 unità del prezzo del titolo nel giorno `date` (null se manca il cambio) */
export function fxFactor(ctx: FxContext, symbol: string, date: string): number | null {
  const currency = ctx.currencyOf(symbol);
  if (!currency) return null;
  const major = majorCurrency(currency);
  const div = minorDivisor(currency);
  if (major === ctx.base) return 1 / div;
  const perUsd = major === "USD" ? 1 : ctx.rateAt(fxSymbol(major), date);
  const basePerUsd = ctx.base === "USD" ? 1 : ctx.rateAt(fxSymbol(ctx.base), date);
  if (!perUsd || !basePerUsd) return null;
  return basePerUsd / perUsd / div;
}

/** Prezzi nella valuta base (prezzo locale × cambio del giorno). Senza effetto cambio restituisce la stessa funzione. */
export function convertPriceAt(priceAt: PriceAt, ctx: FxContext | null): PriceAt {
  if (!ctx) return priceAt;
  const converted: PriceAt = (symbol, date) => {
    const p = priceAt(symbol, date);
    if (p == null) return null;
    const f = fxFactor(ctx, symbol, date);
    return f == null ? null : p * f;
  };
  converted.fx = (symbol, date) => fxFactor(ctx, symbol, date);
  converted.local = priceAt;
  return converted;
}

/** Prezzo d'acquisto nella valuta base, per i calcoli (nel database resta quello locale con il suo cambio) */
export function baseEntryPrice(item: { entryPrice: number | null; entryFx?: number | null }): number | null {
  return item.entryPrice != null && item.entryFx != null ? item.entryPrice * item.entryFx : item.entryPrice;
}

/** Holding pronta per i calcoli (prezzo d'acquisto nella valuta base) */
export function toBaseHolding<T extends { symbol: string; weight: number; entryPrice: number | null; shares: number | null; entryFx?: number | null }>(i: T) {
  return { symbol: i.symbol, weight: i.weight, entryPrice: baseEntryPrice(i), shares: i.shares };
}

/**
 * Da salvare all'acquisto: prezzo locale e cambio. `baseEntry` è il prezzo nella valuta base usato per comprare.
 * Senza effetto cambio (`priceAt.fx` assente) il prezzo resta quello, senza cambio.
 */
export function storedEntry(priceAt: PriceAt, symbol: string, date: string, baseEntry: number | null): { entryPrice: number | null; entryFx: number | null } {
  const f = priceAt.fx?.(symbol, date) ?? null;
  if (!priceAt.fx || baseEntry == null || !f) return { entryPrice: baseEntry, entryFx: null };
  return { entryPrice: baseEntry / f, entryFx: f };
}

/** Coppia mostrata nei prospetti: «EUR/USD», «USD/GBP»… (null se il titolo è già nella valuta base) */
export function fxPairLabel(base: BaseCurrency, currency: string | null | undefined): string | null {
  if (!currency) return null;
  const major = majorCurrency(currency);
  return major === base ? null : `${base}/${major}`;
}

/** Quotazione della coppia (unità della valuta del titolo per 1 della base) dal fattore di conversione */
export function fxPairRate(factor: number | null, currency: string | null | undefined): number | null {
  if (!factor || !currency) return null;
  return 1 / (factor * minorDivisor(currency));
}

/** FXSTD: effetto del cambio dall'acquisto (o da inizio sessione) a oggi */
export function fxReturn(entryFx: number | null | undefined, nowFx: number | null | undefined): number | null {
  return entryFx && nowFx ? nowFx / entryFx - 1 : null;
}

/** Simboli dei cambi da scaricare per un insieme di valute */
export function fxSymbolsFor(base: BaseCurrency, currencies: (string | null | undefined)[]): string[] {
  const majors = new Set<string>();
  for (const c of currencies) if (c) majors.add(majorCurrency(c));
  if (base !== "USD") majors.add(base);
  majors.delete("USD");
  return [...majors].filter((m) => FX_CURRENCIES.has(m)).map(fxSymbol).sort();
}
