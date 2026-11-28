import "server-only";
// Controlli di un portafoglio contro le regole della stagione che dipendono dai titoli (anagrafica, valuta, capitalizzazione).
// Li usano la registrazione del portafoglio e la modifica dei parametri di una stagione non ancora partita (bozze da ricontrollare).
import { inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { checkMarketCap } from "./market-cap";
import { capMessage } from "./market-cap-rules";
import { fxSupported, fxUnsupportedMessage, moneyCurrency } from "./fx";
import { validatePortfolio, type DraftItem } from "./portfolio-rules";
import { exchangeLocks, unknownExchangeErrors } from "./fair-timing";
import type { ISODate } from "./calendar";
import type { Season } from "./season";
import { translator } from "@/i18n/messages";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";
import { asTr } from "@/i18n/tr";

/**
 * Errori dei titoli: ognuno dev'essere un'azione verificata (tabella stocks), in una valuta ammessa con l'effetto cambio,
 * e le azioni nuove (`added`) sopra la capitalizzazione minima della stagione.
 */
export async function stockRuleErrors(season: Season, symbols: string[], added: string[], locale: Locale = DEFAULT_LOCALE): Promise<string[]> {
  if (!symbols.length) return [];
  const db = await getDb();
  const rows = await db
    .select({ symbol: schema.stocks.symbol, currency: schema.stocks.currency, marketCap: schema.stocks.marketCap, quoteType: schema.stocks.quoteType })
    .from(schema.stocks)
    .where(inArray(schema.stocks.symbol, symbols));
  // gli indici e gli ETF dei benchmark non si possono scegliere
  const equities = rows.filter((r) => r.quoteType === "EQUITY");
  if (equities.length !== new Set(symbols).size) return [translator(locale, "portfolioActions")("notVerified")];
  if (season.fxEnabled) {
    const bad = equities.filter((r) => !fxSupported(r.currency));
    if (bad.length) return bad.map((r) => fxUnsupportedMessage(r.symbol, r.currency, moneyCurrency(season), asTr(translator(locale, "fx"))));
  }
  if (season.minMarketCap) {
    for (const r of equities.filter((e) => added.includes(e.symbol))) {
      const check = await checkMarketCap(r.symbol, r.marketCap, r.currency, season.minMarketCap);
      if (!check.ok) return [capMessage(check, asTr(translator(locale, "marketCap")), locale)];
    }
  }
  return [];
}

/**
 * Una bozza della 1ª sessione rispetta ancora le regole della stagione? (dopo una modifica dei parametri)
 * Restituisce gli errori (vuoto = valida). Alla 1ª sessione non ci sono cambi da contare né Colpi di K.
 */
export async function draftProblems(season: Season, entryDate: ISODate, now: Date, name: string, items: DraftItem[], locale: Locale = DEFAULT_LOCALE): Promise<string[]> {
  const errors = validatePortfolio(
    name,
    items,
    {
      numStocks: season.numStocks,
      maxChanges: season.maxChanges,
      maxCashPct: season.cashMaxPct,
      previousSymbols: null,
    },
    asTr(translator(locale, "portfolioRules")),
  );
  if (errors.length) return errors;
  const symbols = items.map((i) => i.symbol);
  // «Prezzi senza vantaggio»: niente Borse senza calendario per il giorno d'acquisto
  if (season.fairTiming) {
    const { unknown } = exchangeLocks(symbols, entryDate, now);
    if (unknown.length) return unknownExchangeErrors(unknown, locale);
  }
  return stockRuleErrors(season, symbols, symbols, locale);
}
