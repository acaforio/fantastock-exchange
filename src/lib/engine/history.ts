// Storico dei prezzi di chiusura da Yahoo (usato dal motore serale, anche fuori da Next.js)
import YahooFinance from "yahoo-finance2";
import { addDays, tradingDaysBetween } from "../calendar";
import { nyseCloseInstant } from "../exchanges";
import { isFxSymbol } from "../fx";
import type { PriceRow } from "../scoring";

export type FetchHistory = (symbol: string, from: string, to: string) => Promise<PriceRow[]>;

let client: InstanceType<typeof YahooFinance> | null = null;

function localDate(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

type ChartResult = {
  meta?: {
    exchangeTimezoneName?: string;
    regularMarketPrice?: number;
    regularMarketTime?: Date | string | number;
    currentTradingPeriod?: { regular?: { start?: Date | string | number; end?: Date | string | number } };
  };
  quotes?: { date: Date | string; close: number | null }[];
};

const toDate = (v: Date | string | number) => (v instanceof Date ? v : new Date(typeof v === "number" && v < 1e12 ? v * 1000 : v));

/**
 * Chiusure giornaliere tra `from` e `to` (inclusi), datate secondo il fuso della Borsa del titolo.
 * Nelle ore dopo la chiusura Yahoo a volte non ha ancora la barra dell'ultimo giorno nello storico:
 * in quel caso si usa l'ultimo prezzo ufficiale (a mercato chiuso è la chiusura del giorno).
 * Le esecuzioni successive del motore riscaricano tutto e la sostituiscono con il dato definitivo.
 */
export const fetchYahooHistory: FetchHistory = async (symbol, from, to) => {
  client ??= new YahooFinance({ suppressNotices: ["yahooSurvey"] });
  if (isFxSymbol(symbol)) return fetchFxFixings(symbol, from, to);
  const res = (await client.chart(symbol, { period1: from, period2: addDays(to, 1), interval: "1d" }, { validateResult: false })) as ChartResult;
  const meta = res.meta ?? {};
  const tz = meta.exchangeTimezoneName ?? "America/New_York";
  const byDate = new Map<string, PriceRow>();
  for (const q of res.quotes ?? []) {
    if (q.close == null || !(q.close > 0)) continue;
    const date = localDate(new Date(q.date), tz);
    if (date >= from && date <= to) byDate.set(date, { symbol, date, close: q.close, source: "yahoo" });
  }

  const price = meta.regularMarketPrice;
  if (price && price > 0 && meta.regularMarketTime != null) {
    const date = localDate(toDate(meta.regularMarketTime), tz);
    const period = meta.currentTradingPeriod?.regular;
    // giornata conclusa: è finito l'orario regolare, oppure il prezzo è di un giorno precedente a quello in corso
    const sessionOver =
      (period?.end != null && Date.now() >= toDate(period.end).getTime()) || (period?.start != null && date < localDate(toDate(period.start), tz));
    if (sessionOver && date >= from && date <= to && !byDate.has(date)) byDate.set(date, { symbol, date, close: price, source: "last" });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
};

/**
 * Cambi («XXX=X», unità per 1 dollaro): per ogni giorno di Borsa USA già chiuso il cambio alla chiusura di Wall Street,
 * dalla barra oraria che termina all'ora di chiusura (uguale per tutti i titoli: è il fixing del giorno).
 * Se Yahoo non ha la barra oraria (valute poco scambiate) vale la chiusura giornaliera del cambio.
 */
async function fetchFxFixings(symbol: string, from: string, to: string): Promise<PriceRow[]> {
  const [hourly, daily] = (await Promise.all([
    client!.chart(symbol, { period1: from, period2: addDays(to, 2), interval: "1h" }, { validateResult: false }).catch(() => ({})),
    client!.chart(symbol, { period1: from, period2: addDays(to, 2), interval: "1d" }, { validateResult: false }),
  ])) as [ChartResult, ChartResult];
  const bars = (hourly.quotes ?? []).filter((q) => q.close != null && q.close > 0).map((q) => ({ start: new Date(q.date).getTime(), close: q.close! }));
  const tz = daily.meta?.exchangeTimezoneName ?? "Europe/London";
  const dailyClose = new Map<string, number>();
  for (const q of daily.quotes ?? []) if (q.close != null && q.close > 0) dailyClose.set(localDate(new Date(q.date), tz), q.close);
  const rows: PriceRow[] = [];
  for (const d of tradingDaysBetween(from, to)) {
    const close = nyseCloseInstant(d).getTime();
    if (close > Date.now()) continue; // il fixing del giorno esiste solo dopo la chiusura di Wall Street
    // ultima barra iniziata prima della chiusura (al massimo 3 ore prima): il suo prezzo finale è il cambio alla chiusura
    const bar = bars.filter((b) => b.start < close && b.start >= close - 3 * 3_600_000).at(-1);
    const value = bar?.close ?? dailyClose.get(d);
    if (value) rows.push({ symbol, date: d, close: value, source: bar ? "yahoo" : "last" });
  }
  return rows;
}

export type LiveQuote = { symbol: string; price: number; marketTime: Date | null; date: string };
export type FetchQuotes = (symbols: string[]) => Promise<LiveQuote[]>;

/** Ultimi prezzi (anche a mercato aperto) per le foto provvisorie: una richiesta ogni 40 titoli */
export const fetchYahooQuotes: FetchQuotes = async (symbols) => {
  client ??= new YahooFinance({ suppressNotices: ["yahooSurvey"] });
  const out: LiveQuote[] = [];
  for (let i = 0; i < symbols.length; i += 40) {
    const res = (await client.quote(symbols.slice(i, i + 40), {}, { validateResult: false })) as unknown as {
      symbol: string;
      regularMarketPrice?: number;
      regularMarketTime?: Date | string | number;
      exchangeTimezoneName?: string;
    }[];
    for (const q of res) {
      if (!q.regularMarketPrice || !(q.regularMarketPrice > 0)) continue;
      const marketTime = q.regularMarketTime != null ? toDate(q.regularMarketTime) : null;
      // i cambi trattano tutta la notte: la loro quotazione vale per il giorno di New York in corso
      const date = marketTime ? localDate(marketTime, isFxSymbol(q.symbol) ? "America/New_York" : (q.exchangeTimezoneName ?? "America/New_York")) : "";
      out.push({ symbol: q.symbol, price: q.regularMarketPrice, marketTime, date });
    }
  }
  return out;
};
