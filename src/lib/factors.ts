// Regole del «Factor Team» (funzioni pure): dai dati delle aziende alle azioni scelte da ogni fattore.
// Ogni fattore ha una regola per comprare (filtro + punteggio) e una per vendere. Nessun intervento a mano:
// i dati fuori scala si scartano prima e, se i titoli adatti non bastano, i filtri si allargano per gradi.
import { FACTOR_THEMES, type FactorTheme } from "@/data/factor-universe";
import { normalizeWeights } from "./benchmarks";
import { equalWeights, type DraftItem } from "./portfolio-rules";
import type { FactorKey } from "./factor-catalog";
import type { StoredText } from "./notice-text";

type N = number | null;

/** Dati di un'azienda: rapporti e tassi in decimali (0,15 = 15%), `debtToEquity` in % come lo dà Yahoo */
export type FactorStock = {
  symbol: string;
  name: string;
  sector: string | null;
  currency: string | null;
  exchange: string | null;
  timezone?: string | null;
  capUsd: N;
  forwardPE: N;
  trailingPE: N;
  peg: N;
  priceToBook: N;
  evToEbitda: N;
  revenueGrowth: N;
  earningsGrowth: N;
  grossMargin: N;
  operatingMargin: N;
  roe: N;
  roa: N;
  debtToEquity: N;
  currentRatio: N;
  fcfYield: N; // cassa generata / capitalizzazione
  netCash: N; // (cassa − debiti) / capitalizzazione
  dividendYield: N;
  payout: N;
  drawdown: N; // distanza dal massimo di 52 settimane (−0,3 = −30%)
  mom12: N; // rendimento degli ultimi 12 mesi escluso l'ultimo
  mom6: N;
  ret1m: N;
  vol: N; // volatilità annua (3 mesi)
};

type Metric = { [K in keyof FactorStock]: FactorStock[K] extends N ? K : never }[Exclude<keyof FactorStock, "symbol" | "name" | "sector" | "currency" | "exchange" | "timezone">];

/** Valori credibili: fuori da qui il dato è considerato sbagliato (o senza significato) e si ignora */
const RANGES: Partial<Record<Metric, [number, number]>> = {
  forwardPE: [0.5, 500],
  trailingPE: [0.5, 1000],
  peg: [0.01, 50],
  priceToBook: [0.05, 200],
  evToEbitda: [0.5, 300],
  revenueGrowth: [-0.95, 5],
  earningsGrowth: [-1, 20],
  grossMargin: [-1, 1],
  operatingMargin: [-3, 1],
  roe: [-3, 3],
  roa: [-1, 1],
  debtToEquity: [0, 3000],
  currentRatio: [0.01, 50],
  fcfYield: [-0.5, 0.4],
  netCash: [-10, 2],
  dividendYield: [0, 0.2],
  payout: [0, 10],
  drawdown: [-0.99, 0.05],
  mom12: [-0.95, 10],
  mom6: [-0.95, 10],
  ret1m: [-0.9, 3],
  vol: [0.02, 3],
};

export function cleanStock(s: FactorStock): FactorStock {
  const out = { ...s };
  for (const [key, [min, max]] of Object.entries(RANGES) as [Metric, [number, number]][]) {
    const v = out[key];
    if (v != null && !(Number.isFinite(v) && v >= min && v <= max)) out[key] = null;
  }
  // Londra: Yahoo confronta prezzi in pence e patrimonio in sterline (o dollari)
  if (s.symbol.endsWith(".L")) out.priceToBook = null;
  return out;
}

export type FactorArea = "US" | "EU" | "AS";
export const areaOf = (symbol: string): FactorArea => (!symbol.includes(".") ? "US" : /\.(T|HK|KS|KQ|TW|TWO|SI|AX|SS|SZ|NS|BO)$/.test(symbol) ? "AS" : "EU");

const themesOf = (symbol: string) => (Object.keys(FACTOR_THEMES) as FactorTheme[]).filter((t) => (FACTOR_THEMES[t] as readonly string[]).includes(symbol));

// ---------- punteggi ----------

