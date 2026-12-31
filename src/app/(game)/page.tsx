import Link from "@/components/Link";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { avatarTitle } from "@/lib/avatars";
import { readNews } from "@/lib/notice-text";
import { asTr } from "@/i18n/tr";
import { signOf } from "@/lib/format";
import { getFormat, getLocale, getTranslations } from "@/i18n/server";
import { moneyCurrency } from "@/lib/fx";
import { cardGuideParams } from "@/lib/card-guide";
import { I18nProvider } from "@/i18n/provider";
import { getPerformance, getPortfolio, getSessionEntries } from "@/lib/portfolio";
import { Avatar } from "@/components/Avatar";
import { MarketClockBoard } from "@/components/MarketClock";
import { Panel } from "@/components/ui";
import { SeasonRules } from "@/components/SeasonRules";
import { getGameContext } from "@/lib/game-context";
import { getSessionStandings } from "@/lib/standings";
import { getMyCardsForPage } from "@/lib/cards";
import { CardsNotice } from "@/components/CardsNotice";
import { getGameClock } from "@/lib/game-clock";
import { getLiveInfo } from "@/lib/live";
import { ProvisionalBadge } from "@/components/ProvisionalBadge";
import { BenchmarkBadge } from "@/components/BenchmarkBadge";
import { getSeasonBenchmarkNames } from "@/lib/benchmark-library";
import { getBenchmarkSessionRows } from "@/lib/benchmark-standings";
import { MySeasons } from "@/components/MySeasons";
import { ArenaEntries } from "@/components/ArenaEntries";
import { ArenaBoard } from "@/components/ArenaBoard";
import { arenaPlayers, getArenaStandings } from "@/lib/clan-fund";
import { clanOfUser, getSeasonClans } from "@/lib/clans";

