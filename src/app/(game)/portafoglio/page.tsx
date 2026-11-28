import Link from "@/components/Link";
import { requireUser, type CurrentUser } from "@/lib/auth";
import { getGameContext } from "@/lib/game-context";
import { SeasonEntryButton } from "@/components/SeasonEntryButton";
import { SeasonTabs } from "@/components/SeasonTabs";
import { ArenaRosterTable } from "@/components/ArenaRosterTable";
import { RadioPeek } from "../clan/RadioPeek";
import { ArenaHint } from "@/components/ArenaHint";
import { boughtSession, rebalanceOpensAt, seasonState } from "@/lib/season-state";
import { estimateCapital, getPerformance, getPortfolio, getValuePoints, referencePortfolio } from "@/lib/portfolio";
import { colpoSymbols, getMyCardsForPage } from "@/lib/cards";
import { isOptionCard, optionDeadline } from "@/lib/cards-catalog";
import { cardName } from "@/lib/card-texts";
import { lastCompletedTradingDay } from "@/lib/engine/engine";
import { getExtraClosedDays } from "@/lib/settings";
import { getStockInfos } from "@/lib/stocks";
import { exchangeSchedule, romeDayAt } from "@/lib/fair-timing";
import { tradingDaysBetween } from "@/lib/calendar";
import { PortfolioEditor } from "./PortfolioEditor";
import { LivePortfolio } from "./LivePortfolio";
import { MasterNotPlaying } from "@/components/MasterNotPlaying";
import { RebalanceLog } from "@/components/RebalanceLog";
import { getRebalanceLog } from "@/lib/rebalance";
import { exchangeOf } from "@/lib/exchanges";
import { moneyCurrency } from "@/lib/fx";
import { PageHeader, Panel } from "@/components/ui";
import { I18nProvider } from "@/i18n/provider";
import { getFormat, getLocale, getTranslations } from "@/i18n/server";

export default async function PortfolioPage() {
  const user = await requireUser();
  if (user.role === "master") return <MasterNotPlaying title={(await getTranslations("portfolio"))("title")} />;
  // schede delle stagioni aperte: si sceglie a quale portafoglio lavorare
  return (
    <div className="space-y-4">
      <SeasonTabs user={user} path="/portafoglio" />
      {/* frasi per i componenti del browser di questa pagina (editor del portafoglio) */}
      <I18nProvider namespaces={["portfolioRules", "editor", "exchangeClock"]}>
        <PortfolioBody user={user} />
      </I18nProvider>
    </div>
  );
}

