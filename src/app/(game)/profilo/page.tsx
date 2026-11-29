import Link from "@/components/Link";
import { requireUser } from "@/lib/auth";
import { avatarMotto, avatarTitle } from "@/lib/avatars";
import { asTr } from "@/i18n/tr";
import { I18nProvider } from "@/i18n/provider";
import { Avatar } from "@/components/Avatar";
import { AvatarForm } from "./AvatarForm";
import { UploadAvatar } from "./UploadAvatar";
import { LanguagePicker } from "./LanguagePicker";
import { SecretQuestionForm } from "./SecretQuestionForm";
import { languageOptions, languagesVisible } from "@/components/LanguageSwitch";
import { getFormat, getI18nSettings, getTranslations } from "@/i18n/server";
import { DEFAULT_LOCALE, LOCALE_INFO, isLocale } from "@/i18n/locales";

export default async function ProfilePage() {
  const user = await requireUser();
  const [showLanguages, i18n, tl, t, tn, ta, f] = await Promise.all([
    languagesVisible(),
    getI18nSettings(),
    getTranslations("language"),
    getTranslations("profile"),
    getTranslations("avatarNames"),
    getTranslations("avatars"),
    getFormat(),
  ]);
  const title = avatarTitle(user.avatar, asTr(tn));
  const motto = avatarMotto(user.avatar, asTr(ta));
  const b = (c: React.ReactNode) => <b className="text-ink">{c}</b>;
  const siteLocale = isLocale(i18n.siteDefault) ? i18n.siteDefault : DEFAULT_LOCALE;
  return (
    <div className="space-y-6">
      <section className="panel flex flex-col items-center gap-6 p-6 sm:flex-row">
        <Avatar value={user.avatar} size={104} />
        <div className="text-center sm:text-left">
          <p className="kicker">{t("kicker")}</p>
          <h1 className="headline mt-1 text-3xl">{user.nickname}</h1>
          <p className="font-display font-light text-gold">
            {title}
            {motto && <span className="text-muted"> — {motto}</span>}
          </p>
          <p className="mt-1 font-display text-xs uppercase tracking-widest text-muted">
            {t("since", { role: user.role === "master" ? t("roleMaster") : t("rolePlayer"), date: f.fmtDateRome(user.createdAt) })}
          </p>
        </div>
        <Link href="/cambia-password" className="btn-ghost sm:ml-auto">
          {t("changePassword")}
        </Link>
      </section>

      {user.role !== "master" && (
        <section className="panel p-6" aria-label={t("status")}>
          <p className="kicker">{t("status")}</p>
          {user.privileged ? (
            <>
              <h2 className="headline mt-1 text-2xl text-gold-bright">⭐ Privilege</h2>
              <p className="mt-1 text-muted">{t.rich("privilegeText", { b })}</p>
              <Link href="/organizza" className="btn-primary mt-4 inline-block">
                {t("organize")}
              </Link>
            </>
          ) : (
            <>
              <h2 className="headline mt-1 text-2xl">Ordinary</h2>
              <p className="mt-1 text-muted">{t.rich("ordinaryText", { b })}</p>
            </>
          )}
        </section>
      )}

      <section className="panel" aria-label={t("secretTitle")}>
        <div className="band">
          <h2>{t("secretTitle")}</h2>
        </div>
        <div className="space-y-3 p-4 sm:p-5">
          <p className="text-muted">{t("secretIntro")}</p>
          {user.secretQuestion ? (
            <p className="break-words text-ivory">{t("secretCurrent", { question: user.secretQuestion })}</p>
          ) : (
            <p className="border border-line bg-tint-warn px-3 py-2 text-amber">{t("secretMissing")}</p>
          )}
          <I18nProvider namespaces={["profileForm"]}>
            <SecretQuestionForm hasQuestion={!!user.secretQuestion} />
          </I18nProvider>
        </div>
      </section>

      {showLanguages && (
        <section className="panel" aria-label={tl("label")}>
          <div className="band">
            <h2>{tl("label")}</h2>
          </div>
          <div className="space-y-3 p-6">
            <p className="text-muted">{tl("profileIntro")}</p>
            <LanguagePicker
              chosen={isLocale(user.locale) ? user.locale : null}
              siteName={LOCALE_INFO[siteLocale].name}
              options={languageOptions()}
            />
            {!i18n.enabled && <p className="text-sm text-amber">{tl("masterOnly")}</p>}
          </div>
        </section>
      )}

      <section className="panel">
        <div className="band">
          <h2>{t("changeAvatar")}</h2>
        </div>
        <div className="p-4 sm:p-5">
          <p className="mb-4 text-muted">{t("changeAvatarIntro")}</p>
          <I18nProvider namespaces={["avatars", "profileForm"]}>
            <AvatarForm current={user.avatar} />
          </I18nProvider>
        </div>
      </section>

      <section className="panel">
        <div className="band">
          <h2>{t("uploadTitle")}</h2>
        </div>
        <div className="p-4 sm:p-5">
          <p className="mb-4 text-muted">{t("uploadIntro")}</p>
          <I18nProvider namespaces={["profileForm"]}>
            <UploadAvatar />
          </I18nProvider>
        </div>
      </section>
    </div>
  );
}
