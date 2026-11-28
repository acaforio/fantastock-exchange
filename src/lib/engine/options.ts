// Carte delle opzioni nel motore serale: alla chiusura della sessione centrale (e poi a sessioni alterne), subito dopo l'acquisto della sessione dopo,
// Airbag Option ai primi 2 e Autostop Option agli ultimi 2 della classifica Performance, con volatilità e premio indicativo già calcolati.
import { and, eq, inArray } from "drizzle-orm";
import { schema, type DB, type OptionOffer } from "@/db";
import { addDays, tradingDaysBetween, type ClosedDays } from "../calendar";
import type { PriceAt } from "../scoring";
import { OPTION_CARDS, isOptionCard } from "../cards-catalog";
import { newsRow, tx } from "../notice-text";
import { SIGMA_WINDOW_DAYS } from "../spikes";
import { basketSigma, optionFairPct, optionRecipients, optionSchedule, withMarkup, type OptionKind } from "../options";
import { notify, seasonLink } from "../messages";

type Season = typeof schema.seasons.$inferSelect;
type Session = typeof schema.sessions.$inferSelect;

export const optionCardsOn = (season: Season) => (season.enabledCards ?? []).some((c) => isOptionCard(c));

/** Giorni di Borsa della sessione (durata dell'opzione: dal 1° giorno alla scadenza) */
export const optionTradingDays = (session: Session, extra?: ClosedDays) => tradingDaysBetween(session.startDate, session.endDate, extra).length;

/**
 * Subito dopo l'acquisto della sessione `session`: se la sessione prima è nel calendario delle opzioni, consegna le carte.
 * Volatilità sui 3 mesi prima dell'acquisto; premio indicativo con spot = strike (il prezzo vero si fa con «Fai il prezzo»).
 */
export async function awardOptionCards(db: DB, season: Season, sessions: Session[], session: Session, day: string, priceAt: PriceAt, extra?: ClosedDays) {
  if (!optionCardsOn(season)) return;
  const prev = sessions.find((s) => s.number === session.number - 1);
  if (!prev || !optionSchedule(season.numSessions).includes(prev.number)) return;
  const enabled = new Set((season.enabledCards ?? []).filter(isOptionCard));
  // una sola consegna per sessione (il motore compra ogni sessione una volta sola, ma meglio non duplicare)
  const existing = await db
    .select({ id: schema.powerCards.id })
    .from(schema.powerCards)
    .where(and(eq(schema.powerCards.usableSessionId, session.id), inArray(schema.powerCards.type, [...OPTION_CARDS])));
  if (existing.length) return;

  const portfolios = await db
    .select()
    .from(schema.portfolios)
    .where(and(eq(schema.portfolios.sessionId, session.id), eq(schema.portfolios.status, "live")));
  if (!portfolios.length) return;
  const closedIds = sessions.filter((s) => s.number <= prev.number).map((s) => s.id);
  const [items, users, results] = await Promise.all([
    db
      .select()
      .from(schema.portfolioItems)
      .where(
        inArray(
          schema.portfolioItems.portfolioId,
          portfolios.map((p) => p.id),
        ),
      ),
    db.select({ id: schema.users.id, nickname: schema.users.nickname, createdAt: schema.users.createdAt }).from(schema.users),
    db.select().from(schema.sessionResults).where(inArray(schema.sessionResults.sessionId, closedIds)),
  ]);
  const seniority = [...users].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id - b.id).map((u) => u.id);
  const nick = (id: number) => users.find((u) => u.id === id)?.nickname ?? `#${id}`;
  // classifica Performance della stagione dopo la sessione prima = valore a inizio di questa sessione (a parità i premi, poi l'anzianità)
  const awards = optionRecipients(
    portfolios.map((p) => ({
      userId: p.userId,
      value: p.startValue ?? season.initialCapital,
      rewards: results.filter((r) => r.userId === p.userId).reduce((s, r) => s + r.reward + r.dailyReward, 0),
      seniority: seniority.indexOf(p.userId),
    })),
  );
  if (!awards.airbag.length) return;

  const days = tradingDaysBetween(addDays(day, -SIGMA_WINDOW_DAYS), day, extra);
  // con i prezzi senza vantaggio l'opzione parte dalla prima chiusura dopo l'acquisto: di solito copre dal 2° giorno
  const sessionDays = Math.max(1, optionTradingDays(session, extra) - (season.fairTiming ? 1 : 0));
  const offerOf = (userId: number, kind: OptionKind): OptionOffer | null => {
    const p = portfolios.find((x) => x.userId === userId);
    if (!p) return null;
    const holdings = items.filter((i) => i.portfolioId === p.id).map((i) => ({ symbol: i.symbol, weight: i.weight }));
    const b = basketSigma(holdings, days, priceAt, season);
    const fairPct = optionFairPct(kind, 1, b.sigma, sessionDays, season.optionRatePct);
    return {
      userId,
      portfolioId: p.id,
      strike: p.startValue ?? season.initialCapital,
      sigma: b.sigma,
      sigma3m: b.sigma3m,
      sigmaEwma: b.sigmaEwma,
      fairPct,
      premiumPct: withMarkup(fairPct, season.optionMarkupPct),
      stocks: b.stocks,
    };
  };
  const notionalOf = (userId: number) => portfolios.find((p) => p.userId === userId)?.startValue ?? season.initialCapital;
  const base = { seasonId: season.id, earnedSessionId: prev.id, usableSessionId: session.id, sourceSymbol: "" };
  const rows: (typeof schema.powerCards.$inferInsert)[] = [];
  if (enabled.has("airbag")) {
    for (const userId of awards.airbag) {
      const offer = offerOf(userId, "put");
      if (offer) rows.push({ ...base, userId, type: "airbag", notional: notionalOf(userId), sigma: offer.sigma, offers: [offer] });
    }
  }
  if (enabled.has("autostop")) {
    for (const a of awards.autostop) {
      const offers = a.refs.map((r) => offerOf(r, "call")).filter((o): o is OptionOffer => o !== null);
      if (offers.length) rows.push({ ...base, userId: a.userId, type: "autostop", notional: notionalOf(a.userId), offers });
    }
  }
  if (!rows.length) return;
  await db.insert(schema.powerCards).values(rows);
  const list = (type: "airbag" | "autostop") => rows.filter((r) => r.type === type).map((r) => nick(r.userId));
  const parts = (["airbag", "autostop"] as const)
    .filter((type) => list(type).length)
    .map((type) => ({ k: "noticeParts.optionTo", p: { icon: type === "airbag" ? "🛟" : "🧲", card: { card: type }, list: list(type).join(", ") } }));
  await db.insert(schema.events).values(newsRow(season.id, "cards", tx("news.options", { n: session.number, list: { join: parts } })));
  for (const r of rows) {
    await notify(db, [r.userId], {
      kind: "carta",
      seasonId: season.id,
      text: tx("notices.optionToDecide", { season: season.name, card: { card: r.type } }),
      link: seasonLink(season.id, "/carte"),
    });
  }
}
