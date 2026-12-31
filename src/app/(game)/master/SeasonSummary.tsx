import Link from "@/components/Link";
import type { Season, Session } from "@/lib/season";
import type { SeasonState } from "@/lib/season-state";
import { getFormat, getLocale, getTranslations } from "@/i18n/server";
import { moneyCurrency } from "@/lib/fx";
import { SessionsTable } from "@/components/SessionsTable";
import { SeasonRules } from "@/components/SeasonRules";
import { fmtUsdCap } from "@/lib/market-cap-rules";
import { DeleteSeasonForm } from "./DeleteSeasonForm";
import { SeasonBenchmarksForm } from "./SeasonBenchmarksForm";
import { LazyDetails } from "@/components/LazyDetails";
import type { WizardBenchmark } from "./SeasonWizard";
import type { FactorReadiness } from "@/lib/engine/factors";
import { isFactorMode } from "@/lib/factor-catalog";

export async function SeasonSummary({
  season,
  sessions,
  state,
  firstDeadline = null,
  benchmarkLibrary = [],
  benchmarkNames = [],
  editor = null,
  factors = null,
  organizer = false,
  canDelete = true,
  creatorName = null,
}: {
  season: Season;
  sessions: Session[];
  state: SeasonState;
  firstDeadline?: "impossible" | "engine" | null;
  benchmarkLibrary?: WizardBenchmark[];
  benchmarkNames?: string[];
  /** Modulo di modifica dei parametri (solo prima della scadenza del 1° portafoglio) */
  editor?: React.ReactNode;
  /** Solo per il Master: portafogli del Factor Team pronti per la prossima scadenza */
  factors?: FactorReadiness | null;
  /** Pagina Organizza del giocatore «Privilege»: senza gli strumenti del Master */
  organizer?: boolean;
  canDelete?: boolean;
  /** Nickname del giocatore «Privilege» che l'ha creata (null = il Master) */
  creatorName?: string | null;
}) {
  // i benchmark a parte si cambiano fino all'acquisto della 1ª sessione (prima della scadenza anche nel modulo di modifica)
  const benchmarksOpen = sessions[0]?.status === "upcoming" && !organizer;
  const [t, f, locale] = await Promise.all([getTranslations("seasonSummary"), getFormat(), getLocale()]);
  const { approxDuration, fmtDate, fmtNumber } = f;
  const b = (c: React.ReactNode) => <b>{c}</b>;
  const stats: [string, string][] = [
    [t("statSessions"), t("sessionsValue", { n: season.numSessions, days: season.sessionDays, approx: approxDuration(season.sessionDays) })],
    [t("statPeriod"), `${fmtDate(season.startDate, true)} → ${fmtDate(sessions.at(-1)?.endDate ?? season.startDate, true)}`],
    [t("statRebalance"), t("rebalanceValue", { n: season.rebalanceDays })],
    [t("statPortfolio"), t("portfolioValue", { n: season.numStocks, changes: season.maxChanges })],
    [t("statCapital"), f.fmtMoney(season.initialCapital, 0, moneyCurrency(season))],
    [t("statFx"), season.fxEnabled ? t("fxOn", { cur: moneyCurrency(season) }) : t("fxOff")],
    [t("statPenalty"), `−${fmtNumber(season.missingPenaltyPct)}%`],
    [t("statMinCap"), season.minMarketCap > 0 ? fmtUsdCap(season.minMarketCap, locale) : t("noLimit")],
    [t("statCash"), season.cashMaxPct > 0 ? t("cashOn", { max: fmtNumber(season.cashMaxPct), rate: fmtNumber(season.cashRatePct) }) : t("cashOff")],
    ["Factor Team", t(`factorMode.${isFactorMode(season.factorTeam) ? season.factorTeam : "off"}`)],
  ];

  return (
    <div className="space-y-6">
      {firstDeadline === "impossible" && (
        <section className="panel border-loss/60 bg-loss/10">
          <div className="band">
            <h2>{t("impossibleTitle")}</h2>
          </div>
          <div className="p-4 sm:p-5">
            <p className="mt-1 text-ink/90">{t.rich("impossibleText", { date: fmtDate(sessions[0].entryDate), b })}</p>
          </div>
        </section>
      )}
      {firstDeadline === "engine" && !organizer && (
        <section className="panel border-gold/60 bg-gold/10">
          <div className="band">
            <h2>{t("engineTitle")}</h2>
          </div>
          <div className="p-4 sm:p-5">
            <p className="mt-1 text-ink/90">{t.rich("engineText", { b })}</p>
          </div>
        </section>
      )}
      <section className="panel">
        <div className="band">
          <h2>{season.name}</h2>
          <div className="band-extra">
            <span className="rounded-md border border-gain/40 bg-gain/10 px-2 py-0.5 font-display text-xs uppercase tracking-wider text-gain">
            {t(`phase.${state.phase}`)}
            </span>
            {season.fairTiming && (
            <span className="rounded-md border border-gold/40 bg-gold/10 px-2 py-0.5 font-display text-xs uppercase tracking-wider text-gold" title={t("fairBadgeTitle")}>
            {t("fairBadge")}
            </span>
            )}
            {season.isTest && (
            <span className="rounded-md border border-violet/40 bg-violet/10 px-2 py-0.5 font-display text-xs uppercase tracking-wider text-violet">
            {t("testBadge")}
            </span>
            )}
            {season.mode === "arena" && (
            <span className="rounded-md border border-gold/60 bg-gold/15 px-2 py-0.5 font-display text-xs uppercase tracking-wider text-gold-bright">
            🏟️ Take Profit Arena
            </span>
            )}
            {creatorName && (
            <span className="rounded-md border border-line px-2 py-0.5 font-display text-xs tracking-wider text-muted" title={t("createdByTitle")}>
            {t("createdBy", { nick: creatorName })}
            </span>
            )}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {stats.map(([k, v]) => (
              <div key={k} className="rounded-lg border border-line bg-bg/50 p-3">
                <dt className="font-mono font-semibold text-[10px] uppercase tracking-[0.1em] text-muted">{k}</dt>
                <dd className="mt-1 font-semibold text-ivory">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4">
            <SeasonRules rewards={season.rewards} rewardSharePct={season.rewardSharePct} dailyReward={season.dailyReward} enabledCards={season.enabledCards} parachuteDailyPct={season.parachuteDailyPct} parachuteMaxPct={season.parachuteMaxPct} spikeSigma={season.spikeSigma} spikeMinPct={season.spikeMinPct} benchmarks={benchmarkNames} factorTeam={season.factorTeam} minMarketCap={season.minMarketCap} options={season} fairTiming={season.fairTiming} cash={season} currency={moneyCurrency(season)} fxBase={season.fxEnabled ? moneyCurrency(season) : null} arena={season.mode === "arena" ? { quorumPct: season.arenaQuorumPct, visiblePct: season.arenaVisiblePct } : null} />
            <Link href={`/guida/stagione/${season.id}`} className="mt-2 inline-block font-display text-sm text-gold hover:underline">
              {t("rulesLink")}
            </Link>
          </div>
        </div>
      </section>

      {editor && (
        <LazyDetails
          className="group panel p-0"
          label={t("editLabel")}
          summaryClassName="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 font-display text-lg font-semibold text-gold hover:text-gold-bright"
          summary={
            <>
              <span aria-hidden>✏️</span> {t("editSummary")}
              <span className="text-sm font-normal text-muted">{t("editUntil", { date: fmtDate(sessions[0].entryDate) })}</span>
            </>
          }
        >
          <div className="border-t border-line p-1">{editor}</div>
        </LazyDetails>
      )}

      <section className="panel" aria-label={t("benchAria")}>
        <div className="band">
          <h2>{t("benchTitle")}</h2>
        </div>
        <div className="p-4 sm:p-5">
          {benchmarksOpen ? (
            <>
              <p className="mb-4 mt-1 text-muted">{t("benchOpen", { date: fmtDate(sessions[0].entryDate) })}</p>
              <SeasonBenchmarksForm seasonId={season.id} library={benchmarkLibrary} selected={season.benchmarkIds ?? []} />
            </>
          ) : (
            <p className="mt-1 text-muted">
              {organizer && sessions[0]?.status === "upcoming"
                ? t("benchEditLater", { chosen: benchmarkNames.length ? t("benchChosen", { list: benchmarkNames.join(", ") }) : t("benchNoneChosen") })
                : benchmarkNames.length
                  ? t("benchFrozen", { list: benchmarkNames.join(", ") })
                  : t("benchNone")}
            </p>
          )}
          {factors && (
            <p data-factor-readiness className={`mt-4 border px-3 py-2 text-sm ${factors.late ? "border-loss/50 bg-loss/10 text-ink" : "border-line text-muted"}`}>
              <b className="text-ivory">Factor Team</b>{" "}
              {factors.ready === factors.total
                ? t("factorsReady", { n: factors.session, count: factors.total, at: f.fmtDateTimeRome(factors.preparedAt!) })
                : factors.late
                  ? t(factors.session === 1 ? "factorsLateFirst" : "factorsLate", { n: factors.session, ready: factors.ready, total: factors.total, until: f.fmtDateTimeRome(factors.until) })
                  : t(factors.session === 1 ? "factorsSoonFirst" : "factorsSoon", { n: factors.session, from: f.fmtDateTimeRome(factors.from) })}
            </p>
          )}
        </div>
      </section>

      <section className="panel">
        <div className="band">
          <h2>{t("calendar")}</h2>
        </div>
        <div className="p-4 sm:p-5">
          <SessionsTable sessions={sessions} highlight={state.current?.number} rebalancing={state.rebalance?.session.number} fairTiming={season.fairTiming} />
        </div>
      </section>

      <section className="panel border-loss/30">
        <div className="band">
          <h2>{t("danger")}</h2>
        </div>
        <div className="p-4 sm:p-5">
          {canDelete ? (
            <>
              <p className="mb-4 text-muted">{t("dangerText")}</p>
              <DeleteSeasonForm seasonId={season.id} name={season.name} />
            </>
          ) : (
            <p className="text-muted">{t("onlyMaster")}</p>
          )}
        </div>
      </section>
    </div>
  );
}
