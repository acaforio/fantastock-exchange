import { requireMaster } from "@/lib/auth";
import { getMarketSchedule, getSetting } from "@/lib/settings";
import { getPriceCorrections, getPriceHealth, minutesSince } from "@/lib/prices-admin";
import { getFormat, getLocale, getTranslations } from "@/i18n/server";
import { I18nProvider } from "@/i18n/provider";
import { LOCALE_INFO } from "@/i18n/locales";
import { renderText } from "@/lib/notice-text";
import { LIVE_FROM } from "@/lib/schedule";
import { ProvisionalBadge } from "@/components/ProvisionalBadge";
import { CorrectionForm, PriceButtons, ScheduleForm, YahooCheck } from "./PriceTools";
import { removeManualPrice } from "./actions";
import { getGameContext } from "@/lib/game-context";
import { getSpikes } from "@/lib/cards";
import { spikeRule } from "@/lib/card-texts";
import { SpikesTable } from "@/components/SpikesTable";


export default async function PricesPage() {
  // controllo in ogni pagina: le pagine vengono preparate in parallelo alla cornice (layout)
  await requireMaster();
  const [schedule, ping, last, photo, health, corrections, t, f, locale] = await Promise.all([
    getMarketSchedule(),
    getSetting("scheduler_ping", null),
    getSetting("scheduler_last", null),
    getSetting("scheduler_photo", null),
    getPriceHealth(),
    getPriceCorrections(),
    getTranslations("masterPrices"),
    getFormat(),
    getLocale(),
  ]);
  const { fmtDate, fmtDateTimeRome } = f;
  const intl = LOCALE_INFO[locale].intl;
  const fmtPrice = (v: number) => v.toLocaleString(intl, { maximumFractionDigits: 4, useGrouping: "always" });
  const dayFmt = new Intl.DateTimeFormat(intl, { weekday: "short", day: "numeric", month: "numeric", timeZone: "UTC" });
  const fmtDay = (d: string) => dayFmt.format(new Date(`${d}T00:00:00Z`));
  // scatti (Colpo di K. e Robin Hood) delle sessioni della stagione, se la stagione ha queste carte
  const { season, sessions } = await getGameContext();
  const spikeOn = !!season && (season.enabledCards.includes("colpo") || season.enabledCards.includes("robinhood"));
  const spikes = spikeOn ? await getSpikes(sessions.map((s) => s.id)) : [];
  const keyReady = (process.env.CRON_SECRET ?? "").length >= 16;
  const pingAge = ping ? minutesSince(ping) : null;
  const manual = health ? health.stocks.flatMap((s) => s.cells.flatMap((c, i) => (c?.source === "manual" ? [{ symbol: s.symbol, date: health.days[i], close: c.close }] : []))) : [];

  return (
    <I18nProvider namespaces={["masterPrices"]}>
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <section className="panel">
          <div className="band">
            <h2>{t("scheduleTitle")}</h2>
          </div>
          <div className="p-4 sm:p-5">
            <p className="mt-1 text-muted">{t("scheduleIntro", { from: LIVE_FROM })}</p>
            <ScheduleForm schedule={schedule} />
          </div>
        </section>

        <section className="panel">
          <div className="band">
            <h2>{t("alarmTitle")}</h2>
          </div>
          <div className="p-4 sm:p-5">
            <p className="mt-1 text-muted">{t("alarmIntro")}</p>
            <ul className="mt-4 space-y-2 text-sm">
              <li className={keyReady ? "text-gain" : "text-loss"}>{keyReady ? t("keyOk") : t("keyMissing")}</li>
              <li className={pingAge != null && pingAge < 40 ? "text-gain" : "text-amber"}>
                {ping ? t("lastPing", { mark: pingAge! < 40 ? "✓" : "⚠", at: fmtDateTimeRome(ping) }) : t("noPing")}
              </li>
              {photo && (
                <li className="rounded-lg border border-line bg-bg/50 p-3 text-muted">
                  <div className="font-mono font-semibold text-[11px] uppercase tracking-[0.1em]">{t("lastPhoto", { at: fmtDateTimeRome(photo.at) })}</div>
                  <div className="mt-1">{(photo.text && renderText(locale, photo.text)) ?? photo.result}</div>
                </li>
              )}
              {last && (
                <li className="rounded-lg border border-line bg-bg/50 p-3 text-muted">
                  <div className="font-mono font-semibold text-[11px] uppercase tracking-[0.1em]">{t("lastEngine", { at: fmtDateTimeRome(last.at) })}</div>
                  <div className="mt-1 text-ink/90">{last.tasks.join(" · ")}</div>
                  {last.results.map((r, i) => {
                    // il resoconto del motore nella lingua del Master (le esecuzioni salvate prima delle lingue hanno solo il testo italiano)
                    const text = last.texts?.[i];
                    const msg = text ? renderText(locale, text) : null;
                    return <div key={`r-${i}`}>{msg != null ? renderText(locale, { key: "photoLog.engine", params: { msg } }) : r}</div>;
                  })}
                </li>
              )}
            </ul>
            <PriceButtons />
            {health?.live && (
              <div className="mt-4">
                <ProvisionalBadge info={health.live} />
              </div>
            )}
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="band">
          <h2>{t("healthTitle")}</h2>
        </div>
        <div className="p-4 sm:p-5">
          {!health ? (
            <p className="mt-2 text-muted">{t("noSession")}</p>
          ) : !health.days.length ? (
            <p className="mt-2 text-muted">{t("noDays", { n: health.session.number, date: fmtDate(health.session.entryDate) })}</p>
          ) : (
            <>
              <p className="mt-1 text-sm text-muted">
                {t.rich("healthIntro", {
                  n: health.session.number,
                  amber: (c) => <span className="text-amber">{c}</span>,
                  gold: (c) => <span className="text-gold">{c}</span>,
                  loss: (c) => <span className="text-loss">{c}</span>,
                })}
              </p>
              <div className="border border-line md:overflow-x-auto">
                <table className="data-table table-cards cards-3">
                  <thead>
                    <tr>
                      <th className="sticky left-0 bg-panel-2">{t("colStock")}</th>
                      {health.days.map((d, i) => (
                        <th key={d} className="whitespace-nowrap text-right">
                          {fmtDay(d)}
                          {i === 0 && <div className="normal-case tracking-normal text-gold">{t("purchase")}</div>}
                        </th>
                      ))}
                      {health.live && <th className="whitespace-nowrap text-right text-amber">{t("photo", { label: health.live.label })}</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {health.stocks.map((s) => (
                      <tr key={s.symbol}>
                        <td data-wide className="sticky left-0 bg-panel">
                          <div className="font-display text-ivory">{s.symbol}</div>
                          <div className="max-w-40 truncate text-xs text-muted">{s.name}</div>
                        </td>
                        {s.cells.map((c, i) => (
                          <td key={health.days[i]} className="num whitespace-nowrap text-right">
                            {c ? (
                              <>
                                {fmtPrice(c.close)}
                                {c.source === "manual" && <span className="ml-1 text-gold">✎</span>}
                                {c.source === "last" && <span className="ml-1 text-amber">~</span>}
                              </>
                            ) : (
                              <span className="text-loss">✕</span>
                            )}
                          </td>
                        ))}
                        {health.live && <td data-label={t("photoShort")} className="num whitespace-nowrap text-right text-amber">{s.live != null ? fmtPrice(s.live) : "—"}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </section>

      {spikeOn && season && (
        <section className="panel">
          <div className="band">
            <h2>{t("spikesTitle")}</h2>
          </div>
          <div className="p-4 sm:p-5">
            <p className="mt-1 text-muted">{t("spikesIntro", { rule: spikeRule(season, locale) })}</p>
            {sessions
              .filter((se) => spikes.some((x) => x.sessionId === se.id))
              .map((se) => (
                <div key={se.id} className="mt-4">
                  <div className="font-mono font-semibold text-[11px] uppercase tracking-[0.1em] text-gold">{t("session", { n: se.number })}</div>
                  <SpikesTable spikes={spikes.filter((x) => x.sessionId === se.id)} sessionEnd={se.endDate} />
                </div>
              ))}
            {!spikes.length && <p className="mt-3 text-sm text-muted">{t("noSpikes")}</p>}
          </div>
        </section>
      )}

      {health && health.days.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="panel">
            <div className="band">
              <h2>{t("checkTitle")}</h2>
            </div>
            <div className="p-4 sm:p-5">
              <p className="mt-1 text-muted">{t("checkIntro")}</p>
              <YahooCheck days={health.days} />
            </div>
          </section>

          <section className="panel">
            <div className="band">
              <h2>{t("fixTitle")}</h2>
            </div>
            <div className="p-4 sm:p-5">
              <p className="mt-1 text-muted">{t("fixIntro")}</p>
              <CorrectionForm symbols={health.stocks.map((s) => ({ symbol: s.symbol, name: s.name }))} days={health.days} />
              {manual.length > 0 && (
                <div className="mt-5 border-t border-line pt-4">
                  <div className="font-mono font-semibold text-[11px] uppercase tracking-[0.1em] text-muted">{t("activeFixes")}</div>
                  <ul className="mt-2 space-y-2">
                    {manual.map((m) => (
                      <li key={`${m.symbol}-${m.date}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-bg/50 px-3 py-2 text-sm">
                        <span>
                          <b className="text-ivory">{m.symbol}</b> · {fmtDay(m.date)} · <span className="num">{fmtPrice(m.close)}</span> <span className="text-gold">✎</span>
                        </span>
                        <form action={removeManualPrice}>
                          <input type="hidden" name="symbol" value={m.symbol} />
                          <input type="hidden" name="date" value={m.date} />
                          <button className="btn-ghost px-3 py-1 text-xs">{t("removeFix")}</button>
                        </form>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      <section className="panel">
        <div className="band">
          <h2>{t("logTitle")}</h2>
        </div>
        <div className="p-4 sm:p-5">
          {corrections.length === 0 ? (
            <p className="mt-2 text-muted">{t("logNone")}</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {corrections.map(({ c, nickname }) => (
                <li key={c.id} className="border-l-2 border-gold/60 pl-3">
                  <span className="text-ink/90">
                    {c.action === "manual" ? t("logManual") : t("logRemoved")} <b className="text-ivory">{c.symbol}</b> {t("logOf", { date: fmtDay(c.date) })}{" "}
                    <span className="num">
                      {c.oldClose != null ? fmtPrice(c.oldClose) : t("missing")} → {c.newClose != null ? fmtPrice(c.newClose) : t("yahooNone")}
                    </span>
                    {c.note && <span className="text-muted"> · {c.note}</span>}
                  </span>
                  <div className="font-display text-[11px] text-muted">
                    {fmtDateTimeRome(c.createdAt)} · {nickname ?? "?"}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
    </I18nProvider>
  );
}