type Ranks = Record<string, (s: FactorStock) => N>;
const RANKED: [string, Metric, 1 | -1][] = [
  ["cheapPE", "forwardPE", -1], ["cheapEV", "evToEbitda", -1], ["cheapPB", "priceToBook", -1], ["fcf", "fcfYield", 1], ["lowDebt", "debtToEquity", -1],
  ["revenue", "revenueGrowth", 1], ["earnings", "earningsGrowth", 1], ["gross", "grossMargin", 1], ["operating", "operatingMargin", 1], ["roe", "roe", 1], ["roa", "roa", 1],
  ["mom12", "mom12", 1], ["mom6", "mom6", 1], ["calm", "vol", -1], ["yield", "dividendYield", 1], ["fallen", "drawdown", -1], ["cash", "netCash", 1],
];

/** Posizione di ogni azienda tra tutte (0 = la peggiore, 1 = la migliore) per ciascun dato */
function ranksOf(pool: FactorStock[]): Ranks {
  const out: Ranks = {};
  for (const [name, key, dir] of RANKED) {
    const values = pool.map((s) => s[key]).filter((v): v is number => v != null).map((v) => v * dir).sort((a, b) => a - b);
    out[name] = (s) => {
      const v = s[key];
      if (v == null) return null;
      let lo = 0;
      let hi = values.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (values[mid] < v * dir) lo = mid + 1;
        else hi = mid;
      }
      return lo / Math.max(1, values.length - 1);
    };
  }
  return out;
}

/** Media dei punteggi: serve almeno metà dei dati, quelli mancanti valgono 0,3 (chi non è trasparente non è favorito) */
function mean(xs: N[]): N {
  const known = xs.filter((x) => x != null).length;
  return known * 2 < xs.length || !known ? null : xs.reduce<number>((a, x) => a + (x ?? 0.3), 0) / xs.length;
}

const pegOf = (s: FactorStock) => s.peg ?? (s.forwardPE != null && (s.earningsGrowth ?? 0) > 0 ? s.forwardPE / (s.earningsGrowth! * 100) : null);
const atLeast = (v: N, min: number) => v != null && v >= min;
const atMost = (v: N, max: number) => v != null && v <= max;
/** debiti contenuti; il dato manca soprattutto per le banche, dove non ha senso */
const debtBelow = (s: FactorStock, max: number) => (s.debtToEquity ?? 0) < max;

type Rule = {
  score: (s: FactorStock, r: Ranks) => N;
  /** grado 0 = regola piena, 1 = soglie più larghe, 2 = basta che il punteggio esista */
  fits: (s: FactorStock, level: 0 | 1) => boolean;
  /** motivo per vendere un titolo posseduto (null = si tiene) */
  sell: (s: FactorStock, r: Ranks) => StoredText | null;
};
const why = (key: string, params?: StoredText["params"]): StoredText => ({ key: `factorReasons.${key}`, ...(params ? { params } : {}) });

const valueScore: Rule["score"] = (s, r) => mean([r.cheapPE(s), r.cheapEV(s), r.fcf(s), r.lowDebt(s)]);

