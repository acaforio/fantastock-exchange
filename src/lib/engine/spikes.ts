// Scatti nel motore serale: rilevati a ogni esecuzione per la sessione in gara (si correggono da soli se Yahoo cambia un prezzo),
// con il Colpo di K. subito a chi ha l'azione e le Robin Hood a fine sessione per chi non l'aveva.
import { newsRow, tx } from "../notice-text";
import { and, eq, inArray } from "drizzle-orm";
import { schema, type DB } from "@/db";
import { prevTradingDay, tradingDaysBetween, type ClosedDays } from "../calendar";
import { computePositions, type PriceAt, type PriceRow } from "../scoring";
import { cardOptions } from "../card-effects";
import { colpoAwards, findSpikes, robinHoodShares, type Spike } from "../spikes";
import { notify, seasonLink } from "../messages";

type Season = typeof schema.seasons.$inferSelect;
type Session = typeof schema.sessions.$inferSelect;

export const spikeCardsOn = (season: Season) => (season.enabledCards ?? []).some((c) => c === "colpo" || c === "robinhood");


/** Scatti della sessione fino a `upTo` (titoli in gara giorno per giorno, compresi quelli entrati col Mercato) */
export async function computeSessionSpikes(db: DB, season: Season, session: Session, upTo: string, rows: PriceRow[], priceAt: PriceAt, extra?: ClosedDays) {
  const until = upTo < session.endDate ? upTo : session.endDate;
  const days = until >= session.startDate ? tradingDaysBetween(session.startDate, until, extra) : [];
  if (!days.length) return [];
  const portfolios = await db
    .select()
    .from(schema.portfolios)
    .where(and(eq(schema.portfolios.sessionId, session.id), eq(schema.portfolios.status, "live")));
  if (!portfolios.length) return [];
  const [items, swaps] = await Promise.all([
    db
      .select()
      .from(schema.portfolioItems)
      .where(
        inArray(
          schema.portfolioItems.portfolioId,
          portfolios.map((p) => p.id),
        ),
      ),
    db
      .select()
      .from(schema.powerCards)
      .where(and(eq(schema.powerCards.usableSessionId, session.id), eq(schema.powerCards.type, "mercato"), eq(schema.powerCards.status, "used"))),
  ]);
  const players = portfolios.map((p) => {
    const holdings = items.filter((i) => i.portfolioId === p.id).map((i) => ({ symbol: i.symbol, weight: i.weight, entryPrice: i.entryPrice, shares: i.shares }));
    const { swaps: mine = [] } = cardOptions(
      swaps.filter((c) => c.userId === p.userId),
      session,
      season,
      extra,
    );
    const positions = computePositions({ startValue: p.startValue ?? season.initialCapital, holdings, days, priceAt, swaps: mine });
    return {
      userId: p.userId,
      symbolsOn: (day: string) => {
        const i = days.indexOf(day);
        return positions.filter((x) => x.first <= i && i <= x.last).map((x) => x.symbol);
      },
    };
  });
  return findSpikes({ days, prevDay: (d) => prevTradingDay(d, extra), players, rows, priceAt, params: season });
}

/**
 * Ricalcola da capo gli scatti della sessione in gara e i Colpi di K. che ne nascono (validi per il portafoglio della sessione dopo).
 * Notizia solo per gli scatti nuovi. Da chiamare prima della chiusura della sessione.
 */
