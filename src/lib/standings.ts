import "server-only";
import { and, asc, eq, inArray, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { addDays, prevTradingDay, type ClosedDays } from "./calendar";
import { dailyAwards, makePriceLookup, paidPlaces, rankSession, rankStocks, type Holding } from "./scoring";
import { isCardType, type CardType } from "./cards-catalog";
import type { CardMarkData } from "./card-texts";
import { fundSessionPoints } from "./fund-math";
import { baseEntryPrice, convertPriceAt, fxReturn, toBaseHolding } from "./fx";
import { loadFxContext } from "./engine/fx-context";
import { getLiveInfoForSession, getLiveSnapshots } from "./live";
import type { LiveState } from "./engine/live";
import type { Season, Session } from "./season";

export type SessionRow = {
  userId: number;
  nickname: string;
  avatar: string;
  portfolioId: number;
  name: string;
  status: string; // live | penalty
  origin: string;
  startValue: number;
  value: number;
  cumReturn: number;
  dailyReturn: number;
  rank: number;
  prevRank: number | null; // posizione al giorno precedente (per le frecce ↑↓)
  reward: number; // premio di posizione assegnato (sessione chiusa) o "in palio" alla posizione attuale
  rawCumReturn: number; // performance di sessione senza l'effetto delle carte
  cardEffect: number; // cumReturn − rawCumReturn
  dailyWins: number; // giornate vinte come "Toro del giorno" (provvisorie se la sessione è in corso)
  dailyReward: number; // premi Toro del giorno
  cards: CardMark[]; // carte che hanno toccato il suo portafoglio
  date: string | null; // giorno a cui si riferiscono i valori
  provisional: boolean; // valori della foto provvisoria (non ancora ufficiali)
};

/** Carta che ha toccato un portafoglio: la frase la compone `cardMarkLabel` (card-texts.ts) nella lingua di chi guarda */
export type CardMark = CardMarkData & { effect: number | null };

type PortfolioLite = typeof schema.portfolios.$inferSelect;

async function sessionPortfolios(sessionId: number) {
  const db = await getDb();
  const rows = await db
    .select({ p: schema.portfolios, nickname: schema.users.nickname, avatar: schema.users.avatar })
    .from(schema.portfolios)
    .innerJoin(schema.users, eq(schema.users.id, schema.portfolios.userId))
    .where(and(eq(schema.portfolios.sessionId, sessionId), inArray(schema.portfolios.status, ["live", "penalty"])));
  return rows as { p: PortfolioLite; nickname: string; avatar: string }[];
}

/**
 * Valori giornalieri (fino a `upTo`) di tutti i portafogli della sessione.
 * Con `live` (foto provvisoria della sessione) si aggiunge in coda il giorno provvisorio.
 */
export async function getSessionSeries(session: Session, upTo: string, live: LiveState | null = null) {
  const db = await getDb();
  const portfolios = await sessionPortfolios(session.id);
  if (!portfolios.length) return { portfolios, snaps: [] as (typeof schema.dailySnapshots.$inferSelect)[], liveDate: null };
  const ids = portfolios.map((x) => x.p.id);
  const [official, provisional] = await Promise.all([
    db
      .select()
      .from(schema.dailySnapshots)
      .where(and(inArray(schema.dailySnapshots.portfolioId, ids), lte(schema.dailySnapshots.date, upTo)))
      .orderBy(asc(schema.dailySnapshots.date)),
    live && live.sessionId === session.id ? getLiveSnapshots(ids) : Promise.resolve([]),
  ]);
  const lastOfficial = official.at(-1)?.date ?? "";
  const extra = provisional
    .filter((x) => x.date > lastOfficial)
    .map((x) => ({ portfolioId: x.portfolioId, date: x.date, rawValue: x.rawValue, value: x.value, dailyReturn: x.dailyReturn, cumReturn: x.cumReturn }));
  return { portfolios, snaps: [...official, ...extra], liveDate: extra.length ? extra[0].date : null };
}

/** Classifica di una sessione (in corso: all'ultimo giorno elaborato fino a `upTo`; chiusa: definitiva) */
export async function getSessionStandings(season: Season, session: Session, upTo: string, opts: { live?: boolean } = {}): Promise<SessionRow[]> {
  const db = await getDb();
  const closed = session.status === "closed";
  const live = opts.live && !closed ? await getLiveInfoForSession(session.id) : null;
  // letture indipendenti in parallelo
  const [{ portfolios, snaps, liveDate }, results, cards, users, awardRows] = await Promise.all([
    getSessionSeries(session, upTo, live),
    closed ? db.select().from(schema.sessionResults).where(eq(schema.sessionResults.sessionId, session.id)) : Promise.resolve([]),
    db
      .select()
      .from(schema.powerCards)
      .where(and(eq(schema.powerCards.usableSessionId, session.id), eq(schema.powerCards.status, "used"))),
    db.select({ id: schema.users.id, nickname: schema.users.nickname }).from(schema.users),
    closed ? db.select().from(schema.dailyAwards).where(eq(schema.dailyAwards.sessionId, session.id)) : Promise.resolve([]),
  ]);
  if (!portfolios.length) return [];
  const nick = (id: number | null) => users.find((u) => u.id === id)?.nickname ?? "?";

  const dates = [...new Set(snaps.map((s) => s.date))].sort();
  const lastDate = dates.at(-1) ?? null;
  const prevDate = dates.at(-2) ?? null;
  const valueAt = (portfolioId: number, date: string | null) => (date ? snaps.find((s) => s.portfolioId === portfolioId && s.date === date) : undefined);

  // Toro del giorno: definitivo a sessione chiusa, provvisorio (calcolato dai valori giornalieri) se è in corso
  const liveIds = new Set(portfolios.filter((x) => x.p.status === "live").map((x) => x.p.id));
  const wins = new Map<number, number>();
  if (closed) {
    for (const r of awardRows) wins.set(r.userId, (wins.get(r.userId) ?? 0) + 1);
  } else {
    const series = portfolios
      .filter((x) => liveIds.has(x.p.id))
      .map((x) => ({
        userId: x.p.userId,
        values: snaps.filter((sn) => sn.portfolioId === x.p.id).map((sn) => ({ date: sn.date, rawValue: sn.rawValue, value: sn.value, dailyReturn: sn.dailyReturn, cumReturn: sn.cumReturn })),
      }));
    for (const a of dailyAwards(series)) wins.set(a.userId, (wins.get(a.userId) ?? 0) + 1);
  }

  const marksFor = (userId: number): CardMark[] =>
    cards
      .filter(
        (c) =>
          ((c.type === "jolly" || c.type === "paracadute" || c.type === "scudo") && c.userId === userId) ||
          (c.type === "robinhood" && c.userId === userId && c.targetSymbol) ||
          (c.type === "mercato" && c.userId === userId && c.swapSymbol) ||
          ((c.type === "virus" || c.type === "congelamento") && c.targetUserId === userId) ||
          ((c.type === "airbag" || c.type === "autostop") && c.userId === userId && c.premiumPct != null),
      )
      .filter((c) => isCardType(c.type))
      .map((c) => {
        const type = c.type as CardType;
        // l'altro giocatore: il portafoglio dell'Autostop, chi è stato parato dallo Scudo, altrimenti chi ha attaccato
        const other = type === "autostop" || type === "scudo" ? nick(c.targetUserId) : nick(c.userId);
        return {
          type,
          blocked: c.blocked,
          symbol: c.targetSymbol,
          swap: c.swapSymbol,
          other,
          premiumPct: c.premiumPct,
          bonusPct: c.bonusPct,
          effect: c.blocked || type === "scudo" ? null : c.effectPct,
        };
      });

  const base = portfolios.map(({ p, nickname, avatar }) => {
    const start = p.startValue ?? season.initialCapital;
    const now = valueAt(p.id, lastDate);
    const prev = valueAt(p.id, prevDate);
    const cum = now?.cumReturn ?? 0;
    const raw = now ? now.rawValue / start - 1 : 0;
    return {
      userId: p.userId,
      nickname,
      avatar,
      portfolioId: p.id,
      name: p.name,
      status: p.status,
      origin: p.origin,
      startValue: start,
      value: now?.value ?? start,
      cumReturn: cum,
      rawCumReturn: p.status === "penalty" ? cum : raw,
      dailyReturn: now?.dailyReturn ?? 0,
      prevCum: prev?.cumReturn ?? null,
      cards: marksFor(p.userId),
      date: lastDate,
      provisional: !!liveDate && lastDate === liveDate,
    };
  });

  const paid = paidPlaces(base.filter((b) => b.status === "live").length, season.rewardSharePct, season.rewards.length);
  const ranking = rankSession(
    base.map((b) => ({ userId: b.userId, returnPct: b.cumReturn, eligible: b.status === "live" })),
    season.rewards,
    paid,
  );
  const prevRanking = prevDate
    ? rankSession(
        base.map((b) => ({ userId: b.userId, returnPct: b.prevCum ?? 0, eligible: b.status === "live" })),
        season.rewards,
        paid,
      )
    : [];

  return base
    .map((b) => {
      const final = results.find((r) => r.userId === b.userId);
      const live = ranking.find((r) => r.userId === b.userId)!;
      const cumReturn = final?.returnPct ?? b.cumReturn;
      const rawCumReturn = final?.rawEndValue != null ? final.rawEndValue / final.startValue - 1 : b.rawCumReturn;
      const dailyWins = wins.get(b.userId) ?? 0;
      return {
        ...b,
        value: final?.endValue ?? b.value,
        cumReturn,
        rawCumReturn,
        cardEffect: cumReturn - rawCumReturn,
        rank: final?.rank ?? live.rank,
        reward: final?.reward ?? live.reward,
        dailyWins,
        dailyReward: final ? final.dailyReward : dailyWins * season.dailyReward,
        prevRank: prevRanking.find((r) => r.userId === b.userId)?.rank ?? null,
      };
    })
    .sort((a, b) => a.rank - b.rank || b.cumReturn - a.cumReturn);
}

/** Toro del giorno di una sessione, giorno per giorno (definitivo se chiusa, provvisorio se in corso) */
export async function getDailyWinners(season: Season, session: Session, upTo: string) {
  const db = await getDb();
  const { portfolios, snaps } = await getSessionSeries(session, upTo);
  const nick = new Map(portfolios.map((x) => [x.p.userId, x.nickname]));
  let list: { date: string; userId: number; dailyReturn: number }[];
  if (session.status === "closed") {
    list = await db.select().from(schema.dailyAwards).where(eq(schema.dailyAwards.sessionId, session.id)).orderBy(asc(schema.dailyAwards.date));
  } else {
    list = dailyAwards(
      portfolios
        .filter((x) => x.p.status === "live")
        .map((x) => ({
          userId: x.p.userId,
          values: snaps.filter((sn) => sn.portfolioId === x.p.id).map((sn) => ({ date: sn.date, rawValue: sn.rawValue, value: sn.value, dailyReturn: sn.dailyReturn, cumReturn: sn.cumReturn })),
        })),
    );
  }
  return list.map((a) => ({ date: a.date, nickname: nick.get(a.userId) ?? "?", dailyReturn: a.dailyReturn, amount: season.dailyReward }));
}

export type SeasonRow = {
  userId: number;
  nickname: string;
  avatar: string;
  rewards: number; // totale premi (posizione + Toro del giorno)
  rankRewards: number;
  dailyRewards: number;
  value: number;
  cumReturn: number; // rispetto al capitale iniziale
  rawCumReturn: number; // come sarebbe andata senza carte (rendimenti di sessione senza carte, composti)
  cardEffect: number;
  sessions: number;
  podiums: number;
  wins: number;
  bestRank: number | null;
  provisional: boolean; // la sessione in corso conta con i valori della foto provvisoria
};

/** Classifiche di stagione: somma dei reward e performance cumulativa (valore attuale / capitale iniziale) */
export async function getSeasonStandings(season: Season, sessions: Session[], current: SessionRow[], currentSessionId: number | null): Promise<SeasonRow[]> {
  const db = await getDb();
  const ids = sessions.map((s) => s.id);
  if (!ids.length) return [];
  const results = await db
    .select({ r: schema.sessionResults, number: schema.sessions.number, nickname: schema.users.nickname, avatar: schema.users.avatar })
    .from(schema.sessionResults)
    .innerJoin(schema.sessions, eq(schema.sessions.id, schema.sessionResults.sessionId))
    .innerJoin(schema.users, eq(schema.users.id, schema.sessionResults.userId))
    .where(inArray(schema.sessionResults.sessionId, ids));

  const map = new Map<number, SeasonRow & { lastNumber: number; rawGrowth: number }>();
  const touch = (userId: number, nickname: string, avatar: string) => {
    let row = map.get(userId);
    if (!row) {
      row = {
        userId, nickname, avatar, rewards: 0, rankRewards: 0, dailyRewards: 0, value: season.initialCapital, cumReturn: 0, rawCumReturn: 0, cardEffect: 0,
        sessions: 0, podiums: 0, wins: 0, bestRank: null, lastNumber: 0, rawGrowth: 1, provisional: false,
      };
      map.set(userId, row);
    }
    return row;
  };
  for (const { r, number, nickname, avatar } of [...results].sort((a, b) => a.number - b.number)) {
    const row = touch(r.userId, nickname, avatar);
    row.rankRewards += r.reward;
    row.dailyRewards += r.dailyReward;
    row.rewards += r.reward + r.dailyReward;
    row.rawGrowth *= r.rawEndValue != null ? r.rawEndValue / r.startValue : 1 + r.returnPct;
    // chi entra in ritardo parte dal capitale iniziale: le sessioni perse valgono 0%
    if (row.lastNumber === 0 && r.startValue !== season.initialCapital) row.rawGrowth *= r.startValue / season.initialCapital;
    row.sessions += 1;
    if (r.reward > 0 && r.rank <= 3) row.podiums += 1;
    if (r.rank === 1 && r.reward > 0) row.wins += 1;
    row.bestRank = row.bestRank === null ? r.rank : Math.min(row.bestRank, r.rank);
    if (number > row.lastNumber) {
      row.lastNumber = number;
      row.value = r.endValue;
    }
  }
  // la sessione in corso conta per la performance (valore attuale), non ancora per i premi
  if (currentSessionId) {
    for (const c of current) {
      const row = touch(c.userId, c.nickname, c.avatar);
      row.value = c.value;
      row.sessions += 1;
      row.rawGrowth *= 1 + c.rawCumReturn;
      row.provisional = c.provisional;
    }
  }
  return [...map.values()].map((row) => ({
    userId: row.userId,
    nickname: row.nickname,
    avatar: row.avatar,
    rewards: row.rewards,
    rankRewards: row.rankRewards,
    dailyRewards: row.dailyRewards,
    value: row.value,
    cumReturn: row.value / season.initialCapital - 1,
    rawCumReturn: row.rawGrowth - 1,
    cardEffect: row.value / season.initialCapital - row.rawGrowth,
    sessions: row.sessions,
    podiums: row.podiums,
    wins: row.wins,
    bestRank: row.bestRank,
    provisional: row.provisional,
  }));
}

export type StockRow = {
  symbol: string;
  name: string;
  logoUrl: string | null;
  currency: string;
  returnPct: number;
  dayReturn: number | null; // "1D": chiusura dell'ultimo giorno ÷ chiusura del giorno di Borsa prima (il 1° giorno: prezzo d'acquisto)
  fxReturn: number | null; // "FXSTD" con l'effetto cambio: parte della performance dovuta al cambio dall'acquisto
  holders: { userId: number; nickname: string }[];
};

/** Classifica delle azioni in gara nella sessione (performance di prezzo dall'acquisto a `upTo`) */
export async function getStockStandings(session: Session, upTo: string, extra?: ClosedDays, season?: Pick<Season, "fxEnabled" | "baseCurrency">): Promise<StockRow[]> {
  const db = await getDb();
  const portfolios = await sessionPortfolios(session.id);
  const live = portfolios.filter((x) => x.p.status === "live");
  if (!live.length) return [];
  const items = await db
    .select()
    .from(schema.portfolioItems)
    .where(
      inArray(
        schema.portfolioItems.portfolioId,
        live.map((x) => x.p.id),
      ),
    );
  const symbols = [...new Set(items.map((i) => i.symbol))];
  const until = upTo < session.endDate ? upTo : session.endDate;
  const [prices, stocks, fx] = await Promise.all([
    db
      .select()
      .from(schema.prices)
      .where(and(inArray(schema.prices.symbol, symbols), lte(schema.prices.date, until))),
    db.select().from(schema.stocks).where(inArray(schema.stocks.symbol, symbols)),
    // effetto cambio: performance nella valuta base (null senza)
    season ? loadFxContext(db, season, symbols, addDays(session.entryDate, -10), until) : Promise.resolve(null),
  ]);
  const priceAt = convertPriceAt(makePriceLookup(prices.filter((p) => p.date >= addDays(session.entryDate, -10))), fx);
  const ranked = rankStocks(
    live.map((x) => ({
      userId: x.p.userId,
      holdings: items.filter((i) => i.portfolioId === x.p.id).map((i): Holding => toBaseHolding(i)),
    })),
    priceAt,
    until,
  );
  const nick = new Map(live.map((x) => [x.p.userId, x.nickname]));
  // 1D: solo da quando la sessione è partita; il giorno prima del 1° giorno di gara è quello d'acquisto
  const started = until >= session.startDate;
  const prevDay = started ? prevTradingDay(until, extra) : null;
  const dayReturn = (symbol: string) => {
    const item = items.find((i) => i.symbol === symbol && i.entryPrice != null);
    const entry = item ? baseEntryPrice(item) : null;
    if (!prevDay || entry == null) return null;
    const end = priceAt(symbol, until) ?? entry;
    const prev = prevDay <= session.entryDate ? entry : (priceAt(symbol, prevDay) ?? entry);
    return prev > 0 ? end / prev - 1 : null;
  };
  return ranked.map((r) => {
    const s = stocks.find((x) => x.symbol === r.symbol);
    return {
      symbol: r.symbol,
      name: s?.name ?? r.symbol,
      logoUrl: s?.logoUrl ?? null,
      currency: s?.currency ?? "",
      returnPct: r.returnPct,
      dayReturn: dayReturn(r.symbol),
      fxReturn: priceAt.fx ? fxReturn(items.find((i) => i.symbol === r.symbol)?.entryFx, priceAt.fx(r.symbol, until)) : null,
      holders: r.holders.map((u) => ({ userId: u, nickname: nick.get(u) ?? "?" })),
    };
  });
}

export type SeasonSeries = {
  players: { userId: number; nickname: string; points: { date: string; cum: number }[] }[];
  markers: { date: string; label: string; number?: number }[]; // inizio di ogni sessione (linee verticali)
  fund: { date: string; cum: number }[]; // Fondo della stagione (senza carte, rendimenti di sessione composti)
};

/**
 * Performance progressiva di tutta la stagione: le sessioni una dopo l'altra, col capitale che passa
 * dall'una all'altra. Ogni punto = valore del giorno / capitale iniziale − 1.
 */
export async function getSeasonSeries(season: Season, sessions: Session[], upTo: string, live: LiveState | null = null): Promise<SeasonSeries> {
  const db = await getDb();
  const ids = sessions.map((s) => s.id);
  if (!ids.length) return { players: [], markers: [], fund: [] };
  const portfolios = await db
    .select({
      id: schema.portfolios.id,
      userId: schema.portfolios.userId,
      sessionId: schema.portfolios.sessionId,
      nickname: schema.users.nickname,
      status: schema.portfolios.status,
      startValue: schema.portfolios.startValue,
    })
    .from(schema.portfolios)
    .innerJoin(schema.users, eq(schema.users.id, schema.portfolios.userId))
    .where(and(inArray(schema.portfolios.sessionId, ids), inArray(schema.portfolios.status, ["live", "penalty"])));
  if (!portfolios.length) return { players: [], markers: [], fund: [] };
  const liveIds = live ? portfolios.filter((p) => p.sessionId === live.sessionId).map((p) => p.id) : [];
  const [official, provisional] = await Promise.all([
    db
      .select()
      .from(schema.dailySnapshots)
      .where(
        and(
          inArray(
            schema.dailySnapshots.portfolioId,
            portfolios.map((p) => p.id),
          ),
          lte(schema.dailySnapshots.date, upTo),
        ),
      )
      .orderBy(asc(schema.dailySnapshots.date)),
    getLiveSnapshots(liveIds),
  ]);
  // giorno provvisorio della sessione in corso in coda (come in getSessionSeries)
  const lastOfficial = official.at(-1)?.date ?? "";
  const snaps = [...official, ...provisional.filter((x) => x.date > lastOfficial)];

  const byUser = new Map<number, { userId: number; nickname: string; points: { date: string; cum: number }[] }>();
  for (const p of portfolios) {
    if (!byUser.has(p.userId)) byUser.set(p.userId, { userId: p.userId, nickname: p.nickname, points: [] });
  }
  // punto di partenza (0%) al giorno di acquisto della prima sessione giocata
  for (const s of [...sessions].sort((a, b) => a.number - b.number)) {
    for (const p of portfolios.filter((x) => x.sessionId === s.id)) {
      const u = byUser.get(p.userId)!;
      if (u.points.length === 0) u.points.push({ date: s.entryDate, cum: 0 });
    }
  }
  const owner = new Map(portfolios.map((p) => [p.id, p.userId]));
  for (const snap of snaps) {
    byUser.get(owner.get(snap.portfolioId)!)!.points.push({ date: snap.date, cum: snap.value / season.initialCapital - 1 });
  }
  const players = [...byUser.values()].filter((u) => u.points.length > 1);
  const lastDate = snaps.at(-1)?.date ?? "";
  const markers = sessions
    .filter((s) => s.number > 1 && s.startDate <= lastDate)
    .map((s) => ({ date: s.startDate, label: `S${s.number}`, number: s.number }));

  // Fondo: in ogni sessione la somma dei valori senza carte dei portafogli in gara; le sessioni si compongono
  const fund: { date: string; cum: number }[] = [];
  let growth = 1;
  for (const s of [...sessions].sort((a, b) => a.number - b.number)) {
    const members = portfolios
      .filter((p) => p.sessionId === s.id && p.status === "live")
      .map((p) => ({
        startValue: p.startValue ?? season.initialCapital,
        points: snaps.filter((sn) => sn.portfolioId === p.id).map((sn) => ({ date: sn.date, rawValue: sn.rawValue })),
      }));
    const { points } = fundSessionPoints(members);
    if (!points.length) continue;
    if (!fund.length) fund.push({ date: s.entryDate, cum: 0 });
    for (const p of points) fund.push({ date: p.date, cum: growth * (1 + p.cumReturn) - 1 });
    growth *= 1 + points.at(-1)!.cumReturn;
  }
  return { players, markers, fund };
}

/** Ordine del Campionato Reward: premi totali, a parità la performance */
export function sortByReward<T extends Pick<SeasonRow, "rewards" | "cumReturn">>(rows: T[]): T[] {
  return [...rows].sort((a, b) => b.rewards - a.rewards || b.cumReturn - a.cumReturn);
}

/** Ordine del Campionato Performance: crescita del capitale, a parità i premi */
export function sortByPerformance<T extends Pick<SeasonRow, "rewards" | "cumReturn">>(rows: T[]): T[] {
  return [...rows].sort((a, b) => b.cumReturn - a.cumReturn || b.rewards - a.rewards);
}
