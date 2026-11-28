import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import Link from "@/components/Link";
import { requireUser, type CurrentUser } from "@/lib/auth";
import { SeasonTabs } from "@/components/SeasonTabs";
import { getGameContext } from "@/lib/game-context";
import { attackedUserIds, getMyCards, getSpikes, isAhead, playedCount, sessionScores } from "@/lib/cards";
import { getPerformance, getPortfolio } from "@/lib/portfolio";
import { getSessionStandings } from "@/lib/standings";
import { getStockInfos } from "@/lib/stocks";
import { engineLastDay } from "@/lib/engine/engine";
import { CARDS, MAX_PLAYED_PER_SESSION, cardStartDate, coveredDays, isOptionCard, lastPlayInstant, optionDeadline, parachuteFloor, robinHoodDeadline } from "@/lib/cards-catalog";
import { cardName } from "@/lib/card-texts";
import { SpikesTable } from "@/components/SpikesTable";
import { moneyCurrency } from "@/lib/fx";
import { getFormat, getLocale, getTranslations } from "@/i18n/server";
import { I18nProvider } from "@/i18n/provider";
import { cardGuideParams } from "@/lib/card-guide";
import { marketCloseInstant, prevTradingDay, tradingDaysBetween } from "@/lib/calendar";
import type { OptionContext } from "./OptionSheet";
import { CardsBoard, type AttackTarget, type OwnStockOption } from "./CardsBoard";
import { MasterNotPlaying } from "@/components/MasterNotPlaying";
import { fairCardStart, fairLatestPlay, wallStreetCardStart } from "@/lib/fair-timing";

export default async function CardsPage() {
  const user = await requireUser();
  if (user.role === "master") return <MasterNotPlaying title={(await getTranslations("cardsPage"))("title")} />;
  // schede delle stagioni aperte: le carte sono di una stagione sola
  return (
    <div className="space-y-6">
      <SeasonTabs user={user} path="/carte" />
      <CardsBody user={user} />
    </div>
  );
}

