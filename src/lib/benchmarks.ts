// Benchmark: portafogli di confronto (funzioni pure, usate sia nel browser sia sul server).
// Non sono in gara: niente premi, carte o Toro del giorno; comprati all'inizio della stagione e tenuti fermi fino alla fine.

import type { Tr } from "@/i18n/tr";
import { equalWeights, toCents, type DraftItem } from "./portfolio-rules";

export const BENCHMARK_MAX_STOCKS = 10;
export const MAX_13F_BENCHMARKS = 5;

export type BenchmarkKind = "manual" | "index" | "13f";

/** Investitori proposti per i benchmark 13F (CIK della SEC) */
export const PRESET_13F = [
  { cik: "1067983", label: "Warren Buffett", filer: "Berkshire Hathaway", avatar: "p-guru-m-medium:gold" },
  { cik: "949509", label: "Howard Marks", filer: "Oaktree Capital Management", avatar: "f-monocle:navy" },
  { cik: "1336528", label: "Bill Ackman", filer: "Pershing Square Capital Management", avatar: "p-hedge-medium:burgundy" },
] as const;

/**
 * Pesi in % (2 decimali) proporzionali ai valori, con minimo 1% a titolo e somma esattamente 100.
 * Chi resterebbe sotto l'1% viene portato all'1% e il resto si ridistribuisce tra gli altri in proporzione.
 */
export function normalizeWeights(values: number[]): number[] {
  const n = values.length;
  if (!n) return [];
  if (n > 100) throw new Error("troppi titoli");
  const clean = values.map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
  if (clean.every((v) => v === 0)) return equalWeights(n);
  const fixed = new Array<boolean>(n).fill(false);
  let cents: number[] = [];
  for (let round = 0; round <= n; round++) {
    const fixedCount = fixed.filter(Boolean).length;
    const budget = 10000 - 100 * fixedCount;
    const freeTotal = clean.reduce((s, v, i) => (fixed[i] ? s : s + v), 0);
    const freeCount = n - fixedCount;
    cents = clean.map((v, i) => (fixed[i] ? 100 : freeTotal > 0 ? (v / freeTotal) * budget : budget / freeCount));
    const low = cents.map((c, i) => !fixed[i] && c < 100);
    if (!low.some(Boolean)) break;
    low.forEach((l, i) => l && (fixed[i] = true));
  }
  // arrotondamento al centesimo con il metodo dei resti maggiori (somma esatta 10000)
  const floors = cents.map((c) => Math.floor(c + 1e-9));
  let rest = 10000 - floors.reduce((s, c) => s + c, 0);
  const order = cents.map((c, i) => ({ i, frac: c - floors[i] })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; rest > 0; k = (k + 1) % n, rest--) floors[order[k].i]++;
  return floors.map((c) => c / 100);
}

/**
 * Composizione con cui un benchmark entra in una stagione: le prime N azioni per peso (N = azioni della stagione,
 * mai più di 10; se ne ha meno, tutte quelle che ha), con i pesi ricalcolati a 100%.
 */
export function benchmarkLineup(items: (DraftItem & { position?: number })[], numStocks: number): DraftItem[] {
  const take = Math.max(0, Math.min(numStocks, BENCHMARK_MAX_STOCKS, items.length));
  const chosen = items
    .map((it, idx) => ({ ...it, order: it.position ?? idx }))
    .sort((a, b) => b.weight - a.weight || a.order - b.order)
    .slice(0, take);
  const weights = normalizeWeights(chosen.map((c) => c.weight));
  return chosen.map((c, i) => ({ symbol: c.symbol, weight: weights[i] }));
}

