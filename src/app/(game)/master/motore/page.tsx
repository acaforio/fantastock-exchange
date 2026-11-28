import { getNow, timeMachineEnabled } from "@/lib/clock";
import { getSetting } from "@/lib/settings";
import { getLastRun } from "@/lib/engine/run";
import { nyParts } from "@/lib/calendar";
import { EngineControls } from "./EngineControls";
import { TimeMachine } from "./TimeMachine";
import { requireMaster } from "@/lib/auth";
import { getLocale, getTranslations } from "@/i18n/server";
import { I18nProvider } from "@/i18n/provider";
import { LOCALE_INFO } from "@/i18n/locales";
import { renderText } from "@/lib/notice-text";

export default async function EnginePage() {
  // controllo in ogni pagina: le pagine vengono preparate in parallelo alla cornice (layout)
  await requireMaster();
  const [lastRun, now, simulated, t, locale] = await Promise.all([getLastRun(), getNow(), getSetting("simulated_now", null), getTranslations("masterEngine"), getLocale()]);
  // data e ora complete, in ora italiana
  const romeFmt = new Intl.DateTimeFormat(LOCALE_INFO[locale].intl, { dateStyle: "full", timeStyle: "short", timeZone: "Europe/Rome" });
  const enabled = timeMachineEnabled();

  return (
    <I18nProvider namespaces={["masterEngine"]}>
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="panel">
        <div className="band">
          <h2>{t("title")}</h2>
        </div>
        <div className="p-4 sm:p-5">
          <p className="mt-1 text-muted">{t("intro")}</p>
          <EngineControls />
          <div className="mt-5 rounded-xl border border-line bg-bg/50 p-4 text-sm">
            <div className="font-mono font-semibold text-[11px] uppercase tracking-[0.1em] text-muted">{t("lastRun")}</div>
            {lastRun ? (
              <div className="mt-2 space-y-1">
                <div className={lastRun.ok ? "text-gain" : "text-loss"}>
                  {lastRun.ok ? "✓" : "✕"} {(lastRun.text && renderText(locale, lastRun.text)) ?? lastRun.message}
                </div>
                <div className="text-muted">
                  {romeFmt.format(new Date(lastRun.at))}
                  {simulated && t("simulatedAt", { time: romeFmt.format(new Date(lastRun.simulatedNow)) })}
                </div>
                {lastRun.lockedSessions.length > 0 && <div>{t("started", { list: lastRun.lockedSessions.join(", ") })}</div>}
                {lastRun.closedSessions.length > 0 && <div>{t("closed", { list: lastRun.closedSessions.join(", ") })}</div>}
                <div className="text-muted">{t("prices", { n: lastRun.priceRows })}</div>
                {lastRun.priceErrors.length > 0 && <div className="text-loss">{t("problems", { list: lastRun.priceErrors.join(" · ") })}</div>}
              </div>
            ) : (
              <div className="mt-2 text-muted">{t("never")}</div>
            )}
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="band">
          <h2>{t("tmTitle")}</h2>
        </div>
        <div className="p-4 sm:p-5">
          {enabled ? (
            <>
              <p className="mt-1 text-muted">{t("tmIntro")}</p>
              <div className={`mt-4 rounded-xl border p-4 ${simulated ? "border-violet/50 bg-violet/10" : "border-line bg-bg/50"}`}>
                <div className="font-mono font-semibold text-[11px] uppercase tracking-[0.1em] text-muted">{t("gameTime")}</div>
                <div className="mt-1 font-display text-lg text-ivory">{romeFmt.format(now)}</div>
                <div className="text-sm text-muted">
                  {t.rich("newYork", {
                    date: nyParts(now).date,
                    state: simulated ? t("simulated") : t("real"),
                    st: (c) => (simulated ? <b className="text-violet">{c}</b> : <>{c}</>),
                  })}
                </div>
              </div>
              <TimeMachine simulated={!!simulated} />
            </>
          ) : (
            <p className="mt-2 text-muted">{t("tmOff")}</p>
          )}
        </div>
      </section>
    </div>
    </I18nProvider>
  );
}
