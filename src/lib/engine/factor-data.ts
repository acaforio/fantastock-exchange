// Dati delle aziende per il «Factor Team», da Yahoo (bilanci, multipli e 13 mesi di prezzi). Gira anche fuori da Next.js.
import YahooFinance from "yahoo-finance2";
import { cleanStock, type FactorStock } from "../factors";
import { FX_CURRENCIES, fxSymbol } from "../fx";
import { majorCurrency } from "../market-cap-rules";

const PARALLEL = 6;
let client: InstanceType<typeof YahooFinance> | null = null;
const yahoo = () => (client ??= new YahooFinance({ suppressNotices: ["yahooSurvey", "ripHistorical"] }));

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
type Loose = Record<string, unknown>;

/** Unità di ogni valuta per 1 dollaro */
export type UsdRates = Record<string, number>;

type RateQuote = { symbol: string; regularMarketPrice?: number };
const yahooRates = async (symbols: string[]) => (await yahoo().quote(symbols, {}, { validateResult: false })) as unknown as RateQuote[];

/** Cambi di tutte le valute. Yahoo a volte ne restituisce solo una parte: quelli mancanti si richiedono, fino a 4 volte */
export async function fetchUsdRates(ask: (symbols: string[]) => Promise<RateQuote[]> = yahooRates, pauseMs = 800): Promise<UsdRates> {
  const rates: UsdRates = { USD: 1 };
  let error: unknown;
  for (let i = 0; i < 4; i++) {
    const missing = [...FX_CURRENCIES].filter((c) => !rates[c]);
    if (!missing.length) break;
    if (i) await new Promise((r) => setTimeout(r, pauseMs * i));
    try {
      for (const r of await ask(missing.map(fxSymbol))) if (r.regularMarketPrice && r.regularMarketPrice > 0) rates[r.symbol.replace("=X", "")] = r.regularMarketPrice;
    } catch (err) {
      error = err;
    }
  }
  if (Object.keys(rates).length === 1) throw error ?? new Error("Yahoo: nessun cambio disponibile");
  return rates;
}

/** Senza il cambio della quotazione o del bilancio i confronti in dollari sarebbero vuoti: meglio i dati di prima */
export function requireRates(symbol: string, currencies: (string | null)[], rates: UsdRates) {
  const missing = currencies.filter((c) => c && !rates[majorCurrency(c)]);
  if (missing.length) throw new Error(`${symbol}: cambio mancante (${missing.join(", ")})`);
}

const toUsd = (amount: number | null, currency: string | null, rates: UsdRates): number | null => {
  const rate = currency ? rates[majorCurrency(currency)] : undefined;
  return amount != null && rate ? amount / rate : null;
};

/** Un'azienda; null se il simbolo non è (più) un'azione */
export async function fetchFactorStock(symbol: string, rates: UsdRates): Promise<FactorStock | null> {
  const [summary, chart] = (await Promise.all([
    yahoo().quoteSummary(symbol, { modules: ["price", "summaryDetail", "defaultKeyStatistics", "financialData", "assetProfile"] }, { validateResult: false }),
    yahoo().chart(symbol, { period1: new Date(Date.now() - 400 * 86_400_000), interval: "1d" }, { validateResult: false }),
  ])) as unknown as [Record<string, Loose | undefined>, { meta?: { exchangeTimezoneName?: string }; quotes?: { adjclose?: number | null; close?: number | null }[] }];
  const price = summary.price ?? {};
  const detail = summary.summaryDetail ?? {};
  const stats = summary.defaultKeyStatistics ?? {};
  const fin = summary.financialData ?? {};
  if (price.quoteType !== "EQUITY") return null;

  const closes = (chart.quotes ?? []).map((q) => q.adjclose ?? q.close).filter((c): c is number => typeof c === "number" && c > 0);
  const n = closes.length;
  const at = (back: number) => (n > back ? closes[n - 1 - back] : null);
  const change = (to: number | null, from: number | null) => (to && from ? to / from - 1 : null);
  const tail = closes.slice(-64);
  const returns = tail.slice(1).map((c, i) => Math.log(c / tail[i]));
  const avg = returns.reduce((s, r) => s + r, 0) / Math.max(1, returns.length);

  const currency = (price.currency as string | undefined) ?? null;
  // il bilancio può essere in un'altra valuta (es. Shell: dollari, quotata in pence): il confronto si fa in dollari
  const books = (fin.financialCurrency as string | undefined) ?? currency;
  requireRates(symbol, [currency, books], rates);
  const capUsd = toUsd(num(price.marketCap), currency, rates);
  const perCap = (amount: number | null) => {
    const usd = toUsd(amount, books, rates);
    return usd != null && capUsd ? usd / capUsd : null;
  };
  const cash = num(fin.totalCash);
  const debt = num(fin.totalDebt);
  return cleanStock({
    symbol,
    name: String(price.longName ?? price.shortName ?? symbol),
    sector: (summary.assetProfile?.sector as string | undefined) ?? null,
    currency,
    exchange: (price.exchangeName as string | undefined) ?? null,
    timezone: chart.meta?.exchangeTimezoneName ?? null,
    capUsd,
    forwardPE: num(detail.forwardPE) ?? num(stats.forwardPE),
    trailingPE: num(detail.trailingPE),
    peg: num(stats.pegRatio),
    priceToBook: num(stats.priceToBook),
    evToEbitda: num(stats.enterpriseToEbitda),
    revenueGrowth: num(fin.revenueGrowth),
    earningsGrowth: num(fin.earningsGrowth),
    grossMargin: num(fin.grossMargins),
    operatingMargin: num(fin.operatingMargins),
    roe: num(fin.returnOnEquity),
    roa: num(fin.returnOnAssets),
    debtToEquity: num(fin.debtToEquity),
    currentRatio: num(fin.currentRatio),
    fcfYield: perCap(num(fin.freeCashflow)),
    netCash: cash != null && debt != null ? perCap(cash - debt) : null,
    dividendYield: num(detail.dividendYield),
    payout: num(detail.payoutRatio),
    drawdown: change(num(price.regularMarketPrice), num(detail.fiftyTwoWeekHigh)),
    mom12: n > 200 ? change(at(21), at(Math.min(252, n - 1))) : null,
    mom6: change(at(0), at(126)),
    ret1m: change(at(0), at(21)),
    vol: returns.length > 30 ? Math.sqrt((returns.reduce((s, r) => s + (r - avg) ** 2, 0) / (returns.length - 1)) * 252) : null,
  });
}

export type FetchFactorStocks = (symbols: string[], onStock: (s: FactorStock) => void) => Promise<{ errors: string[] }>;

/** Scarica le aziende indicate, 6 alla volta; `onStock` riceve ognuna appena arriva. Un errore su un titolo non ferma gli altri */
export const fetchFactorStocks: FetchFactorStocks = async (symbols, onStock) => {
  const rates = await fetchUsdRates();
  const queue = [...symbols];
  const errors: string[] = [];
  const worker = async () => {
    for (let symbol = queue.shift(); symbol; symbol = queue.shift()) {
      try {
        const s = await fetchFactorStock(symbol, rates);
        if (s) onStock(s);
        else errors.push(symbol);
      } catch {
        errors.push(symbol);
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return { errors };
};
