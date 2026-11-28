import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { makeFormat } from "@/lib/format";
import { DEFAULT_LOCALE, LOCALE_COOKIE, type Locale } from "./locales";
import { translator, type Messages } from "./messages";
import { resolveLocale } from "./resolve";

export const TIME_ZONE = "Europe/Rome";

type I18nSettings = { siteDefault: string | null; enabled: boolean };
const SETTINGS_TTL_MS = 60_000;
let memo: { at: number; value: Promise<I18nSettings> } | null = null;

async function readI18nSettings(): Promise<I18nSettings> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.appSettings)
    .where(inArray(schema.appSettings.key, ["default_locale", "languages_enabled"]));
  const get = (k: string) => rows.find((r) => r.key === k)?.value;
  const siteDefault = get("default_locale");
  return { siteDefault: typeof siteDefault === "string" ? siteDefault : null, enabled: get("languages_enabled") === true };
}

/**
 * Scelte del Master sulle lingue (lingua predefinita e interruttore): una lettura al minuto per server, tenuta in memoria.
 * Volutamente NON nella cache di Next (`unstable_cache`), che sopravvive ai riavvii e ai ripristini del database
 * (il 22/11 il database di prova appena azzerato risultava ancora con le lingue accese).
 * Sul server dove il Master le cambia valgono subito (`forgetI18nSettings`), sugli altri entro un minuto.
 */
export function getI18nSettings(): Promise<I18nSettings> {
  const now = Date.now();
  if (!memo || now - memo.at > SETTINGS_TTL_MS) {
    const value = readI18nSettings();
    memo = { at: now, value };
    value.catch(() => {
      if (memo?.value === value) memo = null; // un errore di lettura non resta in memoria
    });
  }
  return memo.value;
}

export function forgetI18nSettings() {
  memo = null;
}

/** Lingua di chi guarda questa pagina (calcolata una volta per richiesta) */
export const getLocale = cache(async (): Promise<Locale> => {
  const [user, store, hdrs, settings] = await Promise.all([getCurrentUser(), cookies(), headers(), getI18nSettings()]);
  return resolveLocale({
    enabled: settings.enabled,
    siteDefault: settings.siteDefault,
    user: user ? { role: user.role, locale: user.locale } : null,
    cookie: store.get(LOCALE_COOKIE)?.value,
    acceptLanguage: hdrs.get("accept-language"),
  });
});

type Namespace = keyof Messages;

/** Frasi di un'area del dizionario nella lingua di chi guarda: `const t = await getTranslations("dashboard")` */
export async function getTranslations<NS extends Namespace>(namespace: NS) {
  const locale = await getLocale();
  return translatorFor(locale, namespace);
}

/** Frasi in una lingua precisa (es. il messaggio della campanella nella lingua di chi lo legge) */
export function translatorFor<NS extends Namespace>(locale: Locale, namespace: NS) {
  return translator(locale, namespace);
}

/** Date, ore, importi e numeri nella lingua di chi guarda: `const f = await getFormat()` poi `f.fmtMoney(…)` */
export async function getFormat() {
  return makeFormat(await getLocale());
}

export { DEFAULT_LOCALE };
