// Scatti: rialzi eccezionali di un'azione in gara in un giorno (funzioni pure, senza database).
// Uno scatto fa nascere il Colpo di K. (chi ha l'azione) e la Robin Hood (chi è in gara senza l'azione).
import { addDays } from "./calendar";
import type { PriceAt, PriceRow } from "./scoring";

export const SIGMA_WINDOW_DAYS = 91; // circa 3 mesi di calendario prima del giorno dello scatto
export const MIN_SIGMA_RETURNS = 40; // con meno rendimenti giornalieri la deviazione standard non è affidabile: vale solo il minimo %
export const SPIKE_LOOKBACK_DAYS = SIGMA_WINDOW_DAYS + 10; // storico da scaricare prima del primo giorno di gara

export type SpikeParams = { spikeSigma: number; spikeMinPct: number };

export type Spike = {
  date: string;
  symbol: string;
  dailyReturn: number; // rialzo del giorno (frazione)
  sigma: number | null; // deviazione standard dei rendimenti giornalieri dei 3 mesi prima (null = storia troppo corta)
  threshold: number; // soglia superata (frazione)
  extra: number; // rialzo oltre la soglia
  holders: number[]; // giocatori che avevano l'azione quel giorno
  recipients: number[]; // giocatori in gara senza l'azione
};

/** Deviazione standard (campionaria) dei rendimenti giornalieri tra chiusure consecutive; null se ce ne sono meno di `MIN_SIGMA_RETURNS` */
export function dailySigma(closes: number[]): number | null {
  const returns: number[] = [];
  for (let i = 1; i < closes.length; i++) if (closes[i - 1] > 0) returns.push(closes[i] / closes[i - 1] - 1);
  if (returns.length < MIN_SIGMA_RETURNS) return null;
  const mean = returns.reduce((s, r) => s + r, 0) / returns.length;
  const variance = returns.reduce((s, r) => s + (r - mean) ** 2, 0) / (returns.length - 1);
  return Math.sqrt(variance);
}

/** Soglia doppia: la più alta tra N deviazioni standard e il rialzo minimo % (senza deviazione standard vale solo il minimo) */
export function spikeThreshold(sigma: number | null, params: SpikeParams): number {
  const min = params.spikeMinPct / 100;
  return sigma == null ? min : Math.max(params.spikeSigma * sigma, min);
}

/** Chiusure di ogni titolo in ordine di data (per la deviazione standard sulle chiusure del titolo stesso) */
export function closesBySymbol(rows: PriceRow[]): Map<string, { date: string; close: number }[]> {
  const map = new Map<string, { date: string; close: number }[]>();
  for (const r of rows) {
    const list = map.get(r.symbol) ?? [];
    list.push({ date: r.date, close: r.close });
    map.set(r.symbol, list);
  }
  for (const list of map.values()) list.sort((a, b) => a.date.localeCompare(b.date));
  return map;
}

/**
 * Un titolo ha fatto uno scatto nel giorno `day`? Rendimento come nel gioco (chiusura del giorno su quella del giorno di Borsa USA prima:
 * per i titoli esteri fermi vale 0%); deviazione standard sulle chiusure del titolo nei 3 mesi prima del giorno.
 */
export function stockSpike(
  closes: { date: string; close: number }[],
  day: string,
  prevDay: string,
  priceAt: PriceAt,
  symbol: string,
  params: SpikeParams,
): Pick<Spike, "dailyReturn" | "sigma" | "threshold" | "extra"> | null {
  const now = priceAt(symbol, day);
  const before = priceAt(symbol, prevDay);
  if (!now || !before || !(before > 0)) return null;
  const dailyReturn = now / before - 1;
  const from = addDays(day, -SIGMA_WINDOW_DAYS);
  const sigma = dailySigma(closes.filter((c) => c.date >= from && c.date < day).map((c) => c.close));
  const threshold = spikeThreshold(sigma, params);
  if (!(dailyReturn > threshold)) return null;
  return { dailyReturn, sigma, threshold, extra: dailyReturn - threshold };
}

export type SpikePlayer = { userId: number; symbolsOn: (day: string) => string[] };

/**
 * Tutti gli scatti dei titoli in gara nei giorni indicati.
 * `players` = giocatori con un portafoglio in gara (non in penalità), con i titoli che avevano in ogni giorno.
 */
export function findSpikes(input: {
  days: string[];
  prevDay: (day: string) => string;
  players: SpikePlayer[];
  rows: PriceRow[];
  priceAt: PriceAt;
  params: SpikeParams;
}): Spike[] {
  const { days, prevDay, players, priceAt, params } = input;
  const closes = closesBySymbol(input.rows);
  const out: Spike[] = [];
  for (const day of days) {
    const held = players.map((p) => ({ userId: p.userId, symbols: new Set(p.symbolsOn(day)) }));
    const symbols = [...new Set(held.flatMap((h) => [...h.symbols]))].sort();
    for (const symbol of symbols) {
      const hit = stockSpike(closes.get(symbol) ?? [], day, prevDay(day), priceAt, symbol, params);
      if (!hit) continue;
      out.push({
        date: day,
        symbol,
        ...hit,
        holders: held.filter((h) => h.symbols.has(symbol)).map((h) => h.userId),
        recipients: held.filter((h) => !h.symbols.has(symbol)).map((h) => h.userId),
      });
    }
  }
  return out;
}

/** Robin Hood: per ogni scatto l'extra si divide in parti uguali tra chi non aveva l'azione; a fine sessione una carta a testa con la somma */
export function robinHoodShares(spikes: Pick<Spike, "extra" | "recipients">[]): Map<number, number> {
  const out = new Map<number, number>();
  for (const s of spikes) {
    if (!s.recipients.length || !(s.extra > 0)) continue;
    const share = s.extra / s.recipients.length;
    for (const u of s.recipients) out.set(u, (out.get(u) ?? 0) + share);
  }
  return out;
}

/** Colpo di K.: un blocco per giocatore e azione (il primo scatto), mai per gli scatti dell'ultimo giorno della sessione */
export function colpoAwards(spikes: Pick<Spike, "date" | "symbol" | "holders">[], sessionEnd: string): { userId: number; symbol: string; date: string }[] {
  const out: { userId: number; symbol: string; date: string }[] = [];
  for (const s of [...spikes].sort((a, b) => a.date.localeCompare(b.date))) {
    if (s.date >= sessionEnd) continue;
    for (const u of s.holders) if (!out.some((x) => x.userId === u && x.symbol === s.symbol)) out.push({ userId: u, symbol: s.symbol, date: s.date });
  }
  return out;
}