async function CardsBody({ user }: { user: CurrentUser }) {
  const [{ season, sessions, upTo, now, extra }, tp, f, locale] = await Promise.all([getGameContext(), getTranslations("cardsPage"), getFormat(), getLocale()]);
  const { fmtDate, fmtDateTimeRome } = f;
  if (!season) {
    return (
      <section className="panel p-8 text-center">
        <h1 className="headline text-3xl">{tp("title")}</h1>
        <p className="mt-2 text-muted">{tp("noSeason")}</p>
      </section>
    );
  }

  const cards = await getMyCards(user.id, season.id, sessions, now, extra, season.fairTiming);
  const fair = season.fairTiming;
  const ready = cards.filter((c) => c.phase === "ready");
  const enabled = season.enabledCards ?? [];
  const db = await getDb();
  // le carte da giocare valgono tutte per la stessa sessione (quella in gara, o quella appena comprata)
  const playSession = ready.length ? (sessions.find((s) => s.id === ready[0].usableSessionId) ?? null) : null;
  // con i prezzi senza vantaggio la partenza dipende dalla Borsa del titolo: qui il caso di Wall Street, titolo per titolo più sotto
  const from = (fair ? wallStreetCardStart(now, extra) : null) ?? cardStartDate(now, extra);
  const covered = playSession ? coveredDays(from, playSession, extra) : 0;
  const periodText = (start: string, base?: string) => {
    const days = playSession ? coveredDays(start, playSession, extra) : 0;
    return tp("period", { start: base ? tp("periodStart", { date: fmtDate(base, true) }) : "", from: fmtDate(start, true), days });
  };
  const startOf = (symbols: string[]) => {
    const t = fair && playSession ? fairCardStart(symbols, now, extra) : null;
    if (!t || !playSession) return null;
    return t.start > playSession.endDate ? tp("tooLate") : periodText(t.start, t.base);
  };

  // Le mie azioni in gara (per Jolly, Paracadute e Mercato)
  let ownStocks: OwnStockOption[] = [];
  if (playSession && ready.some((c) => c.type === "jolly" || c.type === "paracadute" || c.type === "mercato" || c.type === "robinhood")) {
    const mine = await getPortfolio(playSession.id, user.id);
    if (mine && mine.status === "live") {
      const perf = await getPerformance(mine, upTo, { live: true });
      const lines = (perf?.stocks ?? mine.items.map((i) => ({ symbol: i.symbol, weight: i.weight, returnPct: 0, cards: [], soldOn: null }))).filter((l) => !l.soldOn);
      const infos = await getStockInfos(lines.map((l) => l.symbol));
      const used = cards.filter((c) => c.status === "used" && c.usableSessionId === playSession.id);
      const attacks = await db
        .select({ symbol: schema.powerCards.targetSymbol })
        .from(schema.powerCards)
        .where(
          and(
            eq(schema.powerCards.usableSessionId, playSession.id),
            eq(schema.powerCards.targetUserId, user.id),
            eq(schema.powerCards.type, "congelamento"),
            eq(schema.powerCards.status, "used"),
            eq(schema.powerCards.blocked, false),
          ),
        );
      ownStocks = lines.map((l) => {
        const usedJolly = used.some((c) => c.type === "jolly" && c.targetSymbol === l.symbol);
        const usedParachute = used.some((c) => c.type === "paracadute" && c.targetSymbol === l.symbol);
        return {
          symbol: l.symbol,
          name: infos.get(l.symbol)?.name ?? l.symbol,
          logoUrl: infos.get(l.symbol)?.logoUrl ?? null,
          weight: l.weight,
          returnPct: l.returnPct,
          usedJolly,
          usedParachute,
          locked: usedJolly || usedParachute || attacks.some((a) => a.symbol === l.symbol),
        };
      });
    }
  }

  // Avversari attaccabili (Virus e Congelamento): chi ti sta davanti nella classifica della sessione
  let targets: AttackTarget[] = [];
  let basis: "session" | "previous" = "session";
  if (playSession && ready.some((c) => c.type === "virus" || c.type === "congelamento")) {
    const scoring = await sessionScores(playSession, sessions, await engineLastDay(db, season.id));
    basis = scoring.basis;
    const prev = sessions.find((s) => s.number === playSession.number - 1);
    const [rows, attacked, shields, prevRanks] = await Promise.all([
      getSessionStandings(season, playSession, upTo),
      attackedUserIds(playSession.id),
      db
        .select({ userId: schema.powerCards.userId })
        .from(schema.powerCards)
        .where(and(eq(schema.powerCards.usableSessionId, playSession.id), inArray(schema.powerCards.type, ["scudo"]), eq(schema.powerCards.status, "available"))),
      prev
        ? db.select({ userId: schema.sessionResults.userId, rank: schema.sessionResults.rank }).from(schema.sessionResults).where(eq(schema.sessionResults.sessionId, prev.id))
        : Promise.resolve([]),
    ]);
    const others = rows.filter((r) => r.status === "live" && r.userId !== user.id);
    const portfolios = await Promise.all(others.map((r) => getPortfolio(playSession.id, r.userId)));
    const perfs = await Promise.all(portfolios.map((p) => (p ? getPerformance(p, upTo, { live: true }) : null)));
    const allSymbols = [...new Set(perfs.flatMap((p, i) => p?.stocks.map((l) => l.symbol) ?? portfolios[i]?.items.map((x) => x.symbol) ?? []))];
    const infos = await getStockInfos(allSymbols);
    targets = others.map((r, idx) => {
      const p = portfolios[idx];
      const perf = perfs[idx];
      const lines = (perf?.stocks ?? p?.items.map((i) => ({ symbol: i.symbol, weight: i.weight, returnPct: 0, soldOn: null })) ?? []).filter((l) => !l.soldOn);
      return {
        userId: r.userId,
        nickname: r.nickname,
        avatar: r.avatar,
        rank: basis === "session" ? r.rank : (prevRanks.find((x) => x.userId === r.userId)?.rank ?? null),
        cumReturn: r.cumReturn,
        ahead: isAhead(scoring.scores, r.userId, user.id),
        attacked: attacked.has(r.userId),
        shield: shields.some((s) => s.userId === r.userId),
        stocks: lines.map((l) => ({
          symbol: l.symbol,
          name: infos.get(l.symbol)?.name ?? l.symbol,
          logoUrl: infos.get(l.symbol)?.logoUrl ?? null,
          weight: l.weight,
          returnPct: l.returnPct,
        })),
      };
    });
  }

  const disabled = Object.values(CARDS)
    .filter((c) => !enabled.includes(c.type))
    .map((c) => cardName(c.type, locale));
  const played = playSession ? await playedCount(user.id, playSession.id) : 0;
  // Scatti della sessione in gara (carte Colpo di K. e Robin Hood)
  const spikeOn = enabled.includes("colpo") || enabled.includes("robinhood");
  const inPlay = [...sessions].reverse().find((s) => s.status === "active") ?? null;
  const spikes = spikeOn && inPlay ? await getSpikes([inPlay.id]) : [];
  const myRobin = spikes.reduce((sum, s) => sum + (s.recipients.includes(user.id) ? s.extra / s.recipients.length : 0), 0);
  const floorPct = parachuteFloor(season, covered) * 100;

  // Opzioni (Airbag e Autostop): scheda con i dati della sessione per cui valgono e i nomi dei portafogli di riferimento
  const optionCards = cards.filter((c) => isOptionCard(c.type));
  const optionSession = optionCards.length ? (sessions.find((s) => s.id === optionCards.at(-1)!.usableSessionId) ?? null) : null;
  let optionCtx: OptionContext | null = null;
  if (optionSession) {
    const ids = [...new Set(optionCards.flatMap((c) => (c.offers ?? []).map((o) => o.userId)))];
    const names = ids.length
      ? await db.select({ id: schema.users.id, nickname: schema.users.nickname }).from(schema.users).where(inArray(schema.users.id, ids))
      : [];
    optionCtx = {
      deadline: fmtDateTimeRome(optionDeadline(optionSession)),
      expiry: fmtDateTimeRome(marketCloseInstant(optionSession.endDate)),
      sessionNumber: optionSession.number,
      sessionDays: tradingDaysBetween(optionSession.startDate, optionSession.endDate, extra).length,
      markupPct: season.optionMarkupPct,
      ratePct: season.optionRatePct,
      volFloorPct: season.optionVolFloorPct,
      newStockVolPct: season.optionNewStockVolPct,
      initialCapital: season.initialCapital,
      nicknames: Object.fromEntries(names.map((u) => [u.id, u.nickname])),
      currency: moneyCurrency(season),
    };
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="kicker">{season.name}</p>
        <h1 className="headline mt-1 text-3xl">{tp("heading")}</h1>
        <p className="mt-1 max-w-3xl text-muted">
          {tp.rich("intro", {
            max: MAX_PLAYED_PER_SESSION,
            timing: fair ? tp("timingFair") : tp("timingNormal"),
            rules: (c) => (
              <Link href={`/guida/stagione/${season.id}#carte`} className="text-gold hover:underline">
                {c}
              </Link>
            ),
          })}
        </p>
        {disabled.length > 0 && <p className="mt-2 text-sm text-muted">{tp("disabled", { list: disabled.join(", ") })}</p>}
      </div>
      <I18nProvider namespaces={["cardInfo", "cardsBoard", "optionSheet", "cardGuide"]}>
      <CardsBoard
        cards={cards.map((c) => ({
          id: c.id,
          type: c.type,
          phase: c.phase,
          sourceSymbol: c.sourceSymbol,
          earnedNumber: c.earnedNumber,
          usableNumber: c.usableNumber,
          targetSymbol: c.targetSymbol,
          swapSymbol: c.swapSymbol,
          targetNickname: c.targetNickname,
          blocked: c.blocked,
          fair,
          effectPct: c.effectPct,
          bonusPct: c.bonusPct,
          premiumPct: c.premiumPct,
          option:
            c.type === "airbag" || c.type === "autostop"
              ? { id: c.id, type: c.type, notional: c.notional, offers: c.offers ?? [], quotesUsed: c.quotesUsed, lastQuote: c.lastQuote }
              : undefined,
        }))}
        optionCtx={optionCtx}
        guide={cardGuideParams(season)}
        ownStocks={ownStocks}
        targets={targets}
        timing={
          playSession
            ? {
                period: fair ? tp("periodWallStreet", { period: periodText(from) }) : periodText(from),
                deadline: fair
                  ? tp("deadlineFair", { at: fmtDateTimeRome(fairLatestPlay(playSession, extra)) })
                  : fmtDateTimeRome(lastPlayInstant(playSession)),
                fair,
                starts: fair
                  ? Object.fromEntries([
                      ...ownStocks.map((o) => [o.symbol, startOf([o.symbol])]),
                      ...targets.flatMap((t) => [...t.stocks.map((st) => [st.symbol, startOf([st.symbol])]), [`@${t.userId}`, startOf(t.stocks.map((st) => st.symbol))]]),
                    ].filter((e): e is [string, string] => !!e[1]))
                  : undefined,
                robinDeadline: fmtDateTimeRome(robinHoodDeadline(playSession)),
                parachutePct: f.fmtPrice(floorPct),
                previousBasis: basis === "previous",
                tradeDay: fmtDate(prevTradingDay(from, extra), true),
              }
            : null
        }
        played={played}
        maxPlayed={MAX_PLAYED_PER_SESSION}
      />
      </I18nProvider>

      {spikeOn && inPlay && (
        <section className="panel">
          <div className="band">
            <h2>{tp("spikesTitle", { n: inPlay.number })}</h2>
          </div>
          <div className="p-4 sm:p-5">
            <p className="mt-1 max-w-3xl text-sm text-muted">{tp("spikesIntro", { sigma: f.fmtNumber(season.spikeSigma), min: f.fmtNumber(season.spikeMinPct) })}</p>
            {myRobin > 0 && (
              <p className="mt-3 rounded-lg border border-[#e0a458]/40 bg-[#e0a458]/10 px-3 py-2 text-sm">
                {tp.rich("myRobin", { pct: `+${f.fmtDecimal(myRobin * 100)}%`, b: (c) => <b className="num text-[#e0a458]">{c}</b> })}
              </p>
            )}
            <div className="mt-4">
              <SpikesTable spikes={spikes} sessionEnd={inPlay.endDate} me={user.id} />
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
