// Quale lingua vede chi (puro, provato in tests/i18n.test.ts)
import { DEFAULT_LOCALE, isLocale, type Locale } from "./locales";

export type LocaleInputs = {
  /** lingue accese per tutti dal Master (Master → Impostazioni) */
  enabled: boolean;
  /** lingua predefinita scelta dal Master (vuota = italiano) */
  siteDefault: string | null;
  /** chi guarda: assente = non è entrato */
  user: { role: string; locale: string | null } | null;
  /** cookie dell'icona 🌐 di chi non è entrato */
  cookie: string | null | undefined;
  /** intestazione Accept-Language del browser (dalla 3.1 non decide più: chi non è entrato vede l'inglese) */
  acceptLanguage?: string | null | undefined;
};

/** Lingua delle pagine pubbliche per chi non è entrato e non ha scelto con l'icona 🌐 (scelta dell'utente del 29/11/2026) */
export const VISITOR_LOCALE: Locale = "en";

/**
 * 1. lingue spente → tutti in italiano, tranne il Master (che le prova prima di accenderle);
 * 2. giocatore entrato → la sua scelta (Profilo o icona 🌐), altrimenti quella del sito;
 * 3. non entrato → icona 🌐, altrimenti l'inglese (`VISITOR_LOCALE`), qualunque sia la lingua del browser.
 */
export function resolveLocale(i: LocaleInputs): Locale {
  const siteDefault = isLocale(i.siteDefault) ? i.siteDefault : DEFAULT_LOCALE;
  if (!i.enabled && i.user?.role !== "master") return DEFAULT_LOCALE;
  if (i.user) return isLocale(i.user.locale) ? i.user.locale : siteDefault;
  if (isLocale(i.cookie)) return i.cookie;
  return VISITOR_LOCALE;
}
