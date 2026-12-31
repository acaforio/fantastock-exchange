import Link from "@/components/Link";
import { PageHeader } from "@/components/ui";
import { requireUser, type CurrentUser } from "@/lib/auth";
import { SeasonTabs } from "@/components/SeasonTabs";
import { getGameContext, getSeasonContext, sessionStarted } from "@/lib/game-context";
import { getDailyWinners, getSeasonSeries, getSeasonStandings, getSessionSeries, getSessionStandings, getStockStandings, sortByPerformance, sortByReward } from "@/lib/standings";
import { getSeasonById } from "@/lib/archive";
import { SessionAccounting } from "@/components/SessionAccounting";
import { getFormat, getLocale, getTranslations } from "@/i18n/server";
import { moneyCurrency } from "@/lib/fx";
import { Podium } from "@/components/Podium";
import { LeaderboardTable } from "@/components/LeaderboardTable";
import { RaceChart, type RacePlayer } from "@/components/charts/RaceChart";
import { Avatar } from "@/components/Avatar";
import { StockLogo } from "@/components/StockLogo";
import { CardIcon } from "@/components/CardIcon";
import { ReturnLegend } from "@/components/ReturnLegend";
import { ProvisionalBadge } from "@/components/ProvisionalBadge";
import { getLiveInfo } from "@/lib/live";
import { ArenaRankings } from "./ArenaRankings";
import { getBenchmarkSeasonRows, getBenchmarkSeries, getBenchmarkSessionRows, getFactorIssues } from "@/lib/benchmark-standings";
import { BenchmarkName, BenchmarkTag, mergeBenchmarks } from "@/components/LeaderboardTable";
import { FundIcon, FundPanel } from "@/components/FundPanel";
import { fundCurrentFromRows, fundHref, fundName, fundSessionFromSeries, getFundComposition, getFundSeason } from "@/lib/fund";
import { fundBeats } from "@/lib/fund-math";
import { FactorIssuesNote } from "@/components/FactorIssuesNote";
import { FactorTeamToggle } from "@/components/FactorTeamToggle";
import { I18nProvider } from "@/i18n/provider";

const VIEWS = [
  { id: "sessione", label: "viewSession" },
  { id: "reward", label: "viewReward" },
  { id: "performance", label: "viewPerformance" },
  { id: "azioni", label: "viewStocks" },
] as const;
type View = (typeof VIEWS)[number]["id"];

const tone = (v: number) => (v > 0 ? "text-gain" : v < 0 ? "text-loss" : "text-ink");

export default async function RankingsPage(props: PageProps<"/classifiche">) {
  const user = await requireUser();
  // schede delle stagioni aperte (una stagione dell'archivio, con ?stagione=ID, non ha la scheda evidenziata)
  return (
    <div className="space-y-6">
      <SeasonTabs user={user} path="/classifiche" />
      <I18nProvider namespaces={["factorTeam"]}>
        <RankingsBody props={props} user={user} />
      </I18nProvider>
    </div>
  );
}