export async function syncSpikes(
  db: DB,
  season: Season,
  sessions: Session[],
  session: Session,
  upTo: string,
  rows: PriceRow[],
  priceAt: PriceAt,
  extra?: ClosedDays,
): Promise<Spike[]> {
  if (!spikeCardsOn(season)) return [];
  const spikes = await computeSessionSpikes(db, season, session, upTo, rows, priceAt, extra);
  const before = await db.select().from(schema.stockSpikes).where(eq(schema.stockSpikes.sessionId, session.id));
  await db.delete(schema.stockSpikes).where(eq(schema.stockSpikes.sessionId, session.id));
  if (spikes.length) await db.insert(schema.stockSpikes).values(spikes.map((s) => ({ sessionId: session.id, ...s })));

  // Colpo di K.: vale per il ribilanciamento della sessione dopo, finché quel portafoglio non è comprato
  const next = sessions.find((s) => s.number === session.number + 1);
  const colpoOn = season.enabledCards.includes("colpo");
  const awards = colpoOn && next && next.status === "upcoming" ? colpoAwards(spikes, session.endDate) : [];
  if (next && next.status === "upcoming") {
    await db
      .delete(schema.powerCards)
      .where(and(eq(schema.powerCards.earnedSessionId, session.id), eq(schema.powerCards.type, "colpo"), eq(schema.powerCards.status, "available")));
    if (awards.length) {
      await db.insert(schema.powerCards).values(
        awards.map((a) => ({
          seasonId: season.id,
          userId: a.userId,
          type: "colpo",
          earnedSessionId: session.id,
          usableSessionId: next.id,
          sourceSymbol: a.symbol,
          targetSymbol: a.symbol,
          startDate: a.date,
        })),
      );
    }
  }

  const fresh = spikes.filter((s) => !before.some((b) => b.date === s.date && b.symbol === s.symbol));
  if (fresh.length) {
    const users = await db.select({ id: schema.users.id, nickname: schema.users.nickname }).from(schema.users);
    const nick = (id: number) => users.find((u) => u.id === id)?.nickname ?? `#${id}`;
    const robinOn = season.enabledCards.includes("robinhood") && !!next;
    for (const s of fresh) {
      const colpo = awards.filter((a) => a.symbol === s.symbol && a.date === s.date).map((a) => nick(a.userId));
      const text = tx("news.spike", {
        symbol: s.symbol,
        day: { day: s.date },
        pct: { pct: s.dailyReturn },
        threshold: { pct: s.threshold },
        extra: { pct: s.extra },
        colpo: colpo.length ? { k: "noticeParts.spikeColpo", p: { list: colpo.join(", ") } } : "",
        robin: robinOn && s.recipients.length ? { k: "noticeParts.spikeRobin", p: { n: s.recipients.length, pct: { pct: s.extra / s.recipients.length } } } : "",
      });
      await db.insert(schema.events).values(newsRow(season.id, "spike", text));
      await notify(db, awards.filter((a) => a.symbol === s.symbol && a.date === s.date).map((a) => a.userId), {
        kind: "carta",
        seasonId: season.id,
        text: tx("notices.colpo", { season: season.name, symbol: s.symbol, pct: { pct: s.dailyReturn }, day: { day: s.date } }),
        link: seasonLink(season.id, "/carte"),
      });
    }
  }
  return spikes;
}

/** Fine sessione: una Robin Hood per giocatore con la somma delle sue quote, da giocare nel 1° giorno della sessione dopo */
export async function awardRobinHoods(db: DB, season: Season, session: Session, next: Session, nick: (id: number) => string) {
  await db
    .delete(schema.powerCards)
    .where(and(eq(schema.powerCards.earnedSessionId, session.id), eq(schema.powerCards.type, "robinhood")));
  if (!season.enabledCards.includes("robinhood")) return;
  const spikes = await db.select().from(schema.stockSpikes).where(eq(schema.stockSpikes.sessionId, session.id));
  const shares = robinHoodShares(spikes);
  if (!shares.size) return;
  // titolo d'origine: quello che ha dato la quota più grande
  const sourceOf = (userId: number) =>
    spikes.filter((s) => s.recipients.includes(userId)).sort((a, b) => b.extra / b.recipients.length - a.extra / a.recipients.length)[0]?.symbol ?? "";
  const list = [...shares.entries()].sort((a, b) => b[1] - a[1]);
  await db.insert(schema.powerCards).values(
    list.map(([userId, bonus]) => ({
      seasonId: season.id,
      userId,
      type: "robinhood",
      earnedSessionId: session.id,
      usableSessionId: next.id,
      sourceSymbol: sourceOf(userId),
      bonusPct: bonus,
    })),
  );
  await db.insert(schema.events).values(
    newsRow(season.id, "cards", tx("news.robinHoods", { n: next.number, list: { join: list.map(([u, b]) => ({ k: "noticeParts.nickPct", p: { nick: nick(u), pct: { pct: b } } })) } })),
  );
  for (const [userId, bonus] of list) {
    await notify(db, [userId], {
      kind: "carta",
      seasonId: season.id,
      text: tx("notices.robinHood", { season: season.name, pct: { pct: bonus }, n: next.number }),
      link: seasonLink(season.id, "/carte"),
    });
  }
}
