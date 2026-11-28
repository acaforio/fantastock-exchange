// Settori Yahoo Finance (11 standard) tradotti nella lingua di chi guarda. Senza settore → "Non definito".
// Pura e leggera (anche nel browser): i nomi stanno qui, non nei dizionari. In inglese restano quelli di Yahoo.
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";

const SECTORS_IT: Record<string, string> = {
  Technology: "Tecnologia",
  Healthcare: "Sanità",
  "Financial Services": "Servizi finanziari",
  "Consumer Cyclical": "Beni voluttuari",
  "Consumer Defensive": "Beni di prima necessità",
  Industrials: "Industria",
  Energy: "Energia",
  "Basic Materials": "Materie prime",
  "Communication Services": "Comunicazioni",
  Utilities: "Servizi di pubblica utilità",
  "Real Estate": "Immobiliare",
};

export const UNDEFINED_SECTOR = "Non definito";

const SECTOR_NAMES: Partial<Record<Locale, Record<string, string>>> = { it: SECTORS_IT, en: {} };
const UNDEFINED_BY_LOCALE: Partial<Record<Locale, string>> = { it: UNDEFINED_SECTOR, en: "Undefined" };

export function sectorLabel(sector: string | null | undefined, locale: Locale = DEFAULT_LOCALE): string {
  if (!sector || !sector.trim()) return UNDEFINED_BY_LOCALE[locale] ?? UNDEFINED_SECTOR;
  return SECTOR_NAMES[locale]?.[sector] ?? sector;
}

export type Slice = { label: string; value: number };

/** Raggruppa per la ciambella: al massimo 6 spicchi (se di più, i primi 5 + "Altre"), dal più grande */
export function groupSlices(items: Slice[], max = 6, otherLabel = "Altre"): Slice[] {
  const merged = new Map<string, number>();
  for (const i of items) merged.set(i.label, (merged.get(i.label) ?? 0) + i.value);
  const sorted = [...merged.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  if (sorted.length <= max) return sorted;
  const head = sorted.slice(0, max - 1);
  const rest = sorted.slice(max - 1).reduce((a, b) => a + b.value, 0);
  return [...head, { label: otherLabel, value: rest }];
}
