import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { avatarMotto, avatarTitle } from "@/lib/avatars";
import { asTr } from "@/i18n/tr";
import { getGameContext, getSeasonContext, sessionStarted } from "@/lib/game-context";
import type { Season } from "@/lib/season";
import { getPerformance, getPortfolio, getValuePoints } from "@/lib/portfolio";
import { OptionRows } from "@/components/OptionRows";
import { CashRow } from "@/components/CashRow";
import { CardMarks, RealReturnNote } from "@/components/CardMarks";
import { ReturnLegend } from "@/components/ReturnLegend";
import { RebalanceLog } from "@/components/RebalanceLog";
import { getRebalanceLog } from "@/lib/rebalance";
import { SessionReport } from "@/components/SessionReport";
import { getSessionReport } from "@/lib/session-report-data";
import { getLiveInfo } from "@/lib/live";
import { ManualMark, ProvisionalBadge } from "@/components/ProvisionalBadge";
import { getSeasonSeries, getSeasonStandings, getSessionStandings, sortByPerformance, sortByReward } from "@/lib/standings";
import { getPalmares } from "@/lib/archive";
import { getPlayerStats } from "@/lib/player-stats-data";
import { clanOfUser, getSeasonClans } from "@/lib/clans";
import { canSeeHoldings } from "@/lib/arena";
import { getStockInfos } from "@/lib/stocks";
import { signOf } from "@/lib/format";
import { getFormat, getTranslations } from "@/i18n/server";
import { moneyCurrency } from "@/lib/fx";
import { Avatar } from "@/components/Avatar";
import { StockLogo } from "@/components/StockLogo";
import { ValueChart } from "@/components/charts/ValueChart";
import { RaceChart } from "@/components/charts/RaceChart";
import { STALE_CELL, STALE_ICON, StaleSummary } from "@/components/StaleMark";

const tone = (v: number) => (signOf(v) > 0 ? "text-gain" : signOf(v) < 0 ? "text-loss" : "text-ink");