const RULES: Record<Exclude<FactorKey, "quant">, Rule> = {
  value: {
    score: valueScore,
    fits: (s, l) => atLeast(s.trailingPE, 0) && atLeast(s.fcfYield, l ? 0 : 0.02) && debtBelow(s, l ? 250 : 150),
    sell: (s, r) => (s.fcfYield != null && s.fcfYield <= 0 ? why("cashNegative") : (valueScore(s, r) ?? 1) < 0.5 ? why("discountGone") : null),
  },
  growth: {
    score: (s, r) => mean([r.revenue(s), r.revenue(s), r.gross(s)]),
    fits: (s, l) => atLeast(s.revenueGrowth, l ? 0.1 : 0.15) && atLeast(s.grossMargin, 0),
    sell: (s) => (s.revenueGrowth != null && s.revenueGrowth < 0.1 ? why("growthSlow", { pct: { pct: s.revenueGrowth } }) : null),
  },
  garp: {
    score: (s, r) => {
      const peg = pegOf(s);
      return mean([peg == null ? null : Math.max(0, Math.min(1, 1.5 - peg)), r.earnings(s), r.fcf(s)]);
    },
    fits: (s, l) => {
      const peg = pegOf(s);
      return peg != null && peg >= 0.5 && peg <= (l ? 2 : 1.5) && atLeast(s.earningsGrowth, l ? 0 : 0.05) && atLeast(s.fcfYield, 0) && debtBelow(s, l ? 250 : 150);
    },
    sell: (s) => {
      const peg = pegOf(s);
      if (peg != null && peg > 2) return why("pegHigh", { peg: { dec: peg } });
      return s.earningsGrowth != null && s.earningsGrowth <= 0 ? why("earningsDown") : null;
    },
  },
  quality: {
    score: (s, r) => mean([r.roe(s), r.roa(s), r.operating(s), r.lowDebt(s)]),
    fits: (s, l) => atLeast(s.roe, l ? 0.12 : 0.15) && atLeast(s.operatingMargin, l ? 0.15 : 0.2) && debtBelow(s, l ? 100 : 80),
    sell: (s) =>
      s.roe != null && s.roe < 0.12 ? why("roeDown") : (s.debtToEquity ?? 0) > 100 ? why("debtUp") : s.operatingMargin != null && s.operatingMargin < 0.15 ? why("marginDown") : null,
  },
  dividend: {
    score: (s, r) => mean([r.yield(s), s.payout == null ? null : Math.max(0, 1 - s.payout), r.fcf(s)]),
    fits: (s, l) =>
      atLeast(s.dividendYield, 0.02) && atMost(s.dividendYield, l ? 0.08 : 0.06) && atLeast(s.payout, 0.01) && atMost(s.payout, l ? 0.85 : 0.7) && (l === 1 || (s.fcfYield ?? 0) > s.dividendYield!),
    sell: (s) => (s.dividendYield != null && s.dividendYield < 0.015 ? why("dividendCut") : s.payout != null && s.payout > 0.9 ? why("payoutHigh", { pct: { num: Math.round(s.payout * 100) } }) : null),
  },
  momentum: {
    score: (s, r) => mean([r.mom12(s), r.mom12(s), r.mom6(s)]),
    fits: (s, l) => atLeast(s.mom12, l ? 0.05 : 0.2) && (l === 1 || (s.earningsGrowth ?? 0) >= 0),
    sell: (s, r) => (s.ret1m != null && s.ret1m < -0.1 ? why("trendBroken", { pct: { pct: s.ret1m } }) : (r.mom12(s) ?? 1) < 0.6 ? why("strengthLost") : null),
  },
  turnaround: {
    score: (s, r) => mean([r.fallen(s), r.fallen(s), s.ret1m == null ? null : s.ret1m > 0 ? 1 : 0]),
    fits: (s, l) => atMost(s.drawdown, l ? -0.2 : -0.3) && atLeast(s.currentRatio, 1) && (s.netCash ?? -1) > (l ? -1.5 : -0.5),
    sell: (s) => (s.drawdown != null && s.drawdown > -0.1 ? why("recovered") : s.currentRatio != null && s.currentRatio < 0.9 ? why("liquidityLow") : null),
  },
  special: {
    score: (s, r) => mean([r.cheapPB(s), r.cheapPB(s), r.fcf(s), r.cash(s)]),
    fits: (s, l) => atMost(s.priceToBook, l ? 1.8 : 1.2) && atLeast(s.fcfYield, l ? -0.02 : 0),
    sell: (s) => (s.priceToBook != null && s.priceToBook > 2 ? why("assetGapClosed") : null),
  },
  megatrend: {
    score: (s, r) => mean([r.revenue(s), r.mom12(s)]),
    fits: (s, l) => themesOf(s.symbol).length > 0 && (s.forwardPE ?? 0) < (l ? 100 : 60),
    sell: (s) => (s.forwardPE != null && s.forwardPE > 100 ? why("tooExpensive", { pe: { num: Math.round(s.forwardPE) } }) : null),
  },
};

