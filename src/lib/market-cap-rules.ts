// Capitalizzazione minima delle azioni (funzioni pure, usate sia nel browser sia sul server)
import type { Tr } from "@/i18n/tr";
import { DEFAULT_LOCALE, LOCALE_INFO, type Locale } from "@/i18n/locales";

export type CapCheck = { ok: true; usd: number | null } | { ok: false; usd: number | null; symbol: string; minUsd: number };

// valute "spicciole" di Yahoo: il prezzo è in centesimi, la capitalizzazione nella valuta intera
const MINOR: Record<string, string> = { GBp: "GBP", GBX: "GBP", ZAc: "ZAR", ILA: "ILS" };

export const majorCurrency = (currency: string) => MINOR[currency] ?? currency.toUpperCase();

/** Importo in dollari leggibile: «1,5 mld $ · 300 mln $» (in inglese «$1.5bn · $300m») */
export function fmtUsdCap(v: number, locale: Locale = DEFAULT_LOCALE): string {
  const { intl, moneySpace, words } = LOCALE_INFO[locale];
  const [n, word] =
    v >= 1e9
      ? [(v / 1e9).toLocaleString(intl, { maximumFractionDigits: 2, useGrouping: "always" }), words.billion]
      : [(v / 1e6).toLocaleString(intl, { maximumFractionDigits: 1 }), words.million];
  return moneySpace ? `${n} ${word} $` : `$${n}${word}`;
}

/** Messaggio al giocatore quando un'azione è sotto il minimo della stagione */
export function capMessage(check: Extract<CapCheck, { ok: false }>, t: Tr, locale: Locale = DEFAULT_LOCALE): string {
  const min = fmtUsdCap(check.minUsd, locale);
  return check.usd == null ? t("noCap", { symbol: check.symbol, min }) : t("tooSmall", { symbol: check.symbol, cap: fmtUsdCap(check.usd, locale), min });
}
