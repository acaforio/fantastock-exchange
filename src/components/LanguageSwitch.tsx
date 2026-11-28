import "server-only";
import { getCurrentUser } from "@/lib/auth";
import { LOCALES, LOCALE_INFO } from "@/i18n/locales";
import { getI18nSettings, getLocale } from "@/i18n/server";
import { LanguageMenu, type LanguageOption } from "./LanguageMenu";

/** Le scelte della lingua si vedono se il Master ha acceso le lingue; il Master le vede sempre, per provarle */
export async function languagesVisible(): Promise<boolean> {
  const [user, settings] = await Promise.all([getCurrentUser(), getI18nSettings()]);
  return settings.enabled || user?.role === "master";
}

export function languageOptions(): LanguageOption[] {
  return LOCALES.map((code) => ({ code, name: LOCALE_INFO[code].name, flag: LOCALE_INFO[code].flag }));
}

/** Icona 🌐 per la barra in alto e le testate delle pagine pubbliche (niente, se le lingue sono spente) */
export async function LanguageSwitch({ wrapperClassName }: { wrapperClassName?: string }) {
  const [visible, current] = await Promise.all([languagesVisible(), getLocale()]);
  if (!visible) return null;
  const menu = <LanguageMenu current={current} options={languageOptions()} />;
  // la cornice c'è solo quando l'icona si vede: con le lingue spente la pagina resta identica
  return wrapperClassName ? <div className={wrapperClassName}>{menu}</div> : menu;
}