const quantScore: Rule["score"] = (s, r) => mean([mean([r.cheapPE(s), r.fcf(s)]), mean([r.roe(s), r.operating(s)]), r.mom12(s), r.calm(s)]);

/** Il Quant vende chi esce dalla parte alta della sua classifica (il doppio dei titoli che tiene, almeno 16) */
function quantRule(pool: FactorStock[], ranks: Ranks, n: number): Rule {
  const top = new Set(
    pool
      .map((s) => ({ symbol: s.symbol, score: quantScore(s, ranks) }))
      .filter((x) => x.score != null)
      .sort((a, b) => b.score! - a.score! || a.symbol.localeCompare(b.symbol))
      .slice(0, Math.max(16, n * 2))
      .map((x) => x.symbol),
  );
  return {
    score: quantScore,
    fits: (s, l) => l === 1 || [s.forwardPE, s.fcfYield, s.roe, s.operatingMargin, s.mom12, s.vol].every((v) => v != null),
    sell: (s) => (top.has(s.symbol) ? null : why("modelOut")),
  };
}

// ---------- composizione ----------

export type FactorMove = { symbol: string; reason: StoredText };
export type FactorLineup = { items: DraftItem[]; sells: FactorMove[]; buys: FactorMove[] };

export type LineupInput = {
  key: FactorKey;
  /** tutte le aziende con dati (già passate da `cleanStock`): i punteggi si calcolano sul loro insieme */
  stocks: FactorStock[];
  numStocks: number;
  /** la stagione ammette questo titolo? (capitalizzazione minima, Borsa, valuta) */
  allowed?: (s: FactorStock) => boolean;
  /** titoli in gara (ribilanciamento); senza, si sceglie tutto da capo */
  previous?: string[];
  /** azioni nuove ammesse rispetto a `previous` */
  maxChanges?: number;
};

const BUY_REASON: Record<FactorKey, (s: FactorStock) => StoredText> = {
  value: (s) => why("buyValue", { pe: { num: Math.round(s.forwardPE ?? s.trailingPE ?? 0) }, pct: { n2: (s.fcfYield ?? 0) * 100 } }),
  growth: (s) => why("buyGrowth", { pct: { pct: s.revenueGrowth ?? 0 } }),
  garp: (s) => why("buyGarp", { peg: { dec: pegOf(s) ?? 0 } }),
  quality: (s) => why("buyQuality", { pct: { n2: (s.roe ?? 0) * 100 } }),
  dividend: (s) => why("buyDividend", { pct: { n2: (s.dividendYield ?? 0) * 100 } }),
  momentum: (s) => why("buyMomentum", { pct: { pct: s.mom12 ?? 0 } }),
  turnaround: (s) => why("buyTurnaround", { pct: { pct: s.drawdown ?? 0 } }),
  special: (s) => why("buySpecial", { pb: { dec: s.priceToBook ?? 0 } }),
  quant: () => why("buyQuant"),
  megatrend: (s) => {
    const theme = themesOf(s.symbol)[0];
    return theme ? why("buyMegatrend", { theme: { k: `factorReasons.theme.${theme}` } }) : why("buyQuant");
  },
};

/**
 * Azioni e pesi di un fattore. Da capo: i migliori ammessi. In ribilanciamento: escono (i peggiori per primi) i titoli che
 * danno il segnale di vendita, fino a `maxChanges`, e solo se c'è un sostituto adatto; gli altri restano.
 * Se i titoli ammessi sono meno di `numStocks` si usano tutti quelli che ci sono.
 */