async function RankingsBody({ props, user }: { props: PageProps<"/classifiche">; user: CurrentUser }) {
  const [sp, t, tc, tp, f, locale] = await Promise.all([
    props.searchParams,
    getTranslations("rankings"),
    getTranslations("common"),
    getTranslations("provisional"),
    getFormat(),
    getLocale(),
  ]);
  const { fmtDate, fmtPct } = f;
  const view: View = (VIEWS.find((v) => v.id === sp.vista)?.id ?? "sessione") as View;
  // ?stagione=ID: classifiche di un'altra stagione (Albo d'oro, o un'altra stagione aperta in parallelo);
  // «archivio» = stagione conclusa, senza parti "live"
  const asked = sp.stagione ? await getSeasonById(Number(sp.stagione)) : null;
  const ctx = asked ? await getSeasonContext(asked) : await getGameContext();
  const other = !!asked && asked.id !== (await getGameContext()).season?.id;
  const archive = other && asked.status === "finished";
  const season = ctx.season;
  const sessions = ctx.sessions;
  const state = archive ? null : ctx.state;
  // sessione in gara (o finita e in attesa dei risultati ufficiali): conta nella stagione con i valori del giorno
  const racing = archive ? null : ctx.racing;
  const focus = archive ? (sessions.filter((s) => s.status === "closed").at(-1) ?? null) : ctx.focus;
  const { upTo } = ctx;

  if (!season) {
    return (
      <section className="panel p-8 text-center">
        <h1 className="headline text-3xl">{t("title")}</h1>
        <p className="mt-2 text-muted">{t("noSeason")}</p>
      </section>
    );
  }

  // Take Profit Arena: classifiche dei Fondi dei Clan e dei giocatori (niente vista «Azioni», scelta dell'utente)
  if (season.mode === "arena") {
    const arenaLive = archive ? null : await getLiveInfo(season.id);
    return (
      <ArenaRankings season={season} sessions={sessions} upTo={upTo} live={arenaLive} userId={user.id} view={typeof sp.vista === "string" ? sp.vista : undefined} extraQuery={other ? `&stagione=${season.id}` : ""} />
    );
  }

  // importi nella valuta della stagione (euro con l'effetto cambio in base EUR)
  const currency = moneyCurrency(season);
  const fmtMoney = f.moneyFmt(currency);
  const fxBase = season.fxEnabled ? currency : null;

  // sessione scelta (?sessione=N), altrimenti quella in gara o l'ultima chiusa
  const playable = sessions.filter((s) => s.status !== "upcoming");
  const chosen = playable.find((s) => String(s.number) === sp.sessione) ?? focus ?? playable.at(-1) ?? null;
  const closed = chosen?.status === "closed";
  // foto provvisoria dei prezzi (solo per la stagione in corso)
  const liveInfo = archive ? null : await getLiveInfo(season.id);
  const opts = { live: !archive };
  const rows = chosen ? await getSessionStandings(season, chosen, upTo, opts) : [];
  const live = racing ? (racing.id === chosen?.id ? rows : await getSessionStandings(season, racing, upTo, opts)) : [];
  const href = (v: View, n?: number) => `/classifiche?vista=${v}${n ? `&sessione=${n}` : ""}${other ? `&stagione=${season.id}` : ""}`;

  return (
    <div className="space-y-4">
      {archive && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-gold/60 bg-tint-warn px-4 py-3">
          <span className="text-ink/90">
            {t.rich("archive", {
              state: season.status === "finished" ? t("stateFinished") : t("statePast"),
              until: sessions.at(-1) ? t("until", { date: fmtDate(sessions.at(-1)!.endDate, true) }) : "",
              b: (c) => <b className="text-gold-bright">{c}</b>,
            })}
          </span>
          <span className="flex gap-4 font-display text-sm">
            <Link href="/albo-doro" className="text-gold hover:underline">
              {t("backHall")}
            </Link>
            <Link href="/classifiche" className="text-cyan hover:underline">
              {t("currentSeason")}
            </Link>
          </span>
        </div>
      )}
      <PageHeader
        kicker={season.name}
        title={t("title")}
        actions={
          <nav className="grid w-full grid-cols-2 gap-1 sm:flex sm:w-auto sm:flex-wrap" aria-label={t("viewsAria")}>
            {VIEWS.map((v) => (
              <Link
                key={v.id}
                href={href(v.id, v.id === "sessione" || v.id === "azioni" ? chosen?.number : undefined)}
                aria-current={v.id === view ? "page" : undefined}
                className={`flex min-h-10 items-center justify-center border px-3 py-1.5 text-center font-mono text-[11px] font-semibold uppercase tracking-[0.08em] sm:min-h-8 ${
                  v.id === view ? "border-gold bg-gold text-bg" : "border-line bg-panel text-ink hover:border-gold"
                }`}
              >
                {t(v.label)}
              </Link>
            ))}
          </nav>
        }
      />

      {(view === "sessione" || view === "azioni") && playable.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-amber">{t("roundLabel")}</span>
          {playable.map((s) => (
            <Link
              key={s.id}
              href={href(view, s.number)}
              className={`grid min-h-8 min-w-8 place-items-center border px-2 font-mono text-sm ${s.id === chosen?.id ? "border-gold bg-gold text-bg" : "border-line bg-panel text-ink hover:border-gold"}`}
            >
              {s.number}
              {s.id === state?.current?.id && " ●"}
            </Link>
          ))}
        </div>
      )}

      {view === "sessione" && <SessionView />}
      {view === "reward" && <SeasonView kind="reward" />}
      {view === "performance" && <SeasonView kind="performance" />}
      {view === "azioni" && <StocksView />}
    </div>
  );

  // Grafici della gara all'apertura: tu + i primi 4 degli altri in classifica (il Master, che non gioca, vede i primi 5)
  function raceDefault(ranked: number[]) {
    if (!ranked.includes(user.id)) return ranked.slice(0, 5);
    return [user.id, ...ranked.filter((id) => id !== user.id).slice(0, 4)];
  }

  async function SessionView() {
    if (!chosen || rows.length === 0) {
      return <Empty text={t("emptySession")} />;
    }
    const [{ portfolios, snaps, liveDate }, benchRows, benchSeries, fundTop, issues] = await Promise.all([
      getSessionSeries(chosen, upTo, liveInfo),
      getBenchmarkSessionRows(season!, chosen, upTo, opts),
      getBenchmarkSeries(season!, upTo, { session: chosen, live: opts.live }),
      archive || sessionStarted(chosen, ctx.today) ? getFundComposition(chosen.id, season!.initialCapital) : [],
      getFactorIssues(season!, sessions),
    ]);
    // Fondo della stagione in questa sessione: somma dei portafogli in gara, senza carte (dagli stessi valori giornalieri)
    const fund = fundSessionFromSeries(portfolios, snaps, season!.initialCapital, liveDate);
    const fundLast = fund.points.at(-1);
    const players: RacePlayer[] = portfolios
      .map(({ p, nickname }) => ({
        userId: p.userId,
        nickname,
        // tutti partono da 0% il giorno dell'acquisto (anche col solo primo giorno, provvisorio, il grafico ha una linea)
        points: [{ date: chosen!.entryDate, cum: 0 }, ...snaps.filter((s) => s.portfolioId === p.id).map((s) => ({ date: s.date, cum: s.cumReturn }))],
      }))
      .sort((a, b) => (rows.findIndex((r) => r.userId === a.userId) - rows.findIndex((r) => r.userId === b.userId)));
    const date = rows[0]?.date;
    return (
      <>
        <section className="panel">
          <div className="band">
            <h2>{closed ? t("sessionFinal", { n: chosen!.number }) : t("sessionLive", { n: chosen!.number })}</h2>
            <span className="font-mono text-[11px] font-normal normal-case tracking-normal text-muted">
              {fmtDate(chosen!.startDate, true)} → {fmtDate(chosen!.endDate, true)}
              {date && !closed && !rows[0]?.provisional && t("updatedAt", { date: fmtDate(date, true) })}
            </span>
          </div>
          <div className="p-4 sm:p-5">
          {rows[0]?.provisional && liveInfo && (
            <div className="mb-5 flex flex-wrap items-center gap-2">
              <ProvisionalBadge info={liveInfo} />
              <span className="text-xs text-muted">{tp("note")}</span>
            </div>
          )}
          {date ? (
            <Podium entries={rows.filter((r) => r.status === "live").slice(0, 3)} highlightUserId={user.id} currency={currency} />
          ) : (
            <p className="text-center text-muted">{t("boughtWaiting")}</p>
          )}
          </div>
        </section>
        <FactorIssuesNote issues={issues} seasonId={season!.id} capital={fmtMoney(season!.initialCapital)} />
        <FactorTeamToggle count={benchRows.filter((b) => b.date && b.factorKey).length}>
          <LeaderboardTable rows={rows} meId={user.id} closed={closed} benchmarks={benchRows.filter((b) => b.date)} currency={currency} />
        </FactorTeamToggle>
        {fundLast && (
          <FundPanel
            currency={currency}
            name={fundName(season!, locale)}
            href={fundHref(season!, chosen!.number)}
            scope={t("fundScopeRound", { n: chosen!.number })}
            cumReturn={fundLast.cumReturn}
            value={fundLast.value}
            startValue={fund.start}
            dailyReturn={fundLast.dailyReturn}
            beats={fundBeats(fundLast.cumReturn, rows.map((r) => r.cumReturn))}
            of={rows.length}
            top={fundTop}
            caption={closed ? t("fundCaptionEnd") : fundLast.provisional ? t("fundCaptionProv") : t("fundCaptionAt", { date: fmtDate(fundLast.date, true) })}
          />
        )}
        <SessionAccounting rows={rows} daily={await getDailyWinners(season!, chosen!, upTo)} closed={closed} meId={user.id} currency={currency} />
        <section className="panel">
          <div className="band">
            <h2>{t("raceDaily")}</h2>
          </div>
          <div className="p-4">
          <p className="mb-4 text-sm text-muted">
            {t("raceDailyText")}
            {liveDate && t("lastProvisional")}
          </p>
          <RaceChart
            players={players}
            meId={user.id}
            initialSelected={raceDefault(players.map((p) => p.userId))}
            benchmarks={benchSeries}
            fund={fund.points.length ? { id: 0, name: fundName(season!, locale), points: [{ date: chosen!.entryDate, cum: 0 }, ...fund.points.map((p) => ({ date: p.date, cum: p.cumReturn }))] } : null}
          />
          </div>
        </section>
      </>
    );
  }

  async function SeasonView({ kind }: { kind: "reward" | "performance" }) {
    const standings = await getSeasonStandings(season!, sessions, live, racing?.id ?? null);
    if (!standings.length) return <Empty text={t("emptySeason")} />;
    const sorted = kind === "reward" ? sortByReward(standings) : sortByPerformance(standings);
    const finished = season!.status === "finished";
    const seasonUpTo = archive ? (sessions.at(-1)?.endDate ?? upTo) : upTo;
    // Fondo della stagione: ultima sessione partita (composizione) e sessione in corso (valori senza carte)
    // composizione visibile solo per le sessioni partite (come i portafogli degli altri)
    const lastPlayed = playable.filter((s) => archive || sessionStarted(s, ctx.today)).at(-1) ?? null;
    const fundCurrent = racing ? fundCurrentFromRows(racing, live) : null;
    const provisional = !!liveInfo && standings.some((r) => r.provisional);
    const [series, benchRows, benchSeries, fundSeason, fundTop, issues] = await Promise.all([
      kind === "performance" ? getSeasonSeries(season!, sessions, upTo, liveInfo) : null,
      kind === "performance" ? getBenchmarkSeasonRows(season!, seasonUpTo, { live: !archive }) : [],
      kind === "performance" ? getBenchmarkSeries(season!, seasonUpTo, { live: !archive }) : [],
      kind === "performance" ? getFundSeason(season!, sessions, fundCurrent) : null,
      kind === "performance" && lastPlayed ? getFundComposition(lastPlayed.id, season!.initialCapital) : [],
      kind === "performance" ? getFactorIssues(season!, sessions) : [],
    ]);
    return (
      <>
      {series && series.players.length > 0 && (
        <section className="panel">
          <div className="band">
            <h2>{t("seasonDaily")}</h2>
          </div>
          <div className="p-4">
          <p className="mb-4 text-sm text-muted">
            {t("seasonDailyText")}
            {provisional && t("lastProvisional")}
          </p>
          <RaceChart
            players={sorted.map((r) => series.players.find((p) => p.userId === r.userId)).filter((p): p is RacePlayer => !!p)}
            meId={user.id}
            initialSelected={raceDefault(sorted.map((r) => r.userId))}
            markers={series.markers}
            benchmarks={benchSeries}
            fund={series.fund.length > 1 ? { id: 0, name: fundName(season!, locale), points: series.fund } : null}
          />
          </div>
        </section>
      )}
      <section className="panel">
        <div className="band">
          <h2>{kind === "reward" ? t("rewardTitle") : t("perfTitle")}</h2>
        </div>
        <div className="p-4">
        <p className="mb-4 text-sm text-muted">
          {kind === "reward" ? t("rewardText") : t("perfText")}
          {finished && t("finishedNote")}
        </p>
        {provisional && liveInfo && (
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <ProvisionalBadge info={liveInfo} />
            <span className="text-xs text-muted">
              {kind === "reward" ? t("rewardProvNote") : tp("note")}
            </span>
          </div>
        )}
        {issues.length > 0 && (
          <div className="mb-4">
            <FactorIssuesNote issues={issues} seasonId={season!.id} capital={fmtMoney(season!.initialCapital)} />
          </div>
        )}
        <FactorTeamToggle count={benchRows.filter((b) => b.date && b.factorKey).length}>
        <div className="border border-line md:overflow-x-auto">
          <table className="data-table table-cards md:min-w-[760px]">
            <thead>
              <tr>
                <th className="w-14">{t("colPos")}</th>
                <th>{t("colPlayer")}</th>
                {kind === "reward" ? (
                  <>
                    <th className="text-right">{t("colTotalPrizes")}</th>
                    <th className="text-right">{t("colPlacement")}</th>
                    <th className="text-right">{t("colBull")}</th>
                    <th className="text-right">{t("colPerformance")}</th>
                  </>
                ) : (
                  <>
                    <th className="text-right">{t("colFinal")}</th>
                    <th className="text-right">{t("colNoCards")}</th>
                    <th className="text-right">{t("colCardEffect")}</th>
                    <th className="text-right">{t("colValue")}</th>
                  </>
                )}
                <th className="text-right">{t("colWinsPodiums")}</th>
              </tr>
            </thead>
            <tbody>
              {mergeBenchmarks(sorted, kind === "performance" ? benchRows.filter((b) => b.date) : []).map((entry) => {
                if (entry.kind === "benchmark") {
                  const b = entry.b;
                  return (
                    <tr key={`b-${b.id}`} data-factor-row={b.factorKey ?? undefined} className="bg-ivory/[0.03] outline-1 -outline-offset-1 outline-dashed outline-ivory/25" aria-label={t("benchAria", { name: b.name })}>
                      <td className="text-center font-mono text-muted">·</td>
                      <td data-wide>
                        <BenchmarkName b={b} />
                      </td>
                      <td data-label={t("colFinal")} className={`num text-right text-base font-semibold italic ${tone(b.cumReturn)}`}>{fmtPct(b.cumReturn)}</td>
                      <td data-label={t("colNoCards")} className={`num text-right italic ${tone(b.cumReturn)}`}>{fmtPct(b.cumReturn)}</td>
                      <td data-label={t("colCardEffect")} className="num text-right text-muted">—</td>
                      <td data-label={t("colValue")} className="num text-right text-ink/80">{fmtMoney(b.value)}</td>
                      <td className="text-right">
                        <BenchmarkTag />
                      </td>
                    </tr>
                  );
                }
                const r = entry.row;
                const i = sorted.indexOf(r);
                const me = r.userId === user.id;
                return (
                  <tr key={r.userId} data-me={me ? "" : undefined}>
                    <td className="num text-lg font-semibold text-ivory">{["🥇", "🥈", "🥉"][i] ?? tc("ordinal", { n: i + 1 })}</td>
                    <td>
                      <Link href={`/giocatore/${encodeURIComponent(r.nickname)}`} className="group flex items-center gap-3">
                        <Avatar value={r.avatar} size={34} />
                        <span className={`font-semibold group-hover:underline ${me ? "text-gold-bright" : "text-ivory"}`}>
                          {r.nickname}
                          {me && ` (${tc("you")})`}
                        </span>
                      </Link>
                    </td>
                    {kind === "reward" ? (
                      <>
                        <td data-label={t("colTotalPrizes")} className="num text-right text-base font-semibold text-gold-bright">{fmtMoney(r.rewards)}</td>
                        <td data-label={t("colPlacement")} className="num text-right text-gold">{fmtMoney(r.rankRewards)}</td>
                        <td data-label={t("colBull")} className="num text-right text-gold">{fmtMoney(r.dailyRewards)}</td>
                        <td data-label={t("colPerformance")} className={`num text-right ${tone(r.cumReturn)}`}>{fmtPct(r.cumReturn)}</td>
                      </>
                    ) : (
                      <>
                        <td data-label={t("colFinal")} className={`num text-right text-base font-semibold ${tone(r.cumReturn)}`}>{fmtPct(r.cumReturn)}</td>
                        <td data-label={t("colNoCards")} className={`num text-right ${tone(r.rawCumReturn)}`}>{fmtPct(r.rawCumReturn)}</td>
                        <td data-label={t("colCardEffect")} className={`num text-right ${tone(r.cardEffect)}`}>{Math.abs(r.cardEffect) > 1e-9 ? fmtPct(r.cardEffect) : "—"}</td>
                        <td data-label={t("colValue")} className="num text-right text-ink">{fmtMoney(r.value)}</td>
                      </>
                    )}
                    <td data-label={t("colWinsPodiums")} className="num text-right text-muted">
                      {r.wins} · {r.podiums}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </FactorTeamToggle>
        {kind === "reward" && (
          <p className="mt-3 text-sm text-muted">
            <FundIcon />{" "}
            {t.rich("fundNoPrizes", {
              name: fundName(season!, locale),
              b: (c) => <b className="text-ivory">{c}</b>,
              link: (c) => (
                <Link href={href("performance")} className="text-gold hover:underline">
                  {c}
                </Link>
              ),
            })}
          </p>
        )}
        </div>
      </section>
      {fundSeason && (
        <FundPanel
          currency={currency}
          name={fundName(season!, locale)}
          href={fundHref(season!)}
          scope={finished ? t("fundScopeFinished") : t("fundScopeSeason")}
          cumReturn={fundSeason.cumReturn}
          value={fundSeason.value}
          startValue={fundSeason.startCapital}
          beats={fundBeats(fundSeason.cumReturn, sorted.map((r) => r.cumReturn))}
          of={sorted.length}
          top={fundTop}
          caption={t("fundSeasonCaption", { count: fundSeason.sessions.length, prov: provisional ? t("provSuffix") : "" })}
        />
      )}
      </>
    );
  }

  async function StocksView() {
    if (!chosen) return <Empty text={t("emptyStocks")} />;
    const stocks = await getStockStandings(chosen, upTo, ctx.extra, season!);
    if (!stocks.length) return <Empty text={t("noStocks")} />;
    // tra l'acquisto e il 1° giorno di gara chi possiede cosa resta segreto (come i portafogli degli altri)
    const secret = !archive && !sessionStarted(chosen, ctx.today);
    const ts = await getTranslations("stockTable");
    const best = stocks[0];
    const worst = stocks.at(-1)!;
    return (
      <section className="panel">
        <div className="band">
          <h2>{t("stocksTitle", { n: chosen.number })}</h2>
        </div>
        <div className="p-4">
        <p className="mb-4 text-sm text-muted">
          {t.rich("stocksText", {
            until: closed ? t("untilEnd") : t("untilLast"),
            how: fxBase ? t("howFx", { cur: fxBase === "EUR" ? t("euro") : t("dollars") }) : t("howLocal"),
            when: closed ? t("whenEnd") : t("whenToday"),
            jolly: () => <CardIcon type="jolly" />,
            para: () => <CardIcon type="paracadute" />,
          })}
        </p>
        <div className="overflow-hidden border border-line">
          <div className="hidden items-center gap-3 bg-panel-2 px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-muted sm:flex">
            <span className="w-8">#</span>
            <span className="flex-1">{t("colStock")}</span>
            <span className="w-20 text-right" title={ts("d1Title")}>
              1D
            </span>
            <span className="w-24 text-right" title={ts("sstdTitle")}>
              SSTD
            </span>
            {fxBase && (
              <span className="w-20 text-right" title={t("fxTitleSstd")}>
                FXSTD
              </span>
            )}
          </div>
          <ul className="divide-y divide-line border-line sm:border-t">
            {stocks.map((s, i) => {
              const isBest = Math.abs(s.returnPct - best.returnPct) < 1e-12;
              const isWorst = stocks.length > 1 && Math.abs(s.returnPct - worst.returnPct) < 1e-12;
              return (
                <li key={s.symbol} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${isBest ? "bg-tint-gain" : isWorst ? "bg-loss/10" : ""}`}>
                  <span className="num w-8 font-semibold text-muted">{i + 1}</span>
                  <StockLogo symbol={s.symbol} logoUrl={s.logoUrl} size={34} />
                  <div className="min-w-40 flex-1">
                    <div className="font-display font-semibold text-ivory">
                      {s.symbol} {isBest && <CardIcon type="jolly" size={20} />} {isWorst && <CardIcon type="paracadute" size={20} />}
                    </div>
                    <div className="truncate text-xs text-muted">{s.name}</div>
                  </div>
                  <div className="text-sm text-muted">
                    {t("holders", { count: s.holders.length })}
                    {secret ? t("holdersSecret") : `: ${s.holders.map((h) => h.nickname).join(", ")}`}
                  </div>
                  <div className="flex items-baseline gap-3">
                    <div className={`num w-20 text-right text-sm ${s.dayReturn != null ? tone(s.dayReturn) : "text-muted"}`}>
                      <span className="mr-1 font-mono font-semibold text-[10px] uppercase tracking-[0.1em] text-muted sm:hidden">1D</span>
                      {s.dayReturn != null ? fmtPct(s.dayReturn) : "—"}
                    </div>
                    <div className={`num w-24 text-right text-base font-semibold ${tone(s.returnPct)}`}>
                      <span className="mr-1 font-mono text-[10px] font-normal uppercase tracking-[0.1em] text-muted sm:hidden">SSTD</span>
                      {fmtPct(s.returnPct)}
                    </div>
                    {fxBase && (
                      <div className={`num w-20 text-right text-sm ${s.fxReturn != null ? tone(s.fxReturn) : "text-muted"}`}>
                        <span className="mr-1 font-mono font-semibold text-[10px] uppercase tracking-[0.1em] text-muted sm:hidden">FXSTD</span>
                        {s.fxReturn != null && Math.abs(s.fxReturn) > 1e-12 ? fmtPct(s.fxReturn) : "—"}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
        <ReturnLegend withCards={false} className="mt-2" fxBase={fxBase} />
        </div>
      </section>
    );
  }
}

function Empty({ text }: { text: string }) {
  return (
    <section className="panel p-8 text-center">
      <p className="text-muted">{text}</p>
    </section>
  );
}