export default async function PlayerPage(props: PageProps<"/giocatore/[nick]">) {
  const me = await requireUser();
  const [{ nick }, t, ts, tc, f] = await Promise.all([props.params, getTranslations("player"), getTranslations("stockTable"), getTranslations("common"), getFormat()]);
  const { fmtDate, fmtDateRome, fmtPct } = f;
  const ord = (n: number) => tc("ordinal", { n });
  const db = await getDb();
  const [player] = await db.select().from(schema.users).where(eq(schema.users.nicknameLower, decodeURIComponent(nick).toLowerCase()));
  if (!player) notFound();

  // stagioni aperte in cui gioca (anche più d'una in parallelo): si sceglie quale mostrare (?stagione=ID), di base quella scelta in alto
  const base = await getGameContext();
  const playerSeasons = player.role === "master" ? [] : await openSeasonsOf(db, player.id, base.openSeasons);
  const asked = Number((await props.searchParams).stagione);
  const picked = playerSeasons.find((x) => x.id === asked) ?? playerSeasons.find((x) => x.id === base.season?.id) ?? playerSeasons[0] ?? null;
  const { season, sessions, upTo, today, extra, racing, bought } = picked ? await getSeasonContext(picked) : base;
  const seasonTag = playerSeasons.length > 1 && season ? ` · «${season.name}»` : "";
  const currency = moneyCurrency(season);
  const fmtMoney = f.moneyFmt(currency);
  const fxBase = season?.fxEnabled ? currency : null;
  const [tn, ta] = await Promise.all([getTranslations("avatarNames"), getTranslations("avatars")]);
  const title = avatarTitle(player.avatar, asTr(tn));
  const motto = avatarMotto(player.avatar, asTr(ta));
  const isMe = player.id === me.id;

  // sessione da mostrare: in gara, oppure già comprata (visibile solo al proprietario finché non parte), oppure l'ultima chiusa
  const shown = bought ?? sessions.filter((s) => s.status === "closed").at(-1) ?? null;
  const portfolio = shown ? await getPortfolio(shown.id, player.id) : null;
  // chi vede i titoli: classica = dal 1° giorno di gara; Arena = solo i compagni di clan (e il Master)
  const arenaClans = season?.mode === "arena" ? await getSeasonClans(season.id) : null;
  const playerClan = arenaClans ? clanOfUser(arenaClans, player.id) : null;
  const sameClan = !!playerClan && clanOfUser(arenaClans!, me.id)?.id === playerClan.id;
  const canSee = (s: { startDate: string }) => canSeeHoldings({ arena: !!arenaClans, isMe, isMaster: me.role === "master", sameClan, started: sessionStarted(s, today) });
  const visible = !!portfolio && portfolio.status !== "draft" && canSee(shown!);
  const perf = visible && portfolio ? await getPerformance(portfolio, upTo, { live: true, beforeStart: true }) : null;
  const infos = visible && portfolio ? await getStockInfos([...new Set([...portfolio.items.map((i) => i.symbol), ...(perf?.stocks ?? []).map((l) => l.symbol)])]) : new Map();
  const snaps = visible && portfolio ? await getValuePoints(portfolio, upTo, { live: true }) : [];
  // registro dei ribilanciamenti: per gli altri solo le sessioni già partite (come la composizione)
  const rebalances =
    season && player.role !== "master" && portfolio && portfolio.status !== "draft"
      ? await getRebalanceLog(player.id, season, sessions, upTo, extra, canSee)
      : null;
  // report sessione per sessione: stesse regole di visibilità del registro
  const report = season && player.role !== "master" ? await getSessionReport(player.id, season, sessions, upTo, extra, canSee) : null;

  // statistiche di stagione e storico sessioni
  const live = season && racing ? await getSessionStandings(season, racing, upTo, { live: true }) : [];
  const seasonRows = season ? await getSeasonStandings(season, sessions, live, racing?.id ?? null) : [];
  const mine = seasonRows.find((r) => r.userId === player.id);
  const rewardPos = mine ? sortByReward(seasonRows).findIndex((r) => r.userId === player.id) + 1 : null;
  const perfPos = mine ? sortByPerformance(seasonRows).findIndex((r) => r.userId === player.id) + 1 : null;
  const [palmares, careerAll] = await Promise.all([getPalmares(player.id), player.role === "master" ? Promise.resolve([]) : getPlayerStats()]);
  const career = careerAll.find((r) => r.userId === player.id) ?? null;
  const history = sessions.length
    ? await db
        .select({ r: schema.sessionResults, number: schema.sessions.number, name: schema.portfolios.name })
        .from(schema.sessionResults)
        .innerJoin(schema.sessions, eq(schema.sessions.id, schema.sessionResults.sessionId))
        .innerJoin(schema.portfolios, eq(schema.portfolios.id, schema.sessionResults.portfolioId))
        .where(
          and(
            eq(schema.sessionResults.userId, player.id),
            inArray(
              schema.sessionResults.sessionId,
              sessions.map((s) => s.id),
            ),
          ),
        )
        .orderBy(asc(schema.sessions.number))
    : [];
  const seasonSeries = season ? await getSeasonSeries(season, sessions, upTo, await getLiveInfo()) : null;
  const seasonPlayers = seasonSeries ? seasonSeries.players.filter((p) => p.userId === player.id || p.userId === me.id) : [];
  const cards = season
    ? await db.select().from(schema.powerCards).where(and(eq(schema.powerCards.userId, player.id), eq(schema.powerCards.seasonId, season.id)))
    : [];
  // carte giocate (lo Scudo usato conta; il Colpo di K. è un vincolo automatico, non una giocata)
  const usedCards = cards.filter((c) => c.status === "used" && c.type !== "colpo").length;

  return (
    <div className="space-y-6">
      <section className="panel flex flex-col items-center gap-6 p-6 sm:flex-row">
        <Avatar value={player.avatar} size={112} />
        <div className="text-center sm:text-left">
          <p className="kicker">{isMe ? t("kickerMe") : t("kickerOther")}</p>
          <h1 className="headline mt-1 text-4xl">{player.nickname}</h1>
          <p className="font-display font-light text-gold">
            {title}
            {motto && <span className="text-muted"> — {motto}</span>}
          </p>
          <p className="mt-1 font-display text-xs uppercase tracking-widest text-muted">
            {t("since", {
              master: player.role === "master" ? t("masterTag") : "",
              date: fmtDateRome(player.createdAt),
              cards: usedCards > 0 ? t("cardsUsed", { n: usedCards }) : "",
            })}
          </p>
        </div>
        {mine && (
          <dl className="grid w-full grid-cols-2 gap-3 sm:ml-auto sm:w-auto" aria-label={season ? t("seasonNumbersAria", { name: season.name }) : undefined}>
            {season && <div className="col-span-2 font-mono font-semibold text-[11px] uppercase tracking-[0.1em] text-gold">{t("seasonLabel", { name: season.name })}</div>}
            <Stat label={t("statReward")} value={fmtMoney(mine.rewards)} sub={rewardPos ? t("posInRanking", { pos: ord(rewardPos) }) : ""} gold />
            <Stat label={t("statPerf")} value={fmtPct(mine.cumReturn)} sub={perfPos ? t("posInRanking", { pos: ord(perfPos) }) : ""} className={tone(mine.cumReturn)} />
            <Stat label={t("statWins")} value={String(mine.wins)} sub={t("podiumsSub", { n: mine.podiums })} />
            <Stat label={t("statBest")} value={mine.bestRank ? ord(mine.bestRank) : "—"} sub={t("roundsSub", { n: mine.sessions })} />
          </dl>
        )}
      </section>

      {playerSeasons.length > 1 && (
        <nav className="panel flex flex-wrap items-center gap-2 px-5 py-3" aria-label={t("seasonsAria", { nick: player.nickname })}>
          <span className="kicker mr-1">{isMe ? t("mySeasons") : t("otherSeasons", { nick: player.nickname, n: playerSeasons.length })}</span>
          {playerSeasons.map((x) => (
            <Link
              key={`stagione-${x.id}`}
              href={`/giocatore/${encodeURIComponent(player.nickname)}?stagione=${x.id}`}
              aria-current={x.id === season?.id ? "true" : undefined}
              className={`rounded-full border px-3 py-1 text-sm ${x.id === season?.id ? "border-gold bg-gold/15 text-gold-bright" : "border-line text-muted hover:text-ivory"}`}
            >
              {x.mode === "arena" ? "🏟️ " : ""}
              {x.name}
            </Link>
          ))}
          <span className="text-xs text-muted">{t("seasonsNote")}</span>
        </nav>
      )}

      {shown && portfolio && portfolio.status !== "draft" && (
        <section className="panel p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <p className="kicker text-gain">
                {t("roundKicker", { n: shown.number })}
                {seasonTag}
              </p>
              <h2 className="headline mt-1 text-2xl">{portfolio.status === "penalty" ? t("penaltyTitle") : portfolio.name}</h2>
            </div>
            {perf && (
              <div className="text-right">
                <div className="font-display text-2xl font-semibold text-ivory">{fmtMoney(perf.value)}</div>
                <div className={`font-display font-semibold ${tone(perf.cumReturn)}`}>{t("inRound", { pct: fmtPct(perf.cumReturn) })}</div>
                {perf.provisional && <ProvisionalBadge info={perf.provisional} className="mt-1" />}
              </div>
            )}
          </div>
          {!visible ? (
            <p className="mt-3 text-muted">
              {arenaClans && sessionStarted(shown, today)
                ? t("arenaSecret", { clan: playerClan?.name ?? t("otherClan") })
                : t("secretUntil", { date: fmtDate(shown.startDate) })}
            </p>
          ) : (
            <>
              {portfolio.status === "live" && (
                <div className="mt-4">
                  <ValueChart points={snaps} startValue={portfolio.startValue ?? 0} startDate={shown.entryDate} currency={currency} />
                </div>
              )}
              {perf?.virus && (
                <p className="mt-3 text-sm text-loss">{t("virus", { by: perf.virus.by ? t("virusBy", { nick: perf.virus.by }) : "", date: fmtDate(perf.virus.from, true) })}</p>
              )}
              {portfolio.items.length > 0 && (
                <>
                  <div className="mt-4 border border-line md:overflow-x-auto">
                    <table className={`data-table table-cards ${fxBase ? "cards-4" : "cards-3"} md:min-w-[480px]`}>
                      <thead>
                        <tr>
                          <th>{ts("colStock")}</th>
                          <th className="text-right">{ts("colWeight")}</th>
                          <th className="text-right" title={ts("d1Title")}>1D</th>
                          <th className="text-right" title={ts("sstdTitle")}>SSTD</th>
                          {fxBase && (
                            <th className="text-right" title={ts("fxTitle")}>
                              FXSTD
                            </th>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {(perf?.stocks ?? portfolio.items.map((i) => ({ symbol: i.symbol, weight: i.weight, soldOn: null, boughtOn: null }))).map((l) => {
                          // prima del 1° giorno di gara (`beforeStart`) i valori non ci sono ancora: solo le icone delle carte
                          const s = perf?.stocks.find((x) => x.symbol === l.symbol && x.boughtOn === l.boughtOn);
                          const values = s && !perf?.beforeStart ? s : null;
                          const info = infos.get(l.symbol);
                          // dato fermo della foto provvisoria: grigio con ⏸ finché la Borsa del titolo non apre
                          const stale = !!values?.stale;
                          const look = (v: number) => (stale ? STALE_CELL : tone(v));
                          const pre = stale ? `${STALE_ICON} ` : "";
                          return (
                            <tr key={`${l.symbol}-${l.boughtOn ?? "inizio"}`} className={`${l.soldOn ? "opacity-60" : ""}`}>
                              <td data-wide>
                                <div className="flex items-center gap-3">
                                  <StockLogo symbol={l.symbol} logoUrl={info?.logoUrl ?? null} size={30} />
                                  <div className="min-w-0">
                                    <div className={`font-display font-semibold text-ivory ${l.soldOn ? "line-through" : ""}`}>
                                      {l.symbol}
                                      {s && <CardMarks line={s} />}
                                    </div>
                                    <div className="truncate text-xs text-muted">
                                      {info?.name}
                                      {l.boughtOn && ts("boughtOn", { date: fmtDate(l.boughtOn, true) })}
                                      {l.soldOn && ts("soldOn", { date: fmtDate(l.soldOn, true) })}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td data-label={ts("colWeight")} className="num text-right text-muted">{f.fmtNumber(l.weight)}%</td>
                              <td data-label="1D" className={`num text-right ${values?.dayReturn != null ? look(values.dayReturn) : "text-muted"}`}>
                                {values?.dayReturn != null ? `${pre}${fmtPct(values.dayReturn)}` : "—"}
                              </td>
                              <td data-label="SSTD" className={`num text-right font-semibold ${values ? look(values.returnPct) : "text-muted"}`}>
                                {values ? `${pre}${fmtPct(values.returnPct)}` : "—"}
                                {values?.manual && <ManualMark />}
                                {values && <RealReturnNote line={values} />}
                              </td>
                              {fxBase && (
                                <td data-label="FXSTD" className={`num text-right ${values?.fxReturn != null ? look(values.fxReturn) : "text-muted"}`}>
                                  {values?.fxReturn != null && Math.abs(values.fxReturn) > 1e-12 ? `${pre}${fmtPct(values.fxReturn)}` : "—"}
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                      {perf?.cash && (
                        <CashRow cash={perf.cash} columns={fxBase ? ["weight", "day", "sstd", "skip"] : ["weight", "day", "sstd"]} showValues={!perf.beforeStart} currency={currency} />
                      )}
                      {perf?.option && shown && (
                        <OptionRows
                          option={perf.option}
                          columns={fxBase ? ["weight", "day", "sstd", "skip"] : ["weight", "day", "sstd"]}
                          total={{ cumReturn: perf.cumReturn, value: perf.value }}
                          expiry={shown.endDate}
                          showValues={!perf.beforeStart}
                          currency={currency}
                        />
                      )}
                    </table>
                  </div>
                  <StaleSummary count={perf && !perf.beforeStart ? perf.stocks.filter((x) => x.stale).length : 0} total={perf ? perf.stocks.filter((x) => !x.soldOn).length : 0} className="mt-3" />
                  <ReturnLegend className="mt-2" fxBase={fxBase} />
                </>
              )}
            </>
          )}
        </section>
      )}

      {rebalances && <RebalanceLog data={rebalances} owner={isMe ? null : player.nickname} fxBase={fxBase} />}

      {report && <SessionReport data={report} owner={isMe ? null : player.nickname} currency={currency} fxBase={fxBase} />}

      {seasonSeries && seasonPlayers.some((p) => p.userId === player.id) && (
        <section className="panel">
          <div className="band">
            <h2>{t("seasonChartTitle", { nick: player.nickname, season: season ? ` · «${season.name}»` : "" })}</h2>
          </div>
          <div className="p-4 sm:p-5">
            <p className="mb-4 text-sm text-muted">
              {t("seasonChartText", { cmp: isMe ? "" : t("cmpYours") })}
            </p>
            <RaceChart players={seasonPlayers} meId={me.id} initialSelected={[me.id, player.id]} markers={seasonSeries.markers} />
          </div>
        </section>
      )}

      <section className="panel" aria-label={t("trophiesAria")}>
        <div className="band">
          <h2>{t("trophiesTitle")}</h2>
          <div className="band-extra">
            <Link href="/albo-doro" className="font-display text-sm text-gold hover:underline">
            {t("hallLink")}
            </Link>
          </div>
        </div>
        <div className="p-4 sm:p-5">
          {palmares.length === 0 ? (
            <p className="mt-2 text-muted">{t("noTrophies")}</p>
          ) : (
            <>
              <div className="mt-4 flex flex-wrap gap-3">
                <Trophy icon="🏆" label={t("trophy.championReward")} n={palmares.filter((p) => p.rewardChampion).length} />
                <Trophy icon="📈" label={t("trophy.championPerf")} n={palmares.filter((p) => p.perfChampion).length} />
                <Trophy icon="🥇" label={t("trophy.roundsWon")} n={palmares.reduce((s, p) => s + p.wins, 0)} />
                <Trophy icon="🏅" label={t("trophy.podiums")} n={palmares.reduce((s, p) => s + p.podiums, 0)} />
                <Trophy icon="🐂" label={t("trophy.bull")} n={palmares.reduce((s, p) => s + p.dailyWins, 0)} />
                {palmares.some((p) => p.arena) && <Trophy icon="👑" label={t("trophy.arenaChampion")} n={palmares.filter((p) => p.arena?.champion).length} />}
              </div>
              <ul className="mt-4 space-y-2">
                {palmares.map((p) => (
                  <li key={p.season.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-line bg-bg/50 px-4 py-3">
                    <Link
                      href={p.season.id === season?.id ? "/classifiche?vista=reward" : `/classifiche?vista=reward&stagione=${p.season.id}`}
                      className="min-w-44 flex-1 font-display font-semibold text-ivory hover:underline"
                    >
                      {p.season.name}
                      {p.season.isTest && <span className="ml-2 text-xs font-normal text-muted">{t("test")}</span>}
                      {!p.finished && <span className="ml-2 text-xs font-normal text-gain">{t("running")}</span>}
                    </Link>
                    {p.arena ? (
                      <span className="text-sm text-ink/90">
                        {t.rich("arenaLine", {
                          champ: p.arena.champion ? t("arenaChamp") : "",
                          pos: ord(p.arena.pos),
                          players: p.arena.players,
                          b: (c) => <b className="text-ivory">{c}</b>,
                        })}{" "}
                        <span className={tone(p.cumReturn)}>{fmtPct(p.cumReturn)}</span>
                      </span>
                    ) : (
                      <>
                        <span className="text-sm text-ink/90">
                          {t.rich("rewardLine", {
                            icon: p.rewardChampion ? "🏆 " : "",
                            pos: ord(p.rewardPos),
                            players: p.players,
                            amount: fmtMoney(p.rewards),
                            b: (c) => <b className="text-gold-bright">{c}</b>,
                          })}
                        </span>
                        <span className="text-sm text-ink/90">
                          {t.rich("perfLine", { icon: p.perfChampion ? "📈 " : "", pos: ord(p.perfPos), players: p.players, b: (c) => <b className="text-ivory">{c}</b> })}{" "}
                          <span className={tone(p.cumReturn)}>{fmtPct(p.cumReturn)}</span>
                        </span>
                      </>
                    )}
                    <span className="text-xs text-muted">
                      {t("palmaresStats", { wins: p.wins, podiums: p.podiums, bulls: p.dailyWins, rounds: p.sessions })}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </section>

      {career && career.sessions > 0 && (
        <section className="panel" aria-label={t("careerAria")}>
          <div className="band">
            <h2>{t("careerTitle")}</h2>
            <div className="band-extra">
              <Link href="/albo-doro/giocatori" className="font-display text-sm text-gold hover:underline">
              {t("allPlayers")}
              </Link>
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <p className="mt-1 text-xs text-muted">{t("careerNote")}</p>
            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label={t("cs.seasonsRounds")} value={`${career.seasons} · ${career.sessions}`} />
              <Stat label={t("cs.avgPlace")} value={t("cs.topPct", { pct: Math.round((career.avgRankShare ?? 0) * 100) })} sub={career.bestRank ? t("cs.bestPos", { pos: ord(career.bestRank) }) : undefined} />
              <Stat label={t("cs.avgPerf")} value={fmtPct(career.avgSessionReturn ?? 0)} className={tone(career.avgSessionReturn ?? 0)} sub={t("cs.perRound")} />
              <Stat label={t("cs.aboveFund")} value={career.fundSessions ? t("cs.beatOf", { beat: career.beatFund, total: career.fundSessions }) : "—"} sub={t("cs.roundsWord")} />
              {career.bestSession && (
                <Stat label={t("cs.bestRound")} value={fmtPct(career.bestSession.returnPct)} className={tone(career.bestSession.returnPct)} sub={t("cs.roundN", { n: career.bestSession.sessionNumber })} />
              )}
              {career.worstSession && (
                <Stat label={t("cs.worstRound")} value={fmtPct(career.worstSession.returnPct)} className={tone(career.worstSession.returnPct)} sub={t("cs.roundN", { n: career.worstSession.sessionNumber })} />
              )}
              {career.bestDay && <Stat label={t("cs.bestDay")} value={fmtPct(career.bestDay.dailyReturn)} className={tone(career.bestDay.dailyReturn)} sub={fmtDate(career.bestDay.date, true)} />}
              {career.worstDay && <Stat label={t("cs.worstDay")} value={fmtPct(career.worstDay.dailyReturn)} className={tone(career.worstDay.dailyReturn)} sub={fmtDate(career.worstDay.date, true)} />}
              <Stat label={t("cs.volatility")} value={career.volatility == null ? "—" : fmtPct(career.volatility).replace("+", "")} sub={t("cs.volSub")} />
              <Stat label={t("cs.maxDD")} value={career.maxDrawdown == null ? "—" : fmtPct(career.maxDrawdown)} className={tone(career.maxDrawdown ?? 0)} sub={t("cs.ddSub")} />
              <Stat
                label={t("cs.totalPrizes")}
                value={Object.keys(career.rewards).length ? Object.entries(career.rewards).map(([cur, v]) => f.moneyFmt(cur as "USD" | "EUR")(v)).join(" · ") : "—"}
                gold
              />
              <Stat
                label={t("cs.titles")}
                value={`${career.championReward + career.championPerformance + career.arenaChampion}`}
                sub={`🏆 ${career.championReward} · 📈 ${career.championPerformance}${career.arenaChampion ? t("cs.titlesArena", { n: career.arenaChampion }) : ""}`}
                gold
              />
            </dl>
          </div>
        </section>
      )}

      <section className="panel">
        <div className="band">
          <h2>{t("historyTitle", { season: season ? ` · «${season.name}»` : "" })}</h2>
        </div>
        <div className="p-4 sm:p-5">
          {history.length === 0 ? (
            <p className="mt-2 text-muted">{t("noHistory")}</p>
          ) : (
            <div className="border border-line md:overflow-x-auto">
              <table className="data-table table-cards cards-3 md:min-w-[820px]">
                <thead>
                  <tr>
                    <th>{t("h.round")}</th>
                    <th>{t("h.portfolio")}</th>
                    <th className="text-right">{t("h.position")}</th>
                    <th className="text-right">{t("h.noCards")}</th>
                    <th className="text-right">{t("h.cardEffect")}</th>
                    <th className="text-right">{t("h.final")}</th>
                    <th className="text-right">{t("h.placementPrize")}</th>
                    <th className="text-right">{t("h.bull")}</th>
                    <th className="text-right">{t("h.total")}</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map(({ r, number, name }) => (
                    <tr key={number}>
                      <td data-wide className="font-display">#{number}</td>
                      <td data-label={t("h.portfolio")} className="text-ink/85">{name}</td>
                      <td data-label={t("h.position")} className="text-right font-display">{["🥇", "🥈", "🥉"][r.rank - 1] && r.reward > 0 ? ["🥇", "🥈", "🥉"][r.rank - 1] : ord(r.rank)}</td>
                      {(() => {
                        const raw = r.rawEndValue != null ? r.rawEndValue / r.startValue - 1 : r.returnPct;
                        const eff = r.returnPct - raw;
                        return (
                          <>
                            <td data-label={t("h.noCards")} className={`num text-right ${tone(raw)}`}>{fmtPct(raw)}</td>
                            <td data-label={t("h.cardEffect")} className={`num text-right ${tone(eff)}`}>{Math.abs(eff) > 1e-9 ? fmtPct(eff) : "—"}</td>
                          </>
                        );
                      })()}
                      <td data-label={t("h.final")} className={`num text-right font-semibold ${tone(r.returnPct)}`}>{fmtPct(r.returnPct)}</td>
                      <td data-label={t("h.placementPrize")} className="num text-right text-gold">{r.reward > 0 ? fmtMoney(r.reward) : "—"}</td>
                      <td data-label={t("h.bull")} className="num text-right text-gold">{r.dailyReward > 0 ? fmtMoney(r.dailyReward) : "—"}</td>
                      <td data-label={t("h.total")} className="num text-right font-semibold text-gold-bright">{r.reward + r.dailyReward > 0 ? fmtMoney(r.reward + r.dailyReward) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value, sub, gold, className = "" }: { label: string; value: string; sub?: string; gold?: boolean; className?: string }) {
  return (
    <div className="rounded-lg border border-line bg-bg/50 px-3 py-2 text-left">
      <dt className="font-mono font-semibold text-[10px] uppercase tracking-[0.1em] text-muted">{label}</dt>
      <dd className={`font-display text-lg font-semibold ${gold ? "text-gold-bright" : "text-ivory"} ${className}`}>{value}</dd>
      {sub && <dd className="text-[11px] text-muted">{sub}</dd>}
    </div>
  );
}

function Trophy({ icon, label, n }: { icon: string; label: string; n: number }) {
  return (
    <div className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${n > 0 ? "border-gold/50 bg-gold/10" : "border-line opacity-60"}`}>
      <span className="text-2xl" aria-hidden>
        {icon}
      </span>
      <span>
        <span className="num block text-xl font-semibold text-ivory">{n}</span>
        <span className="block font-mono font-semibold text-[10px] uppercase tracking-[0.1em] text-muted">{label}</span>
      </span>
    </div>
  );
}

/** Stagioni aperte in cui il giocatore gioca: iscritto (stagioni con iscrizione) o con un portafoglio; senza iscrizione giocano tutti */
async function openSeasonsOf(db: Awaited<ReturnType<typeof getDb>>, userId: number, open: Season[]): Promise<Season[]> {
  if (!open.length) return [];
  const ids = open.map((x) => x.id);
  const [entries, portfolios] = await Promise.all([
    db
      .select({ seasonId: schema.seasonEntries.seasonId })
      .from(schema.seasonEntries)
      .where(and(eq(schema.seasonEntries.userId, userId), inArray(schema.seasonEntries.seasonId, ids))),
    db
      .selectDistinct({ seasonId: schema.sessions.seasonId })
      .from(schema.portfolios)
      .innerJoin(schema.sessions, eq(schema.sessions.id, schema.portfolios.sessionId))
      .where(and(eq(schema.portfolios.userId, userId), inArray(schema.sessions.seasonId, ids))),
  ]);
  const plays = new Set([...entries, ...portfolios].map((x) => x.seasonId));
  return open.filter((x) => !x.enrollment || plays.has(x.id));
}
