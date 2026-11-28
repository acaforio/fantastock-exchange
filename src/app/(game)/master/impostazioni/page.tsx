import { requireMaster } from "@/lib/auth";
import { ActionForm } from "@/components/ActionForm";
import { saveLanguageSettings } from "@/i18n/actions";
import { getI18nSettings, getTranslations } from "@/i18n/server";
import { DEFAULT_LOCALE, LOCALES, LOCALE_INFO, isLocale } from "@/i18n/locales";

export default async function MasterSettingsPage() {
  // controllo in ogni pagina: le pagine vengono preparate in parallelo alla cornice (layout)
  await requireMaster();
  const [settings, t] = await Promise.all([getI18nSettings(), getTranslations("masterSettings")]);
  const siteLocale = isLocale(settings.siteDefault) ? settings.siteDefault : DEFAULT_LOCALE;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="panel" aria-label={t("title")}>
        <div className="band">
          <h2>{t("title")}</h2>
          <span className={`band-extra ${settings.enabled ? "text-gain" : "text-muted"}`}>{settings.enabled ? t("stateOn") : t("stateOff")}</span>
        </div>
        <div className="p-4 sm:p-5">
          <ActionForm action={saveLanguageSettings} label={t("save")}>
            <div className="space-y-5">
              <div>
                <label className="label" htmlFor="defaultLocale">
                  {t("defaultLabel")}
                </label>
                <select id="defaultLocale" name="defaultLocale" className="input" defaultValue={siteLocale}>
                  {LOCALES.map((code) => (
                    <option key={code} value={code}>
                      {LOCALE_INFO[code].name}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-sm text-muted">{t("defaultHelp")}</p>
              </div>
              <div>
                <label className="flex items-center gap-2 text-ivory">
                  <input type="checkbox" name="enabled" defaultChecked={settings.enabled} />
                  {t("enabledLabel")}
                </label>
                <p className="mt-1 text-sm text-muted">{t("enabledHelp")}</p>
              </div>
            </div>
          </ActionForm>
        </div>
      </section>
    </div>
  );
}