async function PortfolioBody({ user }: { user: CurrentUser }) {
  // stagione scelta in alto (con una sola stagione: quella, come sempre)
  const [{ season, sessions, now, enrolled, state: ctxState }, t, f, locale] = await Promise.all([getGameContext(), getTranslations("portfolio"), getFormat(), getLocale()]);
  const { fmtDate, fmtDateTimeRome, fmtTimeRome, closeTimeRome } = f;

  if (!season) {
    return (
      <section className="panel p-8 text-center">
        <h1 className="headline text-3xl">{t("title")}</h1>
        <p className="mt-2 text-lg text-muted">{t("noSeason")}</p>
      </section>
    );
  }
  // Take Profit Arena: gioca solo chi è nella rosa di un clan (la sceglie il Leader)
  if (!enrolled && season.mode === "arena") {
    return (
      <div className="space-y-6">
        <ArenaRosterTable season={season} sessions={sessions} user={user} now={now} />
        <RadioPeek user={user} seasonId={season.id} />
        {/* un messaggio per caso: senza clan, clan in attesa, clan non iscritto, fuori dalla rosa, rosa chiusa */}
        <ArenaHint user={user} season={season} />
      </div>
    );
  }
  // non iscritto: con il ribilanciamento aperto può preparare il portafoglio (registrarlo vale come «Partecipo»)
  if (!enrolled && !ctxState?.rebalance) {
    const open = season.status !== "finished" && sessions.some((s) => s.status === "upcoming");
    return (
      <section className="panel p-8 text-center">
        <h1 className="headline text-3xl">{t("titleSeason", { season: season.name })}</h1>
        <p className="mt-2 text-lg text-muted">{open ? t("notPlayingOpen") : t("notPlayedClosed")}</p>
        {open && (
          <div className="mt-4 flex justify-center">
            <SeasonEntryButton seasonId={season.id} enrolled={false} name={season.name} />
          </div>
        )}
      </section>
    );
  }

  const state = seasonState(sessions, now, { fairTiming: season.fairTiming });
  // In gara oggi, oppure già comprato e in partenza (es. nel fine settimana tra due sessioni);
  // se quella di oggi non è ancora comprata (il motore aspetta per chiudere la precedente), la precedente
  const shown = boughtSession(state.current, sessions);
  const live = shown ? await getPortfolio(shown.id, user.id) : null;
  const extra = await getExtraClosedDays();
  const upTo = lastCompletedTradingDay(now, extra);
  const perf = live && live.status !== "draft" ? await getPerformance(live, upTo, { live: true, beforeStart: true }) : null;
  const points = live && live.status === "live" ? await getValuePoints(live, upTo, { live: true }) : [];
  // il proprio registro: dall'acquisto di ogni sessione (le bozze non compaiono mai)
  const rebalances = live && live.status !== "draft" ? await getRebalanceLog(user.id, season, sessions, upTo, extra, () => true) : null;
  const target = state.rebalance?.session ?? null;
  const draft = target ? await getPortfolio(target.id, user.id) : null;
  const reference = target ? await referencePortfolio(sessions, target, user.id) : null;
  const capital = await estimateCapital(season, reference);
  // Colpo di K.: azioni da tenere nel portafoglio della prossima sessione (quella in ribilanciamento, o la successiva a quella in gara)
  const nextSession = target ?? (shown ? (sessions.find((s) => s.number === shown.number + 1 && s.status === "upcoming") ?? null) : null);
  const colpi = nextSession ? await colpoSymbols(user.id, nextSession.id) : [];
  const locked = colpi.map((c) => ({ symbol: c.symbol, minWeight: (reference ?? live)?.items.find((i) => i.symbol === c.symbol)?.weight ?? 1 }));
  const nextRebalance = sessions.find((s) => rebalanceOpensAt(s, sessions, { fairTiming: season.fairTiming }) > now) ?? null;

  // Bozza iniziale: quella salvata, altrimenti una copia del portafoglio in gara
  const startFrom = draft?.items.length ? draft : reference;
  const symbols = [...new Set([...(startFrom?.items ?? []), ...(live?.items ?? []), ...(perf?.stocks ?? [])].map((i) => i.symbol))];
  const infos = await getStockInfos(symbols, { sparkline: true });
  // opzione (Airbag o Autostop) ancora da decidere per la sessione in gara
  const pendingCard = shown ? (await getMyCardsForPage(user.id, season.id, sessions, now, extra, season.fairTiming)).find((c) => isOptionCard(c.type) && c.phase === "ready" && c.usableSessionId === shown.id) : undefined;
  const optionPending = pendingCard && shown ? { name: cardName(pendingCard.type, locale), deadline: fmtDateTimeRome(optionDeadline(shown)) } : null;
  // «Prezzi senza vantaggio»: orari di blocco per Borsa e titoli già bloccati (riferimento = bozza registrata o copia)
  // (riferimento = bozza registrata o copia; «Orologio delle Borse» con tutte le Borse, anche per il primo portafoglio vuoto)
  const fair =
    season.fairTiming && target && state.rebalance
      ? (() => {
          const deadline = state.rebalance.deadline;
          const ref = draft?.items.length ? draft.items : (reference?.items ?? []);
          const schedule = exchangeSchedule(target.entryDate, locale);
          const closed = new Set(schedule.filter((g) => new Date(g.at) <= now).flatMap((g) => g.exchanges.map((e) => e.mic)));
          const opens = target.number > 1 ? rebalanceOpensAt(target, sessions, { fairTiming: true }) : null;
          return {
            schedule,
            frozen: ref.filter((i) => closed.has(exchangeOf(i.symbol) ?? "")).map((i) => ({ symbol: i.symbol, weight: i.weight })),
            serverNow: now.toISOString(),
            opensAt: opens ? romeDayAt(opens, locale) : null,
            deadline: romeDayAt(deadline, locale),
          };
        })()
      : null;

  return (
    <div className="space-y-4">
      <PageHeader kicker={season.name} title={t("pageTitle")} />

      {/* Arena: la rosa del clan, chi ha registrato e chi no («Sollecita» per il Leader) */}
      {season.mode === "arena" && <ArenaRosterTable season={season} sessions={sessions} user={user} now={now} />}
      {season.mode === "arena" && <RadioPeek user={user} seasonId={season.id} />}

      {enrolled && season.enrollment && season.mode !== "arena" && sessions.every((s) => s.status === "upcoming") && (
        <div className="panel flex flex-wrap items-center justify-between gap-3 border-gain/40 px-5 py-3" aria-label={t("enrolledAria")}>
          <span className="text-ink/90">
            {t.rich("enrolledStart", { season: season.name, b: (c) => <b className="text-gold-bright">{c}</b> })}
            {state.rebalance &&
              t.rich("enrolledDeadline", {
                at: fmtDateTimeRome(state.rebalance.deadline),
                fair: season.fairTiming ? t("enrolledFair") : "",
                pct: f.fmtNumber(season.missingPenaltyPct),
                b: (c) => <b>{c}</b>,
              })}
            {t("enrolledEnd")}
          </span>
          <SeasonEntryButton seasonId={season.id} enrolled />
        </div>
      )}

      {!enrolled && (
        <div className="panel flex flex-wrap items-center justify-between gap-3 border-gold/50 px-5 py-3" aria-label={t("enrollAria")}>
          <span className="text-ink/90">{t.rich("notEnrolledYet", { season: season.name, b: (c) => <b className="text-gold-bright">{c}</b> })}</span>
          <SeasonEntryButton seasonId={season.id} enrolled={false} name={season.name} />
        </div>
      )}

      {live && live.status !== "draft" && shown && (
        <LivePortfolio
          portfolio={live}
          session={shown}
          infos={Object.fromEntries(infos)}
          perf={perf}
          startsLater={!state.current}
          points={points}
          optionPending={optionPending}
          currency={moneyCurrency(season)}
          fxBase={season.fxEnabled ? moneyCurrency(season) : null}
        />
      )}

      {!target && nextSession && locked.length > 0 && (
        <section className="border border-gain/40 bg-tint-gain px-4 py-3 text-sm text-ink/90">
          {t.rich("colpo", {
            symbols: locked.map((l) => l.symbol).join(", "),
            count: locked.length,
            n: nextSession.number,
            g: (c) => <b className="text-gain">{c}</b>,
            i: (c) => <i>{c}</i>,
          })}
        </section>
      )}

      <div className={target ? "space-y-4" : "grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]"}>
      {target ? (
        <PortfolioEditor
          sessionId={target.id}
          sessionNumber={target.number}
          deadlineLabel={t("deadlineLabel", { date: fmtDate(target.entryDate), time: state.rebalance ? fmtTimeRome(state.rebalance.deadline) : closeTimeRome(target.entryDate) })}
          numStocks={season.numStocks}
          maxChanges={season.maxChanges}
          minMarketCap={season.minMarketCap}
          cash={season.cashMaxPct > 0 ? { maxPct: season.cashMaxPct, ratePct: season.cashRatePct, sessionDays: tradingDaysBetween(target.startDate, target.endDate, extra).length } : null}
          capital={capital}
          currency={moneyCurrency(season)}
          fxBase={season.fxEnabled ? moneyCurrency(season) : null}
          referenceSymbols={reference ? reference.items.map((i) => i.symbol) : null}
          initialName={startFrom?.name ?? t("defaultName", { nick: user.nickname }).slice(0, 40)}
          initialItems={(startFrom?.items ?? []).map((i) => ({ symbol: i.symbol, weight: i.weight, info: infos.get(i.symbol) ?? null }))}
          savedAt={draft?.updatedAt.toISOString() ?? null}
          isCopy={!draft && !!reference}
          locked={locked}
          fair={fair}
        />
      ) : (
        <Panel title={t("rebalanceClosed")}>
          <p className="text-ink/85">
            {nextRebalance
              ? t("nextRebalance", { n: nextRebalance.number, at: fmtDateTimeRome(rebalanceOpensAt(nextRebalance, sessions, { fairTiming: season.fairTiming })) })
              : t("noMoreRebalance")}{" "}
            {t.rich("checkBoard", {
              link: (c) => (
                <Link href="/" className="text-gold hover:underline">
                  {c}
                </Link>
              ),
            })}
          </p>
        </Panel>
      )}

      {rebalances && <RebalanceLog data={rebalances} fxBase={season.fxEnabled ? moneyCurrency(season) : null} />}
      </div>
    </div>
  );
}
