// Carte delle opzioni: Airbag Option (put sul proprio portafoglio, ai primi 2) e Autostop Option (call sul portafoglio di uno dei primi 4, agli ultimi 2).
// Funzioni pure, senza database: prezzo con Black & Scholes, volatilità del portafoglio, calendario delle assegnazioni, destinatari, incassi.
import { MIN_SIGMA_RETURNS } from "./spikes";
import type { PriceAt } from "./scoring";

export const TRADING_DAYS_YEAR = 252;
export const EWMA_LAMBDA = 0.94; // media mobile esponenziale (RiskMetrics)
export const FALLBACK_CORRELATION = 0.3; // correlazione usata per i titoli con poca storia
export const QUOTE_MINUTES = 5; // validità di un prezzo chiesto con «Fai il prezzo»
export const MAX_QUOTES = 2; // la 2ª richiesta è definitiva
export const MIN_OPTION_SESSIONS = 4; // stagioni con almeno 4 sessioni
export const MIN_OPTION_PLAYERS = 6; // giocatori in gara necessari (primi 2, ultimi 2, 4 riferimenti diversi da sé)
export const AUTOSTOP_CHOICES = 4; // l'Autostop sceglie tra i primi 4 della classifica

export type OptionKind = "put" | "call";
export type OptionParams = { optionMarkupPct: number; optionVolFloorPct: number; optionNewStockVolPct: number; optionRatePct: number };

// ---------------------------------------------------------------- Black & Scholes

/** Funzione di ripartizione della normale standard (errore < 1,5·10⁻⁷) */
export function normCdf(x: number): number {
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return x >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}

function d1d2(spot: number, strike: number, sigma: number, years: number, rate: number) {
  const v = sigma * Math.sqrt(years);
  const d1 = (Math.log(spot / strike) + (rate + (sigma * sigma) / 2) * years) / v;
  return { d1, d2: d1 - v };
}

/** Call europea (tasso continuo `rate`, volatilità annua `sigma`, durata in anni `years`) */
export function bsCall(spot: number, strike: number, sigma: number, years: number, rate = 0): number {
  if (years <= 0 || sigma <= 0) return Math.max(0, spot - strike * Math.exp(-rate * Math.max(0, years)));
  const { d1, d2 } = d1d2(spot, strike, sigma, years, rate);
  return spot * normCdf(d1) - strike * Math.exp(-rate * years) * normCdf(d2);
}

/** Put europea */
export function bsPut(spot: number, strike: number, sigma: number, years: number, rate = 0): number {
  if (years <= 0 || sigma <= 0) return Math.max(0, strike * Math.exp(-rate * Math.max(0, years)) - spot);
  const { d1, d2 } = d1d2(spot, strike, sigma, years, rate);
  return strike * Math.exp(-rate * years) * normCdf(-d2) - spot * normCdf(-d1);
}

/**
 * Prezzo di un'opzione per 1 $ di nozionale: sottostante normalizzato allo strike (strike = 1, spot = valore del momento ÷ strike).
 * Durata = giorni di Borsa fino alla scadenza ÷ 252; tasso r % annuo del Master.
 */
export function optionFairPct(kind: OptionKind, moneyness: number, sigma: number, tradingDays: number, ratePct: number): number {
  const years = tradingDays / TRADING_DAYS_YEAR;
  const rate = ratePct / 100;
  return kind === "put" ? bsPut(moneyness, 1, sigma, years, rate) : bsCall(moneyness, 1, sigma, years, rate);
}

/** Premio = prezzo equo × (1 + ricarico del Master) */
export function withMarkup(fairPct: number, markupPct: number): number {
  return fairPct * (1 + markupPct / 100);
}

/** Movimento tipico del portafoglio nella sessione (una deviazione standard): σ × √(giorni ÷ 252) */
export function typicalMove(sigma: number, tradingDays: number): number {
  return sigma * Math.sqrt(tradingDays / TRADING_DAYS_YEAR);
}

// ---------------------------------------------------------------- volatilità del portafoglio

export type BasketStock = { symbol: string; weight: number; sigma: number; fallback: boolean };
export type BasketSigma = { sigma: number; sigma3m: number | null; sigmaEwma: number | null; stocks: BasketStock[] };

/** Rendimenti giornalieri di un titolo sul calendario USA (`null` dove manca una delle due chiusure) */
function dailyReturns(symbol: string, days: string[], priceAt: PriceAt): (number | null)[] {
  const out: (number | null)[] = [];
  for (let t = 1; t < days.length; t++) {
    const a = priceAt(symbol, days[t - 1]);
    const b = priceAt(symbol, days[t]);
    out.push(a && b && a > 0 && b > 0 ? b / a - 1 : null);
  }
  return out;
}

/**
 * Volatilità annua di un portafoglio: √(wᵀΣw) con le covarianze dei rendimenti giornalieri nei giorni di Borsa USA indicati
 * (circa 3 mesi prima dell'acquisto; per i titoli esteri vale l'ultima chiusura ≤ giorno USA, come nel gioco).
 * Due matrici: campionaria e media mobile esponenziale (λ = 0,94). I titoli con meno di 40 rendimenti usano la volatilità di riserva
 * del Master e correlazione 0,3 con gli altri. Volatilità usata = la più alta tra le due e il minimo del Master.
 */