export default async function DashboardPage() {
  const user = await requireUser();
  const title = avatarTitle(user.avatar, asTr(await getTranslations("avatarNames")));
  // stagione, sessioni e ora del gioco: già lette per il menu (una sola volta per richiesta)
  const [ctx, clock] = await Promise.all([getGameContext(), getGameClock()]);
  const { season, sessions, state, now, extra, upTo } = ctx;
  const currency = moneyCurrency(season);
  const [f, t, tc, locale] = await Promise.all([getFormat(), getTranslations("dashboard"), getTranslations("common"), getLocale()]);
  const { fmtDate, fmtPct, closeTimeRome, fmtDateTimeRome } = f;
  const fmtMoney = f.moneyFmt(currency);
  const ord = (n: number) => tc("ordinal", { n });
  const shown = ctx.bought;
  // in gara oggi (se la sessione di oggi non è ancora comprata, la precedente)
  const inGara = state?.current ? ctx.racing : null;
  const isMaster = user.role === "master"; // organizza e non gioca: niente portafoglio, carte o posizione personale
  const db = await getDb();
  // tutte le letture indipendenti partono insieme
  const [mine, standings, myCards, nextEntries, liveEntries, news, benchmarkNames, benchRows] = await Promise.all([
    shown && !isMaster
      ? getPortfolio(shown.id, user.id).then(async (live) => ({ live, perf: live && live.status !== "draft" ? await getPerformance(live, upTo, { live: true }) : null }))
      : { live: null, perf: null },
    season && ctx.focus ? getSessionStandings(season, ctx.focus, upTo, { live: true }) : [],
    season && !isMaster ? getMyCardsForPage(user.id, season.id, sessions, now, extra, season.fairTiming) : [],
    // Portafogli registrati per la prossima sessione e portafogli in gara (solo numeri: le composizioni restano segrete)
    state?.rebalance ? getSessionEntries(state.rebalance.session.id, user.id, { withNames: isMaster, season: season! }) : null,
    inGara ? getSessionEntries(inGara.id, user.id, { season: season! }) : null,
    season ? db.select().from(schema.events).where(eq(schema.events.seasonId, season.id)).orderBy(desc(schema.events.id)).limit(8) : [],
    // benchmark di confronto (fuori gara): nomi per l'informativa e valori della sessione
    season ? getSeasonBenchmarkNames(season) : [],
    season && ctx.focus ? getBenchmarkSessionRows(season, ctx.focus, upTo, { live: true }) : [],
  ]);
  const libraryRows = benchRows.filter((b) => !b.factorKey);
  // Factor Team: una riga sola (quanti ne batti e chi va meglio)
  const factorRows = benchRows.filter((b) => b.factorKey && b.date).sort((a, b) => b.cumReturn - a.cumReturn);
  const { live, perf } = mine;
  // Take Profit Arena: al posto del podio dei singoli, la gara dei Fondi dei Clan
  const arena = season?.mode === "arena" ? await getArenaStandings(season, sessions, upTo, await getLiveInfo(season.id)) : null;
  const myArenaClan = season?.mode === "arena" ? clanOfUser(await getSeasonClans(season.id), user.id) : null;
  const liveInfo = standings.some((r) => r.provisional) ? await getLiveInfo() : null;
  const myRow = standings.find((r) => r.userId === user.id);
  const showLive = !!liveEntries && liveEntries.live + liveEntries.penalty > 0;

  const hasMine = !isMaster && !!live && live.status !== "draft" && !!shown;
  const top3 = standings.filter((r) => r.status === "live").slice(0, 3);
  const topCols = 1 + (myRow ? 1 : 0) + (hasMine ? 1 : 0);
  const showRanking = !arena && !!ctx.focus && standings.some((r) => r.date);

  return (
    <div className="space-y-4">
      {/* 1. In cima chi sei e i numeri che contano per chi gioca: posizione e portafoglio (disegno «Terminale di lusso») */}
      <div className={`grid grid-cols-2 gap-px border border-line bg-line ${TOP_COLS[topCols]}`}>
        <section className="col-span-2 flex items-center gap-4 bg-panel p-5 lg:col-span-1">
          <Avatar value={user.avatar} size={72} className="shrink-0" />
          <div className="min-w-0">
            <p className="kicker">{t("welcomeKicker")}</p>
            <h1 className="headline mt-1 truncate text-3xl">{user.nickname}</h1>
            <p className="text-sm text-gold">{title}</p>
            <Link href="/guida" className="mt-1 inline-block text-sm text-cyan hover:underline">
              {t("newToGame")}
            </Link>
            {season && user.role !== "master" && user.privileged && (
              <Link href="/organizza" className="ml-0 mt-1 inline-block text-sm text-gold hover:underline sm:ml-4">
                {t("organize")}
              </Link>
            )}
            {!season && (
              <p className="mt-3 text-muted">
                {user.role === "master"
                  ? t.rich("noSeasonMaster", {
                      link: (c) => (
                        <Link href="/master" className="font-semibold text-gold hover:underline">
                          {c}
                        </Link>
                      ),
                    })
                  : user.privileged
                    ? t.rich("noSeasonPrivilege", {
                        link: (c) => (
                          <Link href="/organizza" className="font-semibold text-gold hover:underline">
                            {c}
                          </Link>
                        ),
                      })
                    : t("noSeasonPlayer")}
              </p>
            )}
          </div>
        </section>
        {myRow && ctx.focus && (
          <section className={`bg-panel p-4 sm:p-5 ${hasMine ? "" : "col-span-2 lg:col-span-1"}`}>
            <p className="kicker">{t("yourPosition")}</p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="num text-4xl font-medium leading-none text-ivory sm:text-5xl">{ord(myRow.rank)}</span>
              <span className="num text-muted">{t("outOf", { total: standings.length })}</span>
            </div>
            <div className={`num mt-3 ${tone(myRow.cumReturn)}`}>
              {arrow(myRow.cumReturn)} {fmtPct(myRow.cumReturn)}
            </div>
            <div className="mt-1 text-xs text-muted">{t("roundN", { number: ctx.focus.number })}</div>
          </section>
        )}
        {hasMine && live && shown && (
          <Link href="/portafoglio" className={`block min-w-0 bg-panel p-4 transition hover:bg-panel-2 sm:p-5 ${myRow ? "" : "col-span-2 lg:col-span-1"}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <p className="kicker">{t("yourPortfolio", { number: shown.number })}</p>
              <span className="headline block max-w-full truncate text-base">{live.status === "penalty" ? t("penaltyNoPortfolio") : live.name}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="num text-2xl font-medium leading-none text-ivory sm:text-5xl">{fmtMoney(perf?.value ?? live.startValue ?? 0)}</span>
              {perf && (
                <span className={`num text-base sm:text-xl ${tone(perf.cumReturn)}`}>
                  {arrow(perf.cumReturn)} {fmtPct(perf.cumReturn)}
                </span>
              )}
            </div>
            <div className="mt-2 text-xs text-muted">
              {perf?.provisional
                ? t("provisionalPhoto", { time: perf.provisional.label })
                : perf
                  ? t("atCloseOf", { date: fmtDate(perf.date, true) })
                  : t("waitingFirstDay")}
            </div>
          </Link>
        )}
      </div>

      {/* 2. Stagioni attive e carte da giocare (la colonna delle carte sparisce se non ci sono carte) */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <div className="min-w-0 empty:hidden lg:flex-[1.45]">
          <MySeasons user={user} />
        </div>
        <div className="min-w-0 empty:hidden lg:flex-1">
          <I18nProvider namespaces={["cardGuide"]}>
            <CardsNotice cards={myCards} sessions={sessions} now={now} extra={ctx.extra} fairTiming={season?.fairTiming ?? false} guide={season ? cardGuideParams(season) : null} />
          </I18nProvider>
        </div>
      </div>

      {/* 3. Tabellone di Borsa */}
      {season && <MarketClockBoard timers={clock.timers} serverNow={clock.serverNow} />}

      {/* 4. Classifica (o gara dei Fondi dell'Arena) e notizie */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1.15fr_1fr]">
        {arena && (
          <Panel
            title={t("fundRace")}
            action={
              <Link href="/classifiche" className="hover:underline">
                {t("arenaStandingsLink")}
              </Link>
            }
            aria-label="Take Profit Arena"
          >
            {arena.length ? (
              <>
                <ArenaBoard standings={arena} myClanId={myArenaClan?.id ?? null} finished={season?.status === "finished"} currency={currency} provisionalNote />
                <ArenaPlayersLine players={arenaPlayers(arena)} userId={user.id} finished={season?.status === "finished"} />
              </>
            ) : (
              <p className="text-muted">{t("arenaNotStarted")}</p>
            )}
            {myArenaClan && (
              <Link href={`/clan/${myArenaClan.id}`} className="btn-ghost mt-4">
                {t("warRoom", { clan: myArenaClan.name })}
              </Link>
            )}
          </Panel>
        )}

        {showRanking && ctx.focus && (
          <Panel
            title={ctx.focus.status === "closed" ? t("finalPodium", { number: ctx.focus.number }) : t("liveRanking", { number: ctx.focus.number })}
            action={
              <span className="flex flex-wrap items-center gap-3">
                {liveInfo && <ProvisionalBadge info={liveInfo} />}
                <Link href="/classifiche" className="hover:underline">
                  {t("fullRanking")}
                </Link>
              </span>
            }
            bodyClassName=""
          >
            <table className="data-table">
              <thead>
                <tr>
                  <th className="w-12 sm:w-14">{t("colPos")}</th>
                  <th>{t("colPlayer")}</th>
                  <th className="text-right">{t("colRound")}</th>
                  <th className="hidden text-right sm:table-cell">{ctx.focus.status === "closed" ? t("colPrize") : t("colAtStake")}</th>
                </tr>
              </thead>
              <tbody>
                {top3.map((r) => (
                  <tr key={`top-${r.userId}`} data-me={r.userId === user.id ? "" : undefined}>
                    <td className="text-lg">{MEDAL[r.rank] ?? <span className="num text-sm text-muted">{ord(r.rank)}</span>}</td>
                    <td className="w-full max-w-0">
                      <Link href={`/giocatore/${encodeURIComponent(r.nickname)}`} className="flex min-w-0 items-center gap-3 hover:underline">
                        <Avatar value={r.avatar} size={30} className="shrink-0" />
                        <span className="min-w-0">
                          <span className={`block truncate font-semibold ${r.userId === user.id ? "text-gold-bright" : "text-ivory"}`}>
                            {r.nickname}
                            {r.userId === user.id && ` (${tc("you")})`}
                          </span>
                          <span className="block truncate text-xs text-muted">{r.name}</span>
                          {r.reward > 0 && <span className="num block text-xs text-gold sm:hidden">{fmtMoney(r.reward)}</span>}
                        </span>
                      </Link>
                    </td>
                    <td className={`num whitespace-nowrap text-right ${tone(r.cumReturn)}`}>
                      {arrow(r.cumReturn)} {fmtPct(r.cumReturn)}
                    </td>
                    <td className="num hidden whitespace-nowrap text-right text-gold sm:table-cell">{r.reward > 0 ? fmtMoney(r.reward) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {myRow && myRow.rank > 3 && (
              <div className="m-4 flex flex-wrap items-center justify-between gap-3 border border-gold/60 bg-tint-warn px-4 py-3">
                <span className="text-ivory">
                  {t.rich("youAre", { rank: ord(myRow.rank), total: standings.length, b: (c) => <b className="num text-gold-bright">{c}</b> })}
                </span>
                <span className={`num font-semibold ${tone(myRow.cumReturn)}`}>
                  {arrow(myRow.cumReturn)} {fmtPct(myRow.cumReturn)}
                </span>
              </div>
            )}
            {libraryRows.some((b) => b.date) && (
              <div className="m-4 border border-dashed border-ivory/40 bg-bg p-4" aria-label={t("vsBenchmarksAria")}>
                <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ivory/80">
                  {myRow ? t("vsBenchmarks", { number: ctx.focus.number }) : t("benchmarksOnly", { number: ctx.focus.number })}
                </div>
                <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                  {libraryRows.map((b) => {
                    const gap = myRow ? myRow.cumReturn - b.cumReturn : null;
                    return (
                      <li key={b.id} className="flex items-center gap-3">
                        <BenchmarkBadge value={b.avatar} size={30} />
                        <Link href={`/benchmark/${b.id}`} className="min-w-0 flex-1 truncate text-ivory hover:underline">
                          {b.name}
                        </Link>
                        <span className={`num text-sm ${tone(b.cumReturn)}`}>{fmtPct(b.cumReturn)}</span>
                        {gap != null && (
                          <span className={`w-28 text-right text-xs ${gap >= 0 ? "text-gain" : "text-loss"}`}>
                            {t(gap >= 0 ? "aheadBy" : "behindBy", { pt: f.fmtDecimal(Math.abs(gap * 100), 2) })}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            {factorRows.length > 0 && (
              <p className="m-4 border border-dashed border-ivory/40 bg-bg p-4 text-ink/90" aria-label="Factor Team">
                {myRow && (
                  <Link href="/classifiche" className="mr-2 font-semibold text-ivory hover:underline">
                    {t("factorsBeaten", { beaten: factorRows.filter((b) => myRow.cumReturn > b.cumReturn).length, count: factorRows.length })}
                  </Link>
                )}
                {t.rich("factorsBest", {
                  name: () => (
                    <Link href={`/benchmark/${factorRows[0].id}`} className="font-semibold text-cyan hover:underline">
                      {factorRows[0].name}
                    </Link>
                  ),
                  pct: () => <span className={`num whitespace-nowrap ${tone(factorRows[0].cumReturn)}`}>{arrow(factorRows[0].cumReturn)} {fmtPct(factorRows[0].cumReturn)}</span>,
                })}
              </p>
            )}
          </Panel>
        )}

        {season && (
          <Panel title={t("news")} bodyClassName="" className={arena || showRanking ? "" : "lg:col-span-2"}>
            <ul aria-label={t("news")} className="divide-y divide-row">
              {news.map((n) => (
                <li key={n.id} className="px-4 py-3">
                  <div className="text-sm text-ink/90">{readNews(locale, n)}</div>
                  <div className="num mt-0.5 text-[11px] text-muted">{fmtDateTimeRome(n.createdAt)}</div>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>

      {/* 5. La stagione: riepilogo, portafogli registrati, informativa e carte */}
      {season && state && (
        <Panel
          title={season.isTest ? t("testSeason") : t("season")}
          action={
            <Link href={`/guida/stagione/${season.id}`} className="hover:underline">
              {t("fullRules")}
            </Link>
          }
          bodyClassName="grid gap-px bg-line lg:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)]"
        >
          <div className="space-y-4 bg-panel p-5">
            <h2 className="headline text-3xl">{season.name}</h2>

            {(nextEntries || showLive) && (
              <div className="grid gap-3">
                {season.mode === "arena" && <ArenaEntries season={season} sessions={sessions} now={now} />}
                {nextEntries && state.rebalance && season.mode !== "arena" && (
                  <div className="border border-gold/60 bg-tint-warn p-4" aria-label={t("savedAria")}>
                    <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-gold">{t("inContention", { number: state.rebalance.session.number })}</div>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span data-count className="num text-5xl font-medium text-gold-bright">
                        {nextEntries.saved}
                      </span>
                      <span data-total className="num text-xl text-muted">
                        / {nextEntries.players}
                      </span>
                    </div>
                    <div className="text-sm text-ivory">{t("savedCount", { count: nextEntries.saved })}</div>
                    <div className="mt-2 h-1.5 overflow-hidden bg-bg" role="progressbar" aria-valuemin={0} aria-valuemax={nextEntries.players} aria-valuenow={nextEntries.saved}>
                      <div className="h-full bg-gold-bright" style={{ width: `${nextEntries.players ? (100 * nextEntries.saved) / nextEntries.players : 0}%` }} />
                    </div>
                    {isMaster ? (
                      <>
                        <div className="mt-2 text-sm font-semibold text-ivory">
                          {nextEntries.players - nextEntries.saved > 0 ? t("missingN", { count: nextEntries.players - nextEntries.saved }) : t("allIn")}
                        </div>
                        {nextEntries.missing.length > 0 && (
                          <p className="mt-1 text-sm text-ink/90" aria-label={t("missingAria")}>
                            <span className="text-loss">{t("missingLabel")}</span>{" "}
                            {nextEntries.missing.map((nick, i) => (
                              <span key={`manca-${nick}`}>
                                {i > 0 && ", "}
                                <Link href={`/giocatore/${encodeURIComponent(nick)}`} className="font-semibold text-ivory hover:underline">
                                  {nick}
                                </Link>
                              </span>
                            ))}
                          </p>
                        )}
                      </>
                    ) : ctx.enrolled ? (
                      <div className={`mt-2 text-sm font-semibold ${nextEntries.mine ? "text-gain" : "text-loss"}`}>{nextEntries.mine ? t("yoursIn") : t("yoursMissing")}</div>
                    ) : (
                      <div className="mt-2 text-sm text-muted">{t("notEnrolled")}</div>
                    )}
                    <div className="mt-1 text-xs text-muted">
                      {state.rebalance.session.number === 1
                        ? t("penaltyRule", { pct: f.fmtNumber(season.missingPenaltyPct) })
                        : t("carryRule")}
                    </div>
                  </div>
                )}
                {showLive && liveEntries && inGara && (
                  <div className="border border-gain/40 bg-tint-gain p-4" aria-label={t("liveAria")}>
                    <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-gain">{t("inRace", { number: inGara.number })}</div>
                    <div className="mt-1 flex flex-wrap items-baseline gap-2">
                      <span className="num text-5xl font-medium text-ivory">{liveEntries.live}</span>
                      <span className="num text-xl text-muted">/ {liveEntries.players}</span>
                      <span className="ml-1 text-sm text-ivory">{t("liveCount", { count: liveEntries.live })}</span>
                    </div>
                    <ul className="mt-2 space-y-0.5 text-xs text-muted">
                      {liveEntries.copied > 0 && <li>{t("copiedN", { count: liveEntries.copied })}</li>}
                      {liveEntries.penalty > 0 && <li>{t("penaltyN", { count: liveEntries.penalty })}</li>}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {state.rebalance && (
              <div className="border border-gold/60 bg-tint-warn p-4">
                <div className="font-mono text-xs font-semibold uppercase tracking-[0.1em] text-gold-bright">
                  {isMaster ? t("rebalanceOpenMaster") : state.rebalance.session.number === 1 ? t("marketOpenFirst") : t("rebalanceOpen")}
                </div>
                <p className="mt-1 text-sm text-ink/90">
                  {t.rich("deadline", {
                    number: state.rebalance.session.number,
                    date: fmtDate(state.rebalance.session.entryDate),
                    time: closeTimeRome(state.rebalance.session.entryDate),
                    b: (c) => <b>{c}</b>,
                  })}
                </p>
                {isMaster ? (
                  <Link href="/master" className="btn-primary mt-3">
                    {t("masterPanel")}
                  </Link>
                ) : (
                  <Link href="/portafoglio" className="btn-primary mt-3">
                    {t("goPortfolio")}
                  </Link>
                )}
              </div>
            )}

            <dl className="grid grid-cols-2 gap-px border border-line bg-line">
              {[
                [t("factStart"), fmtDate(season.startDate, true)],
                [t("factRounds"), t("factRoundsValue", { count: season.numSessions, days: season.sessionDays })],
                [t("factCapital"), fmtMoney(season.initialCapital)],
                [t("factStocks"), t("factStocksValue", { count: season.numStocks })],
                [t("factChanges"), t("factChangesValue", { count: season.maxChanges })],
                [t("factPenalty"), `−${f.fmtNumber(season.missingPenaltyPct)}%`],
              ].map(([k, v]) => (
                <div key={k} className="bg-panel px-3 py-2.5">
                  <dt className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-amber">{k}</dt>
                  <dd className="mt-1 font-semibold text-ivory">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="bg-panel p-5">
            <div className="mb-3 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-amber">{t("factSheet")}</div>
            <SeasonRules
              rewards={season.rewards}
              rewardSharePct={season.rewardSharePct}
              dailyReward={season.dailyReward}
              enabledCards={season.enabledCards}
              parachuteDailyPct={season.parachuteDailyPct}
              parachuteMaxPct={season.parachuteMaxPct}
              spikeSigma={season.spikeSigma}
              spikeMinPct={season.spikeMinPct}
              benchmarks={benchmarkNames}
              factorTeam={season.factorTeam}
              minMarketCap={season.minMarketCap}
              options={season}
              fairTiming={season.fairTiming}
              cash={season}
              currency={currency}
              fxBase={season.fxEnabled ? currency : null}
              arena={season.mode === "arena" ? { quorumPct: season.arenaQuorumPct, visiblePct: season.arenaVisiblePct } : null}
            />
          </div>
        </Panel>
      )}
    </div>
  );
}

const TOP_COLS: Record<number, string> = { 1: "", 2: "lg:grid-cols-[1.3fr_1fr]", 3: "lg:grid-cols-[1.15fr_0.8fr_1.35fr]" }; // sul telefono: benvenuto sopra, posizione e portafoglio affiancati
const MEDAL: Record<number, string> = { 1: "🥇", 2: "🥈", 3: "🥉" };
const tone = (v: number) => (signOf(v) > 0 ? "text-gain" : signOf(v) < 0 ? "text-loss" : "text-muted");
/** freccia accanto al numero: il rialzo/ribasso non si legge solo dal colore */
const arrow = (v: number) => (signOf(v) > 0 ? "▲" : signOf(v) < 0 ? "▼" : "=");

/** Arena: chi è in testa nella classifica individuale (un solo vincitore) e la posizione di chi guarda, con i dati già letti per i Fondi */
async function ArenaPlayersLine({ players, userId, finished }: { players: ReturnType<typeof arenaPlayers>; userId: number; finished: boolean }) {
  const [{ fmtPct }, t, tc] = await Promise.all([getFormat(), getTranslations("dashboard"), getTranslations("common")]);
  const first = players[0] && !players[0].penalty ? players[0] : null;
  const me = players.find((p) => p.userId === userId);
  if (!first) return null;
  return (
    <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line bg-bg/50 px-4 py-2 text-sm" aria-label={t("playersAria")}>
      <span>
        {finished ? t("individualWinner") : t("leadingPlayers")}:{" "}
        <Link href={`/giocatore/${encodeURIComponent(first.nickname)}`} className="font-display font-semibold text-ivory hover:underline">
          {first.nickname}
        </Link>{" "}
        <span className="text-muted">({first.clan.name})</span> <span className={`num font-semibold ${first.ownReturn >= 0 ? "text-gain" : "text-loss"}`}>{fmtPct(first.ownReturn)}</span>
      </span>
      {me && me !== first && (
        <span className="text-muted">
          {t.rich("youRankOf", { rank: tc("ordinal", { n: me.pos }), total: players.length, pct: fmtPct(me.ownReturn), b: (c) => <b className="text-ink">{c}</b> })}
        </span>
      )}
      <Link href="/classifiche?vista=giocatori" className="ml-auto font-display text-gold hover:underline">
        {t("playersLink")}
      </Link>
    </p>
  );
}
