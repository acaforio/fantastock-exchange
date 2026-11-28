// Regole del portafoglio (funzioni pure, usate sia nel browser sia sul server).
// I messaggi arrivano dal dizionario (area «portfolioRules») tramite il traduttore `t` passato da chi chiama.
import type { Tr } from "@/i18n/tr";

export type DraftItem = { symbol: string; weight: number }; // peso in % (max 2 decimali)

/** Peso in centesimi di punto percentuale: evita errori di arrotondamento (100% = 10000) */
export const toCents = (w: number) => Math.round(w * 100);

/** Pesi uguali che sommano esattamente a 100% (es. 3 titoli → 33,34 / 33,33 / 33,33) */
export function equalWeights(n: number): number[] {
  if (n <= 0) return [];
  const base = Math.floor(10000 / n);
  const extra = 10000 - base * n;
  return Array.from({ length: n }, (_, i) => (base + (i < extra ? 1 : 0)) / 100);
}

/** Azioni nuove rispetto al portafoglio di inizio della sessione in corso (i pesi non contano) */
export function countChanges(draft: string[], previous: string[] | null): number {
  if (!previous || previous.length === 0) return 0;
  const prev = new Set(previous);
  return draft.filter((s) => !prev.has(s)).length;
}

/** Azione bloccata dal Colpo di K.: deve restare nel portafoglio con almeno questo peso */
export type LockedStock = { symbol: string; minWeight: number };

export type PortfolioRules = {
  numStocks: number;
  maxChanges: number;
  previousSymbols: string[] | null;
  locked?: LockedStock[];
  maxCashPct?: number; // liquidità remunerata: le azioni pesano in tutto tra 100 − maxCashPct e 100%
};

/** Errori del Colpo di K.: azioni bloccate tolte o con il peso abbassato */
export function lockedErrors(items: DraftItem[], locked: LockedStock[] = [], t: Tr): string[] {
  const errors: string[] = [];
  for (const l of locked) {
    const item = items.find((i) => i.symbol === l.symbol);
    if (!item) errors.push(t("lockedRemove", { symbol: l.symbol, min: l.minWeight }));
    else if (toCents(item.weight) < toCents(l.minWeight)) errors.push(t("lockedWeight", { symbol: l.symbol, min: l.minWeight }));
  }
  return errors;
}

/** Errori di un portafoglio (vuoto = valido). `t` = traduttore dell'area «portfolioRules» */
export function validatePortfolio(name: string, items: DraftItem[], rules: PortfolioRules, t: Tr): string[] {
  const errors: string[] = [];
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 40) errors.push(t("name"));
  if (items.length !== rules.numStocks) errors.push(t("count", { n: rules.numStocks, now: items.length }));
  const symbols = items.map((i) => i.symbol);
  if (new Set(symbols).size !== symbols.length) errors.push(t("duplicate"));
  if (items.some((i) => !Number.isFinite(i.weight) || toCents(i.weight) < 100)) errors.push(t("minWeight"));
  if (items.some((i) => Math.abs(toCents(i.weight) - i.weight * 100) > 1e-6)) errors.push(t("decimals"));
  const total = items.reduce((sum, i) => sum + toCents(i.weight), 0);
  const maxCash = toCents(rules.maxCashPct ?? 0);
  const now = total / 100;
  if (maxCash <= 0) {
    if (total !== 10000) errors.push(t("sum", { now }));
  } else if (total > 10000 || total < 10000 - maxCash) {
    errors.push(t("sumCash", { min: (10000 - maxCash) / 100, now, max: maxCash / 100 }));
  }
  const changes = countChanges(symbols, rules.previousSymbols);
  if (rules.previousSymbols?.length && changes > rules.maxChanges) errors.push(t("changes", { max: rules.maxChanges, now: changes }));
  errors.push(...lockedErrors(items, rules.locked, t));
  return errors;
}

// ---------- Liquidità remunerata ----------

/** Liquidità del portafoglio in %: 100 − somma dei pesi delle azioni, al centesimo (mai negativa) */
export function cashPctOf(items: { weight: number }[]): number {
  return Math.max(0, 10000 - items.reduce((s, i) => s + toCents(i.weight), 0)) / 100;
}

/** Interesse della liquidità a fine sessione: tasso annuo semplice sui giorni di gara (base 252) */
export function cashInterest(amount: number, ratePct: number, sessionDays: number): number {
  return amount > 0 && ratePct > 0 && sessionDays > 0 ? (amount * ratePct * sessionDays) / 100 / 252 : 0;
}

/** Regola per i giocatori (Informativa, Guida, editor). `t` = traduttore dell'area «portfolioRules» */
export function cashRule(p: { cashMaxPct: number; cashRatePct: number }, t: Tr): string {
  return t("cashRule", { max: p.cashMaxPct, min: 100 - p.cashMaxPct, rate: p.cashRatePct });
}

/**
 * Riporta la somma dei pesi a `targetCents` cambiando in proporzione solo i titoli non fissi (minimo 1% ciascuno),
 * con arrotondamento al centesimo a resti maggiori. Serve all'editor quando si sceglie la quota di liquidità.
 */
export function rescaleWeights<T extends { weight: number }>(rows: T[], targetCents: number, isFixed: (row: T) => boolean = () => false): T[] {
  const fixed = rows.filter(isFixed).reduce((s, r) => s + toCents(r.weight), 0);
  const free = rows.filter((r) => !isFixed(r));
  const budget = targetCents - fixed;
  if (!free.length || budget < 100 * free.length) return rows;
  const now = free.reduce((s, r) => s + Math.max(0, toCents(r.weight)), 0);
  const raw = free.map((r) => (now > 0 ? (Math.max(0, toCents(r.weight)) * budget) / now : budget / free.length));
  // ognuno almeno 1%: chi scenderebbe sotto resta all'1% e il resto si ripartisce tra gli altri
  const floors = raw.map((v) => Math.max(100, Math.floor(v)));
  let rest = budget - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((v, i) => ({ i, frac: v - Math.floor(v) })).sort((a, b) => b.frac - a.frac);
  for (let k = 0; rest !== 0 && k < order.length * 100; k++) {
    const i = order[k % order.length].i;
    if (rest > 0) {
      floors[i]++;
      rest--;
    } else if (floors[i] > 100) {
      floors[i]--;
      rest++;
    }
  }
  let j = 0;
  return rows.map((r) => (isFixed(r) ? r : { ...r, weight: floors[j++] / 100 }));
}