export function factorLineup(input: LineupInput): FactorLineup {
  const { key, numStocks: n, allowed = () => true } = input;
  const bySymbol = new Map(input.stocks.map((s) => [s.symbol, s]));
  const pool = [...bySymbol.values()];
  const ranks = ranksOf(pool);
  const rule = key === "quant" ? quantRule(pool, ranks, n) : RULES[key];
  const candidates = pool
    .filter(allowed)
    .map((s) => {
      const score = rule.score(s, ranks);
      const keepable = !rule.sell(s, ranks);
      return { s, score: score ?? -1, level: score == null ? 3 : keepable && rule.fits(s, 0) ? 0 : keepable && rule.fits(s, 1) ? 1 : 2 };
    })
    .sort((a, b) => a.level - b.level || b.score - a.score || a.s.symbol.localeCompare(b.s.symbol));

  // varietà: non più di 2 titoli per settore e di 5 per area con 8 azioni, in proporzione con gli altri numeri
  const maxSector = key === "megatrend" ? n : Math.max(2, Math.ceil(n / 4));
  const maxArea = n < 3 ? n : Math.ceil(n * (key === "quant" ? 0.5 : 0.6));
  const chosen: string[] = [];
  const sold = new Set<string>();

  const pick = (maxLevel: number): string | null => {
    const count = (test: (s: FactorStock) => boolean) => chosen.filter((x) => bySymbol.has(x) && test(bySymbol.get(x)!)).length;
    const free = candidates.filter((c) => c.level <= maxLevel && !chosen.includes(c.s.symbol) && !sold.has(c.s.symbol));
    for (let level = 0; level <= maxLevel; level++) {
      const now = free.filter((c) => c.level <= level && count((x) => areaOf(x.symbol) === areaOf(c.s.symbol)) < maxArea && count((x) => x.sector === c.s.sector) < maxSector);
      if (!now.length) continue;
      if (key !== "megatrend") return now[0].s.symbol;
      // Megatrend: a rotazione, prima il tema meno rappresentato
      const themeCount = (t: FactorTheme) => count((x) => themesOf(x.symbol)[0] === t);
      const weight = (symbol: string) => Math.min(Infinity, ...themesOf(symbol).slice(0, 1).map(themeCount));
      return [...now].sort((a, b) => a.level - b.level || weight(a.s.symbol) - weight(b.s.symbol) || b.score - a.score)[0].s.symbol;
    }
    return free[0]?.s.symbol ?? null; // senza i limiti di varietà, pur di arrivare a N titoli
  };

  const sells: FactorMove[] = [];
  const buys: FactorMove[] = [];
  const buy = (symbol: string) => {
    chosen.push(symbol);
    // titolo preso con i filtri allargati al massimo: si dice, senza vantare numeri che non ha
    const level = candidates.find((c) => c.s.symbol === symbol)?.level ?? 3;
    buys.push({ symbol, reason: level > 1 ? why("buyNearest") : BUY_REASON[key](bySymbol.get(symbol)!) });
  };

  if (input.previous?.length) {
    let left = Math.max(0, input.maxChanges ?? n);
    chosen.push(...new Set(input.previous));
    const scoreOf = (symbol: string) => rule.score(bySymbol.get(symbol)!, ranks) ?? -1;
    const exits = chosen
      .flatMap((symbol) => {
        const s = bySymbol.get(symbol); // senza dati il titolo resta: un vuoto di Yahoo non è un motivo per vendere
        const reason = s ? rule.sell(s, ranks) : null;
        return reason ? [{ symbol, reason }] : [];
      })
      .sort((a, b) => scoreOf(a.symbol) - scoreOf(b.symbol) || a.symbol.localeCompare(b.symbol));
    exits.forEach((x) => sold.add(x.symbol));
    for (const exit of exits) {
      if (left <= 0) break;
      const at = chosen.indexOf(exit.symbol);
      chosen.splice(at, 1);
      const symbol = pick(1);
      if (!symbol) {
        chosen.splice(at, 0, exit.symbol);
        continue;
      }
      buy(symbol);
      sells.push(exit);
      left--;
    }
    for (; chosen.length < n && left > 0; left--) {
      const symbol = pick(3);
      if (!symbol) break;
      buy(symbol);
    }
  } else {
    while (chosen.length < n) {
      const symbol = pick(3);
      if (!symbol) break;
      buy(symbol);
    }
  }

  const weights = key === "quant" ? normalizeWeights(chosen.map((x) => 1 / Math.max(0.05, bySymbol.get(x)?.vol ?? 0.3))) : equalWeights(chosen.length);
  return { items: chosen.map((symbol, i) => ({ symbol, weight: weights[i] })), sells, buys };
}