export function basketSigma(
  holdings: { symbol: string; weight: number }[],
  days: string[],
  priceAt: PriceAt,
  params: Pick<OptionParams, "optionVolFloorPct" | "optionNewStockVolPct">,
): BasketSigma {
  const floor = params.optionVolFloorPct / 100;
  const fallbackDaily = params.optionNewStockVolPct / 100 / Math.sqrt(TRADING_DAYS_YEAR);
  const series = holdings.map((h) => dailyReturns(h.symbol, days, priceAt));
  const valid = series.map((s) => s.filter((x) => x != null).length >= MIN_SIGMA_RETURNS);
  const w = holdings.map((h) => h.weight / 100);
  const n = holdings.length;
  if (!n) return { sigma: floor, sigma3m: null, sigmaEwma: null, stocks: [] };

  // covarianza campionaria ed esponenziale di una coppia sui giorni in cui ci sono entrambi i rendimenti
  const pair = (i: number, j: number) => {
    const a: number[] = [];
    const b: number[] = [];
    series[i].forEach((x, t) => {
      const y = series[j][t];
      if (x != null && y != null) {
        a.push(x);
        b.push(y);
      }
    });
    if (a.length < MIN_SIGMA_RETURNS) return null;
    const ma = a.reduce((s, x) => s + x, 0) / a.length;
    const mb = b.reduce((s, x) => s + x, 0) / b.length;
    const sample = a.reduce((s, x, k) => s + (x - ma) * (b[k] - mb), 0) / (a.length - 1);
    const seed = Math.min(20, a.length);
    let ewma = a.slice(0, seed).reduce((s, x, k) => s + x * b[k], 0) / seed;
    for (let k = seed; k < a.length; k++) ewma = EWMA_LAMBDA * ewma + (1 - EWMA_LAMBDA) * a[k] * b[k];
    return { sample, ewma };
  };

  const sample: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  const ewma: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    const own = valid[i] ? pair(i, i) : null;
    sample[i][i] = own ? own.sample : fallbackDaily ** 2;
    ewma[i][i] = own ? own.ewma : fallbackDaily ** 2;
  }
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const c = valid[i] && valid[j] ? pair(i, j) : null;
      const s = c ? c.sample : FALLBACK_CORRELATION * Math.sqrt(sample[i][i] * sample[j][j]);
      const e = c ? c.ewma : FALLBACK_CORRELATION * Math.sqrt(ewma[i][i] * ewma[j][j]);
      sample[i][j] = sample[j][i] = s;
      ewma[i][j] = ewma[j][i] = e;
    }
  }
  const annual = (m: number[][]) => {
    let v = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) v += w[i] * w[j] * m[i][j];
    return Math.sqrt(Math.max(0, v) * TRADING_DAYS_YEAR);
  };
  const sigma3m = annual(sample);
  const sigmaEwma = annual(ewma);
  return {
    sigma: Math.max(sigma3m, sigmaEwma, floor),
    sigma3m,
    sigmaEwma,
    stocks: holdings.map((h, i) => ({ symbol: h.symbol, weight: h.weight, sigma: Math.sqrt(sample[i][i] * TRADING_DAYS_YEAR), fallback: !valid[i] })),
  };
}

// ---------------------------------------------------------------- calendario e destinatari

/**
 * Sessioni alla cui fine si consegnano le carte delle opzioni (valgono nella sessione dopo): dalla sessione centrale (⌈S/2⌉)
 * a sessioni alterne, mai alla fine della penultima (l'ultima sessione resta senza opzioni). Stagioni con almeno 4 sessioni.
 * Esempi: 4 → [2] · 5 → [3] · 6 → [3] · 7 → [4] · 8 → [4, 6] · 12 → [6, 8, 10].
 */
export function optionSchedule(numSessions: number): number[] {
  if (numSessions < MIN_OPTION_SESSIONS) return [];
  const out: number[] = [];
  for (let k = Math.ceil(numSessions / 2); k <= numSessions - 2; k += 2) out.push(k);
  return out;
}

export type OptionCandidate = { userId: number; value: number; rewards: number; seniority: number };
export type OptionAwards = { airbag: number[]; autostop: { userId: number; refs: number[] }[] };

/**
 * Classifica Performance della stagione (valore del portafoglio; a parità i premi, poi chi si è iscritto prima):
 * Airbag ai primi 2, Autostop agli ultimi 2 con i primi 4 come riferimenti (escluso sé). Servono almeno 6 giocatori in gara.
 */
export function optionRecipients(candidates: OptionCandidate[]): OptionAwards {
  if (candidates.length < MIN_OPTION_PLAYERS) return { airbag: [], autostop: [] };
  const order = [...candidates].sort((a, b) => b.value - a.value || b.rewards - a.rewards || a.seniority - b.seniority).map((c) => c.userId);
  const top = order.slice(0, AUTOSTOP_CHOICES);
  return {
    airbag: order.slice(0, 2),
    autostop: order
      .slice(-2)
      .reverse()
      .map((userId) => ({ userId, refs: top.filter((u) => u !== userId) })),
  };
}

// ---------------------------------------------------------------- incassi

/** Incasso a scadenza (o se la sessione finisse oggi) per 1 $ di nozionale: put = max(0, 1 − valore/strike), call = max(0, valore/strike − 1) */
export function optionPayoff(kind: OptionKind, value: number, strike: number): number {
  if (!(strike > 0)) return 0;
  return kind === "put" ? Math.max(0, 1 - value / strike) : Math.max(0, value / strike - 1);
}

/** Scenari della scheda: variazione del sottostante nella sessione → risultato netto dell'opzione (incasso − premio), in punti */
export function optionScenarios(kind: OptionKind, premiumPct: number, moves = [-0.05, -0.02, 0, 0.02, 0.05]) {
  return moves.map((move) => ({ move, payoff: optionPayoff(kind, 1 + move, 1), net: optionPayoff(kind, 1 + move, 1) - premiumPct }));
}