/** Regole di un benchmark della libreria: nome, da 1 a 10 titoli, pesi ≥1% con 2 decimali, somma 100% */
export function validateBenchmark(name: string, items: DraftItem[], kind: BenchmarkKind, o: { t?: Tr; num?: (v: number) => string } = {}): string[] {
  const msg = (key: string, values?: Record<string, string | number>) => (o.t ? o.t(key, values) : key);
  const errors: string[] = [];
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 40) errors.push(msg("nameLength"));
  if (kind === "index") {
    if (items.length !== 1) errors.push(msg("oneCode"));
  } else if (items.length < 1 || items.length > BENCHMARK_MAX_STOCKS) {
    errors.push(msg("stockCount", { max: BENCHMARK_MAX_STOCKS, n: items.length }));
  }
  const symbols = items.map((i) => i.symbol);
  if (new Set(symbols).size !== symbols.length) errors.push(msg("duplicate"));
  if (items.some((i) => !Number.isFinite(i.weight) || toCents(i.weight) < 100)) errors.push(msg("minWeight"));
  if (items.some((i) => Math.abs(toCents(i.weight) - i.weight * 100) > 1e-6)) errors.push(msg("decimals"));
  const total = items.reduce((sum, i) => sum + toCents(i.weight), 0);
  if (items.length && total !== 10000) errors.push(msg("sum", { pct: (o.num ?? ((v: number) => v.toLocaleString("it-IT")))(total / 100) }));
  return errors;
}

/**
 * Lista incollata o caricata dal Master: una riga per titolo, `SIMBOLO;PESO` (separatori `;`, tab o `,`; il peso può avere
 * la virgola decimale se il separatore non è la virgola, e il simbolo %). Senza pesi: pesi uguali. Righe doppie sommate;
 * oltre 10 titoli si tengono i 10 più pesanti; i pesi sono sempre riportati a 100%.
 */
export function parseHoldingsText(text: string, t?: Tr): { items: DraftItem[]; notes: string[]; errors: string[] } {
  const msg = (key: string, values?: Record<string, string | number>) => (t ? t(key, values) : key);
  const notes: string[] = [];
  const errors: string[] = [];
  const rows: { symbol: string; weight: number | null }[] = [];
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line || line.startsWith("#")) return;
    const sep = line.includes(";") ? ";" : line.includes("\t") ? "\t" : line.includes(",") ? "," : null;
    const parts = (sep ? line.split(sep) : line.split(/\s+/)).map((p) => p.trim().replace(/^"|"$/g, ""));
    const symbol = parts[0].toUpperCase();
    let weightText = (parts[1] ?? "").replace(/%/g, "").replace(/\s/g, "");
    if (sep !== ",") weightText = weightText.replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
    const weight = weightText === "" ? null : Number(weightText);
    if (!/^[A-Z0-9.\-^=]{1,24}$/.test(symbol)) {
      if (idx === 0 || rows.length === 0) return; // intestazione (es. "Simbolo;Peso")
      errors.push(msg("rowSymbol", { n: idx + 1, value: parts[0] }));
      return;
    }
    if (weight != null && !(Number.isFinite(weight) && weight > 0)) {
      if (rows.length === 0 && idx === 0) return;
      errors.push(msg("rowWeight", { n: idx + 1, value: parts[1] }));
      return;
    }
    const same = rows.find((r) => r.symbol === symbol);
    if (same) {
      same.weight = (same.weight ?? 0) + (weight ?? 0);
      notes.push(msg("repeated", { symbol }));
    } else rows.push({ symbol, weight });
  });
  if (!rows.length) {
    if (!errors.length) errors.push(msg("noStocks"));
    return { items: [], notes, errors };
  }
  const withWeights = rows.some((r) => r.weight != null);
  if (withWeights && rows.some((r) => r.weight == null)) {
    errors.push(msg("allOrNone"));
    return { items: [], notes, errors };
  }
  let list = rows.map((r, i) => ({ symbol: r.symbol, weight: r.weight ?? 1, i }));
  if (list.length > BENCHMARK_MAX_STOCKS) {
    notes.push(msg("kept", { n: list.length, max: BENCHMARK_MAX_STOCKS }));
    list = [...list].sort((a, b) => b.weight - a.weight || a.i - b.i).slice(0, BENCHMARK_MAX_STOCKS);
  }
  const total = list.reduce((s, r) => s + r.weight, 0);
  const weights = withWeights ? normalizeWeights(list.map((r) => r.weight)) : equalWeights(list.length);
  if (withWeights && Math.abs(total - 100) > 0.005) notes.push(msg("rescaled"));
  if (!withWeights) notes.push(msg("equalWeights"));
  return { items: list.map((r, k) => ({ symbol: r.symbol, weight: weights[k] })), notes, errors };
}

/** Valori di una giornata per il confronto (rendimento dall'inizio della stagione e della sessione) */
export type BenchmarkPoint = { date: string; value: number; cumReturn: number; provisional?: boolean };
