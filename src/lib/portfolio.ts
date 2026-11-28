import "server-only";
import { and, asc, desc, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { addDays, tradingDaysBetween } from "./calendar";
import { fmtPct } from "./format";
import { cashAmountOf, computePositions, dayReturnOf, makePriceLookup, positionValue, type PriceRow } from "./scoring";
import { cashInterest, cashPctOf } from "./portfolio-rules";
import { convertPriceAt, fxReturn, toBaseHolding } from "./fx";
import { loadFxContext } from "./engine/fx-context";
import { cardFrom, cardOptions, cardsTouching, composeAfterSwaps } from "./card-effects";
import { getExtraClosedDays } from "./settings";
import { PRICE_MARGIN_DAYS } from "./engine/engine";
import { getLiveInfoForSession, getLivePrices, getLiveSnapshots } from "./live";
import type { LiveState } from "./engine/live";
import type { Season, Session } from "./season";
import { staleQuote, type StaleQuote } from "./live-stale";

export type Portfolio = typeof schema.portfolios.$inferSelect;
export type PortfolioItem = typeof schema.portfolioItems.$inferSelect;
export type PortfolioWithItems = Portfolio & { items: PortfolioItem[] };

export async function getPortfolio(sessionId: number, userId: number): Promise<PortfolioWithItems | null> {
  const db = await getDb();
  const [p] = await db
    .select()
    .from(schema.portfolios)
    .where(and(eq(schema.portfolios.sessionId, sessionId), eq(schema.portfolios.userId, userId)));
  if (!p) return null;
  const items = await db
    .select()
    .from(schema.portfolioItems)
    .where(eq(schema.portfolioItems.portfolioId, p.id))
    .orderBy(desc(schema.portfolioItems.weight), asc(schema.portfolioItems.symbol));
  return { ...p, items };
}

/** Sessione precedente a quella indicata (null per la prima) */
export function previousSession(sessions: Session[], session: Session): Session | null {
  return sessions.find((s) => s.number === session.number - 1) ?? null;
}

/**
 * Portafoglio "di riferimento" per i cambiamenti: quello in gara nella sessione precedente.
 * Null = scelta libera (prima sessione, iscritto in ritardo, o penalità).
 */
export async function referencePortfolio(sessions: Session[], target: Session, userId: number) {
  const prev = previousSession(sessions, target);
  if (!prev) return null;
  const p = await getPortfolio(prev.id, userId);
  if (!p || p.status !== "live" || !p.items.length) return null;
  // con il Mercato di riparazione il portafoglio di riferimento ha il titolo comprato al posto di quello venduto
  const db = await getDb();
  const swaps = await db
    .select()
    .from(schema.powerCards)
    .where(and(eq(schema.powerCards.usableSessionId, prev.id), eq(schema.powerCards.userId, userId), eq(schema.powerCards.type, "mercato"), eq(schema.powerCards.status, "used")));
  return { ...p, items: composeAfterSwaps(p.items, swaps) };
}

/**
 * «Prezzi senza vantaggio»: riferimento dei titoli delle Borse già chiuse = la bozza registrata,
 * altrimenti il portafoglio che verrebbe copiato (pesi registrati della sessione prima), altrimenti nessun titolo.
 */
export async function frozenReference(sessions: Session[], target: Session, userId: number): Promise<{ symbol: string; weight: number }[]> {
  const draft = await getPortfolio(target.id, userId);
  if (draft && draft.status === "draft" && draft.items.length) return draft.items.map((i) => ({ symbol: i.symbol, weight: i.weight }));
  const ref = await referencePortfolio(sessions, target, userId);
  return ref ? ref.items.map((i) => ({ symbol: i.symbol, weight: i.weight })) : [];
}

/** Capitale con cui partirà la prossima sessione (stima: ultimo valore noto del portafoglio in gara) */
export async function estimateCapital(season: Season, reference: Portfolio | null): Promise<number> {
  if (!reference) return season.initialCapital;
  const db = await getDb();
  const [last] = await db
    .select({ value: schema.dailySnapshots.value })
    .from(schema.dailySnapshots)
    .where(eq(schema.dailySnapshots.portfolioId, reference.id))
    .orderBy(desc(schema.dailySnapshots.date))
    .limit(1);
  return last?.value ?? reference.startValue ?? season.initialCapital;
}

/** Una riga della tabella dei titoli: variazione vera del titolo e variazione con le carte */
export type StockLine = {
  symbol: string;
  weight: number; // peso iniziale (per un titolo comprato col Mercato: quello del titolo venduto)
  entryPrice: number | null; // prezzo d'ingresso (acquisto o sostituzione), nella valuta della Borsa
  lastPrice: number | null; // ultimo prezzo vero (della foto provvisoria, o alla vendita), nella valuta della Borsa
  realReturn: number; // variazione vera del titolo dall'ingresso (con l'effetto cambio: nella valuta base)
  // effetto cambio (null senza): valuta base per 1 unità di prezzo all'ingresso e oggi, e FXSTD = effetto del cambio dall'ingresso
  entryFx: number | null;
  fx: number | null;
  fxReturn: number | null;
  returnPct: number; // variazione che conta nel gioco (con le carte)
  dayReturn: number | null; // "1D": variazione vera del titolo dall'ultima chiusura (null se venduto o senza giorni)
  value: number; // valore di oggi (o alla vendita)
  manual: boolean; // prezzo corretto dal Master
  cards: { type: string; from: string; by: string | null; note?: string }[]; // carte che lo toccano (by = chi ha attaccato)
  boughtOn: string | null; // comprato col Mercato alla chiusura di questo giorno
  soldOn: string | null; // venduto col Mercato alla chiusura di questo giorno
  // foto provvisoria: prezzo ancora fermo alla seduta precedente (Borsa non ancora aperta oggi o chiusa per festa) → 1D/SSTD/FXSTD in grigio con ⏸
  stale?: StaleQuote | null;
};

/** Opzione comprata per la sessione (Airbag o Autostop): riga a parte sotto le azioni */
export type OptionLine = {
  type: "airbag" | "autostop";
  refNickname: string | null; // Autostop: portafoglio di riferimento
  strike: number; // Airbag: valore a inizio sessione (= nozionale)
  notional: number;
  premiumPct: number; // premio pagato (frazione del nozionale)
  net: number; // incasso se finisse oggi − premio (frazione del nozionale)
  payoff: number; // incasso se finisse oggi (frazione del nozionale)
  dayChange: number | null; // "1D": effetto dell'opzione nel giorno (frazione del nozionale)
  amount: number; // valore netto in dollari (già dentro il valore del portafoglio)
  final: boolean; // ultimo giorno della sessione: esito definitivo
};

/** Liquidità remunerata: riga a parte sotto le azioni */
export type CashLine = {
  weight: number; // % del capitale d'inizio sessione
  amount: number; // valore costante
  ratePct: number; // tasso annuo della stagione
  sessionDays: number; // giorni di gara della sessione (base 252)
  interest: number; // interesse dell'intera sessione
  credited: boolean; // già accreditato (chiusura ufficiale dell'ultimo giorno)
};

export type Performance = {
  date: string; // ultimo giorno elaborato dal motore (o della foto provvisoria)
  value: number;
  cumReturn: number;
  dailyReturn: number;
  stocks: StockLine[];
  virus: { from: string; by: string | null } | null; // Virus subito
  provisional: LiveState | null; // valori della foto provvisoria (prezzi live)
  beforeStart?: boolean; // portafoglio comprato ma senza giorni di gara: valori d'acquisto (per mostrare le carte già giocate)
  option: OptionLine | null;
  cash: CashLine | null;
};

export async function getPerformance(p: PortfolioWithItems, upTo: string, opts: { live?: boolean; beforeStart?: boolean } = {}): Promise<Performance | null> {
  const db = await getDb();
  const info = opts.live ? await getLiveInfoForSession(p.sessionId) : null;
  const useLive = !!info && info.sessionId === p.sessionId;
  const [[snap], [liveSnap], [row], cards, extra] = await Promise.all([
    db
      .select()
      .from(schema.dailySnapshots)
      .where(and(eq(schema.dailySnapshots.portfolioId, p.id), lte(schema.dailySnapshots.date, upTo)))
      .orderBy(desc(schema.dailySnapshots.date))
      .limit(1),
    useLive ? getLiveSnapshots([p.id]) : Promise.resolve([]),
    db
      .select({
        session: schema.sessions,
        parachuteDailyPct: schema.seasons.parachuteDailyPct,
        parachuteMaxPct: schema.seasons.parachuteMaxPct,
        enabledCards: schema.seasons.enabledCards,
        cashRatePct: schema.seasons.cashRatePct,
        fxEnabled: schema.seasons.fxEnabled,
        baseCurrency: schema.seasons.baseCurrency,
      })
      .from(schema.sessions)
      .innerJoin(schema.seasons, eq(schema.seasons.id, schema.sessions.seasonId))
      .where(eq(schema.sessions.id, p.sessionId)),
    db
      .select({ card: schema.powerCards, by: schema.users.nickname })
      .from(schema.powerCards)
      .innerJoin(schema.users, eq(schema.users.id, schema.powerCards.userId))
      .where(and(eq(schema.powerCards.usableSessionId, p.sessionId), eq(schema.powerCards.status, "used"), eq(schema.powerCards.blocked, false))),
    getExtraClosedDays(),
  ]);
  const live = liveSnap && (!snap || liveSnap.date > snap.date) ? liveSnap : null;
  // con `beforeStart`, anche prima del 1° giorno di gara: valori d'acquisto e carte già giocate
  const beforeStart = !live && !snap && !!opts.beforeStart && !!row && p.status === "live";
  const base = live ?? snap ?? (beforeStart ? { date: row!.session.entryDate, value: p.startValue ?? 0, cumReturn: 0, dailyReturn: 0 } : null);
  if (!base || !row) return null;
  const session = row.session;
  const mine = cardsTouching(
    cards.map((c) => c.card),
    p.userId,
  );
  const byOf = (id: number) => cards.find((c) => c.card.id === id)?.by ?? null;
  const options = cardOptions(mine, session, row, extra);
  // Colpo di K. per gli scatti di questa sessione (vale per il portafoglio della sessione dopo)
  const colpi = row.enabledCards.includes("colpo")
    ? await db
        .select({ symbol: schema.powerCards.targetSymbol, date: schema.powerCards.startDate })
        .from(schema.powerCards)
        .where(and(eq(schema.powerCards.earnedSessionId, p.sessionId), eq(schema.powerCards.userId, p.userId), eq(schema.powerCards.type, "colpo")))
    : [];
  const symbols = [...new Set([...p.items.map((i) => i.symbol), ...(options.swaps ?? []).map((s) => s.buy)])];

  // chiusure ufficiali dal giorno d'acquisto all'ultimo giorno ufficiale, più i prezzi della foto provvisoria
  const until = snap?.date ?? session.entryDate;
  const [priceRows, livePrices, fxCtx] = await Promise.all([
    symbols.length
      ? db
          .select()
          .from(schema.prices)
          .where(and(inArray(schema.prices.symbol, symbols), lte(schema.prices.date, until), gte(schema.prices.date, addDays(session.entryDate, -PRICE_MARGIN_DAYS))))
      : Promise.resolve([]),
    live ? getLivePrices(symbols) : Promise.resolve([]),
    // effetto cambio: fixing dei cambi (e cambi della foto provvisoria); null senza
    loadFxContext(db, row, symbols, addDays(session.entryDate, -PRICE_MARGIN_DAYS), until, live),
  ]);
  const rows: PriceRow[] = priceRows.map((r) => ({ symbol: r.symbol, date: r.date, close: r.close }));
  if (live) for (const lp of livePrices) if (lp.date === live.date) rows.push({ symbol: lp.symbol, date: lp.date, close: lp.price });
  const priceAt = convertPriceAt(makePriceLookup(rows), fxCtx);
  const last = base.date < session.endDate ? base.date : session.endDate;
  const days = last >= session.startDate ? tradingDaysBetween(session.startDate, last, extra) : [];
  const holdings = p.items.map(toBaseHolding);
  const positions = computePositions({ startValue: p.startValue ?? 0, holdings, days, priceAt, ...options });
  // segno ✎: l'ultima chiusura ufficiale usata per il titolo è stata corretta dal Master
  const manualOn = (symbol: string, date: string) => {
    if (live && date === live.date) return false;
    const usable = priceRows.filter((r) => r.symbol === symbol && r.date <= date).sort((a, b) => b.date.localeCompare(a.date))[0];
    return usable?.source === "manual";
  };

  const lastIdx = days.length - 1;
  const stocks: StockLine[] = positions.map((pos) => {
    const idx = Math.min(pos.last, lastIdx);
    const active = idx >= pos.first;
    const entry = pos.entryPrice;
    const lastPrice = active ? pos.real[idx] : entry;
    const effPrice = active ? pos.eff[idx] : entry;
    // effetto cambio: i prezzi si mostrano nella valuta della Borsa, accanto al cambio d'ingresso e a quello di oggi
    const entryFx = priceAt.fx ? (pos.boughtOn ? priceAt.fx(pos.symbol, pos.boughtOn) : (p.items.find((i) => i.symbol === pos.symbol)?.entryFx ?? null)) : null;
    const nowFx = priceAt.fx ? (active ? priceAt.fx(pos.symbol, days[idx]) : entryFx) : null;
    const marks: StockLine["cards"] = mine
      .filter((c) => c.targetSymbol === pos.symbol && c.type !== "mercato" && c.type !== "virus")
      .map((c) => ({
        type: c.type,
        from: cardFrom(c, session),
        by: c.type === "congelamento" ? byOf(c.id) : null,
        note: c.type === "robinhood" ? fmtPct(c.bonusPct ?? 0) : undefined,
      }));
    for (const c of colpi) if (c.symbol === pos.symbol && c.date && !pos.soldOn) marks.push({ type: "colpo", from: c.date, by: null });
    // Robin Hood: la quota si aggiunge alla performance del titolo a fine sessione
    const bonus = active && idx === lastIdx ? (options.bonuses ?? []).filter((b) => b.symbol === pos.symbol && days[idx] === b.on).reduce((t, b) => t + b.pct, 0) : 0;
    // sostituzione decisa ma non ancora avvenuta: segnata sul titolo che uscirà
    for (const sw of options.swaps ?? []) if (sw.sell === pos.symbol && !pos.soldOn && pos.first === 0) marks.push({ type: "mercato", from: sw.from, by: null, note: sw.buy });
    const liveRow = live && active && days[idx] === live.date ? livePrices.find((lp) => lp.symbol === pos.symbol && lp.date === live.date) : undefined;
    return {
      stale: liveRow && !pos.soldOn ? staleQuote(pos.symbol, live!.date, liveRow.marketTime) : null,
      symbol: pos.symbol,
      weight: pos.weight,
      entryPrice: entry != null && entryFx ? entry / entryFx : entry,
      lastPrice: lastPrice != null && nowFx ? lastPrice / nowFx : lastPrice,
      realReturn: entry && lastPrice ? lastPrice / entry - 1 : 0,
      entryFx,
      fx: nowFx,
      fxReturn: fxReturn(entryFx, nowFx),
      returnPct: (entry && effPrice ? effPrice / entry - 1 : 0) + bonus,
      dayReturn: dayReturnOf(pos, lastIdx),
      value: (active ? positionValue(pos, idx) : pos.shares != null && entry != null ? pos.shares * entry : pos.cash) + pos.cash * bonus,
      manual: active && manualOn(pos.symbol, days[idx]),
      cards: marks,
      boughtOn: pos.boughtOn,
      soldOn: pos.soldOn,
    };
  });
  const virus = mine.find((c) => c.type === "virus");

  // opzione comprata: valore netto dell'ultimo giorno (dentro `value`) e del giorno prima per l'1D
  const optionCard = mine.find((c) => (c.type === "airbag" || c.type === "autostop") && c.premiumPct != null);
  let option: OptionLine | null = null;
  if (optionCard) {
    const start = p.startValue ?? 0;
    const today = beforeStart ? -(optionCard.premiumPct ?? 0) * start : ((live ?? snap) as { optionValue?: number } | undefined)?.optionValue ?? 0;
    const [prevSnap, [ref]] = await Promise.all([
      beforeStart
        ? Promise.resolve(null)
        : db
            .select({ optionValue: schema.dailySnapshots.optionValue })
            .from(schema.dailySnapshots)
            .where(and(eq(schema.dailySnapshots.portfolioId, p.id), lte(schema.dailySnapshots.date, base.date)))
            .orderBy(desc(schema.dailySnapshots.date))
            .limit(2)
            .then((rows) => (live ? rows[0] : rows[1]) ?? null),
      optionCard.type === "autostop" && optionCard.targetUserId != null
        ? db.select({ nickname: schema.users.nickname }).from(schema.users).where(eq(schema.users.id, optionCard.targetUserId))
        : Promise.resolve([]),
    ]);
    const net = start > 0 ? today / start : 0;
    option = {
      type: optionCard.type as "airbag" | "autostop",
      refNickname: ref?.nickname ?? null,
      strike: start,
      notional: start,
      premiumPct: optionCard.premiumPct ?? 0,
      net,
      payoff: net + (optionCard.premiumPct ?? 0),
      dayChange: beforeStart || start <= 0 ? null : net - (prevSnap ? prevSnap.optionValue / start : 0),
      amount: today,
      final: !live && !beforeStart && base.date === session.endDate,
    };
  }
  // liquidità: la parte non investita in azioni, a valore costante; l'interesse arriva con la chiusura ufficiale dell'ultimo giorno
  const cashPct = cashPctOf(p.items);
  let cash: CashLine | null = null;
  if (cashPct > 0) {
    const amount = cashAmountOf(p.startValue ?? 0, p.items);
    const sessionDays = tradingDaysBetween(session.startDate, session.endDate, extra).length;
    cash = {
      weight: cashPct,
      amount,
      ratePct: row.cashRatePct,
      sessionDays,
      interest: cashInterest(amount, row.cashRatePct, sessionDays),
      credited: !live && !beforeStart && base.date === session.endDate,
    };
  }
  return {
    date: base.date,
    value: base.value,
    cumReturn: base.cumReturn,
    dailyReturn: base.dailyReturn,
    stocks,
    cash,
    virus: virus ? { from: cardFrom(virus, session), by: byOf(virus.id) } : null,
    provisional: live ? info : null,
    beforeStart,
    option,
  };
}

/** Valori giornalieri del portafoglio per il grafico (con `live`, anche il punto provvisorio della foto) */
export async function getValuePoints(p: { id: number; sessionId: number }, upTo: string, opts: { live?: boolean } = {}) {
  const db = await getDb();
  const info = opts.live ? await getLiveInfoForSession(p.sessionId) : null;
  const [points, [liveSnap]] = await Promise.all([
    db
      .select({ date: schema.dailySnapshots.date, value: schema.dailySnapshots.value })
      .from(schema.dailySnapshots)
      .where(and(eq(schema.dailySnapshots.portfolioId, p.id), lte(schema.dailySnapshots.date, upTo)))
      .orderBy(asc(schema.dailySnapshots.date)),
    info && info.sessionId === p.sessionId ? getLiveSnapshots([p.id]) : Promise.resolve([]),
  ]);
  const out: { date: string; value: number; provisional?: boolean }[] = points;
  if (liveSnap && liveSnap.date > (points.at(-1)?.date ?? "")) out.push({ date: liveSnap.date, value: liveSnap.value, provisional: true });
  return out;
}

export type SessionEntries = {
  players: number; // giocatori attivi (non bloccati)
  saved: number; // portafogli registrati (bozze complete o già in gara su consegna)
  live: number; // portafogli in gara
  copied: number; // in gara con il portafoglio della sessione precedente
  penalty: number; // non consegnati alla 1ª sessione
  mine: boolean; // il mio portafoglio è registrato
  missing: string[]; // solo per il Master (`withNames`): nickname di chi non l'ha ancora registrato
};

/**
 * Quanti portafogli sono registrati / in gara in una sessione (solo numeri: le composizioni restano segrete).
 * Con `withNames` (solo per il Master) anche chi non l'ha ancora registrato.
 */
export async function getSessionEntries(
  sessionId: number,
  userId: number,
  opts: { withNames?: boolean; season?: { id: number; enrollment: boolean } } = {},
): Promise<SessionEntries> {
  const db = await getDb();
  // stagione con iscrizione: contano solo gli iscritti (le altre: tutti i giocatori, come sempre)
  const entries = opts.season?.enrollment
    ? db.select({ userId: schema.seasonEntries.userId }).from(schema.seasonEntries).where(eq(schema.seasonEntries.seasonId, opts.season.id))
    : Promise.resolve(null);
  const [users, rows, withItems, enrolled] = await Promise.all([
    db.select({ id: schema.users.id, nickname: schema.users.nickname, blocked: schema.users.blocked, role: schema.users.role }).from(schema.users),
    db
      .select({ id: schema.portfolios.id, userId: schema.portfolios.userId, status: schema.portfolios.status, origin: schema.portfolios.origin })
      .from(schema.portfolios)
      .where(eq(schema.portfolios.sessionId, sessionId)),
    db
      .selectDistinct({ id: schema.portfolioItems.portfolioId })
      .from(schema.portfolioItems)
      .innerJoin(schema.portfolios, eq(schema.portfolios.id, schema.portfolioItems.portfolioId))
      .where(eq(schema.portfolios.sessionId, sessionId)),
    entries,
  ]);
  // giocatori: account non bloccati, senza il Master (organizza, non gioca); con l'iscrizione, solo gli iscritti
  const entrants = enrolled ? new Set(enrolled.map((e) => e.userId)) : null;
  const active = new Set(users.filter((u) => !u.blocked && u.role !== "master" && (!entrants || entrants.has(u.id))).map((u) => u.id));
  const filled = new Set(withItems.map((r) => r.id));
  const activeRows = rows.filter((r) => active.has(r.userId));
  const isSaved = (r: (typeof rows)[number]) => filled.has(r.id) && r.origin === "submitted" && r.status !== "penalty";
  return {
    players: active.size,
    saved: activeRows.filter(isSaved).length,
    live: activeRows.filter((r) => r.status === "live").length,
    copied: activeRows.filter((r) => r.status === "live" && r.origin === "copied").length,
    penalty: activeRows.filter((r) => r.status === "penalty").length,
    mine: activeRows.some((r) => r.userId === userId && isSaved(r)),
    missing: opts.withNames
      ? users
          .filter((u) => active.has(u.id) && !activeRows.some((r) => r.userId === u.id && isSaved(r)))
          .map((u) => u.nickname)
          .sort((a, b) => a.localeCompare(b, "it", { sensitivity: "base" }))
      : [],
  };
}
