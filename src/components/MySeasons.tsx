import { inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import Link from "@/components/Link";
import type { CurrentUser } from "@/lib/auth";
import { getSeasonOverview } from "@/lib/season-overview";
import { getSeasonBenchmarkNames } from "@/lib/benchmark-library";
import { getFormat, getTranslations } from "@/i18n/server";
import { moneyCurrency } from "@/lib/fx";
import { SeasonEntryButton } from "./SeasonEntryButton";
import { ShowSeasonButton } from "./ShowSeasonButton";
import { SeasonRules } from "./SeasonRules";
import { seasonStatus } from "./SeasonTabs";
import { getMyClanId } from "@/lib/clans";
import { radioUnread } from "@/lib/radio";
import { radioHref } from "@/lib/radio-rules";
import { ArenaHint } from "./ArenaHint";

/**
 * Dashboard → «Stagioni attive»: una scheda per ogni stagione aperta (sempre, anche se è una sola). La riga dice nome e stato;
 * aperta («＋») mostra i dettagli di gioco e i pulsanti: «Partecipa» (chiede conferma, iscrive e apre il portafoglio),
 * «Portafoglio →», «Vai al tuo clan» (Arena), «Ritirati».
 */
export async function MySeasons({ user }: { user: CurrentUser }) {
  const [overview, t, td, f, tr] = await Promise.all([getSeasonOverview(user), getTranslations("seasons"), getTranslations("dashboard"), getFormat(), getTranslations("radio")]);
  if (!overview.length) return null;
  const { fmtDate } = f;
  const master = user.role === "master";
  const db = await getDb();
  const withEntries = overview.filter((o) => o.season.enrollment).map((o) => o.season.id);
  // Radio del Clan: solo per i giocatori, solo se c'è un'Arena aperta
  const hasArena = !master && overview.some((o) => o.season.mode === "arena");
  const [counts, benchNames, myClanId, unread] = await Promise.all([
    withEntries.length
      ? db
          .select({ seasonId: schema.seasonEntries.seasonId, n: sql<number>`count(*)::int` })
          .from(schema.seasonEntries)
          .where(inArray(schema.seasonEntries.seasonId, withEntries))
          .groupBy(schema.seasonEntries.seasonId)
      : Promise.resolve([]),
    Promise.all(overview.map((o) => getSeasonBenchmarkNames(o.season))),
    hasArena ? getMyClanId(db, user.id) : Promise.resolve(null),
    hasArena ? radioUnread(db, user.id) : Promise.resolve([]),
  ]);

  return (
    <section aria-label={t("active")} className="panel">
      <div className="band">
        <h2>{t("active")}</h2>
        <span className="num text-muted">{overview.length}</span>
      </div>
      {overview.map((o, i) => {
        const { season } = o;
        const arena = season.mode === "arena";
        const entrants = counts.find((c) => c.seasonId === season.id)?.n ?? 0;
        const radioNew = unread.find((u) => u.seasonId === season.id)?.n ?? 0;
        const currency = moneyCurrency(season);
        const fmtMoney = f.moneyFmt(currency);
        return (
          <details key={`scheda-${season.id}`} className="group border-t border-row first-of-type:border-t-0" aria-label={t("seasonAria", { name: season.name })}>
            <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-panel-2">
              <span className="grid h-6 w-6 shrink-0 place-items-center border border-gold/70 font-mono text-sm text-gold group-open:hidden" aria-hidden>
                +
              </span>
              <span className="hidden h-6 w-6 shrink-0 place-items-center border border-gold/70 font-mono text-sm text-gold group-open:grid" aria-hidden>
                −
              </span>
              {/* nome e stato: sul telefono lo stato va sotto il nome (niente righe spezzate parola per parola) */}
              <span className="min-w-0 flex-1 sm:flex sm:flex-wrap sm:items-baseline sm:gap-x-3">
                <span className="block truncate font-display text-base font-semibold text-ivory">
                  {arena ? "🏟️ " : ""}
                  {season.name}
                </span>
                <span className={`block text-sm ${o.plays ? "text-gain" : "text-muted"}`}>{seasonStatus(o, master, t, f)}</span>
              </span>
              <span className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                {o.readyCards > 0 && <span className="bg-gold px-1.5 py-0.5 font-mono text-xs font-bold text-bg">🃏 {o.readyCards}</span>}
                {radioNew > 0 && <span className="bg-loss px-1.5 py-0.5 font-mono text-xs font-bold text-white">📻 {radioNew}</span>}
                {season.enrollment && (
                  <span className="border border-line px-2 py-0.5 font-mono text-xs text-muted">
                    {t("entrants", { count: entrants })}
                  </span>
                )}
              </span>
            </summary>
            <div className="space-y-4 border-t border-row bg-bg/60 p-4">
              <dl className="grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-3">
                {[
                  [td("factStart"), fmtDate(season.startDate, true)],
                  [td("factRounds"), td("factRoundsValue", { count: season.numSessions, days: season.sessionDays })],
                  [td("factCapital"), fmtMoney(season.initialCapital)],
                  [td("factStocks"), td("factStocksValue", { count: season.numStocks })],
                  [td("factChanges"), td("factChangesValue", { count: season.maxChanges })],
                  [td("factPenalty"), `−${f.fmtNumber(season.missingPenaltyPct)}%`],
                ].map(([k, v]) => (
                  <div key={k} className="bg-panel px-3 py-2.5">
                    <dt className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-amber">{k}</dt>
                    <dd className="mt-1 font-semibold text-ivory">{v}</dd>
                  </div>
                ))}
              </dl>
              <SeasonRules
                rewards={season.rewards}
                rewardSharePct={season.rewardSharePct}
                dailyReward={season.dailyReward}
                enabledCards={season.enabledCards}
                parachuteDailyPct={season.parachuteDailyPct}
                parachuteMaxPct={season.parachuteMaxPct}
                spikeSigma={season.spikeSigma}
                spikeMinPct={season.spikeMinPct}
                benchmarks={benchNames[i]}
                factorTeam={season.factorTeam}
                minMarketCap={season.minMarketCap}
                options={season}
                fairTiming={season.fairTiming}
                cash={season}
                currency={currency}
                fxBase={season.fxEnabled ? currency : null}
                arena={arena ? { quorumPct: season.arenaQuorumPct, visiblePct: season.arenaVisiblePct } : null}
              />
              {arena && !master && !o.plays && season.status === "scheduled" && <ArenaHint user={user} season={season} compact />}
              <div className="flex flex-wrap items-center gap-3">
                {o.canJoin && <SeasonEntryButton seasonId={season.id} enrolled={false} name={season.name} />}
                {o.plays && !arena && <ShowSeasonButton seasonId={season.id} path="/portafoglio" label={t("portfolioBtn")} className="btn-primary" />}
                {arena && !master && (
                  <Link href="/clan" className={`${o.plays ? "btn-primary" : "btn-ghost"}`}>
                    {t("goClan")}
                  </Link>
                )}
                {o.plays && arena && <ShowSeasonButton seasonId={season.id} path="/portafoglio" label={t("portfolioLink")} />}
                {arena && myClanId && season.status === "active" && (o.plays || radioNew > 0) && (
                  <Link href={radioHref(myClanId, season.id)} className="btn-ghost">
                    📻 {tr("name")}
                    {radioNew > 0 ? t("radioNew", { count: radioNew }) : ""}
                  </Link>
                )}
                <ShowSeasonButton seasonId={season.id} path="/classifiche" label={t("standingsBtn")} />
                <Link href={`/guida/stagione/${season.id}`} className="btn-ghost">
                  {td("fullRules")}
                </Link>
                {o.readyCards > 0 && <ShowSeasonButton seasonId={season.id} path="/carte" label={t("cardsToPlay", { count: o.readyCards })} />}
                {o.canLeave && <SeasonEntryButton seasonId={season.id} enrolled />}
              </div>
              {o.canJoin && o.started && o.joinFrom && (
                <p className="text-xs text-muted">{t("lateJoin", { n: o.joinFrom })}</p>
              )}
            </div>
          </details>
        );
      })}
    </section>
  );
}
