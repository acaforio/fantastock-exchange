// Quale lingua vede chi (puro, provato in tests/i18n.test.ts)
import { DEFAULT_LOCALE, isLocale, matchAcceptLanguage, type Locale } from "./locales";

export type LocaleInputs = {
  /** lingue accese per tutti dal Master (Master → Impostazioni) */
  enabled: boolean;
  /** lingua predefinita scelta dal Master (vuota = italiano) */
  siteDefault: string | null;
  /** chi guarda: assente = non è entrato */
  user: { role: string; locale: string | null } | null;
  /** cookie dell'icona 🌐 di chi non è entrato */
  cookie: string | null | undefined;
  /** intestazione Accept-Language del browser */
  acceptLanguage: string | null | undefined;
};

/**
 * 1. lingue spente → tutti in italiano, tranne il Master (che le prova prima di accenderle);
 * 2. giocatore entrato → la sua scelta (Profilo o icona 🌐), altrimenti quella del sito;
 * 3. non entrato → icona 🌐, poi la lingua del browser se c'è, poi quella del sito.
 */
export function resolveLocale(i: LocaleInputs): Locale {
  const siteDefault = isLocale(i.siteDefault) ? i.siteDefault : DEFAULT_LOCALE;
  if (!i.enabled && i.user?.role !== "master") return DEFAULT_LOCALE;
  if (i.user) return isLocale(i.user.locale) ? i.user.locale : siteDefault;
  if (isLocale(i.cookie)) return i.cookie;
  return matchAcceptLanguage(i.acceptLanguage) ?? siteDefault;
}
