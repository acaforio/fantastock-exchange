import "server-only";
import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { addDays, prevTradingDay, tradingDaysBetween, type ClosedDays } from "./calendar";
import { makePriceLookup } from "./scoring";
import { cardFrom } from "./card-effects";
import { PRICE_MARGIN_DAYS } from "./engine/engine";
import { rebalanceLog, type LogEvent, type LogSession } from "./rebalance-log";
import { convertPriceAt, toBaseHolding } from "./fx";
import { loadFxContext } from "./engine/fx-context";
import type { Season, Session } from "./season";

export type RebalanceData = { events: LogEvent[]; stocks: Record<string, { name: string; logoUrl: string | null }> };

/**
 * Registro dei ribilanciamenti di un giocatore nella stagione (solo lettura).
 * `visible(session)`: quali sessioni si possono mostrare (per gli altri giocatori solo quelle partite).
 * Nessuna lettura finché non c'è almeno un 2° acquisto.
 */
export async function getRebalanceLog(
  userId: number,
  season: Season,
  sessions: Session[],
  upTo: string,
  extra: ClosedDays,
  visible: (s: Session) => boolean,
): Promise<RebalanceData> {
  const empty: RebalanceData = { events: [], stocks: {} };
  const bought = sessions.filter((s) => s.entryDate <= upTo).sort((a, b) => a.number - b.number);
  if (bought.length < 2) return empty;
  const db = await getDb();
  const ids = bought.map((s) => s.id);
  const [rows, swaps] = await Promise.all([
    db
      .select({ sessionId: schema.portfolios.sessionId, status: schema.portfolios.status, origin: schema.portfolios.origin, startValue: schema.portfolios.startValue, item: schema.portfolioItems })
      .from(schema.portfolioItems)
      .innerJoin(schema.portfolios, eq(schema.portfolios.id, schema.portfolioItems.portfolioId))
      .where(and(eq(schema.portfolios.userId, userId), inArray(schema.portfolios.sessionId, ids))),
    db
      .select()
      .from(schema.powerCards)
      .where(and(eq(schema.powerCards.userId, userId), eq(schema.powerCards.type, "mercato"), eq(schema.powerCards.status, "used"), inArray(schema.powerCards.usableSessionId, ids))),
  ]);
  if (!rows.length) return empty;
  const symbols = [...new Set([...rows.map((r) => r.item.symbol), ...swaps.flatMap((c) => (c.swapSymbol ? [c.swapSymbol] : []))])];
  const from = addDays(bought[0].entryDate, -PRICE_MARGIN_DAYS);
  const [priceRows, stockRows, fx] = await Promise.all([
    db
      .select({ symbol: schema.prices.symbol, date: schema.prices.date, close: schema.prices.close })
      .from(schema.prices)
      .where(and(inArray(schema.prices.symbol, symbols), gte(schema.prices.date, from), lte(schema.prices.date, upTo))),
    db.select({ symbol: schema.stocks.symbol, name: schema.stocks.name, logoUrl: schema.stocks.logoUrl }).from(schema.stocks).where(inArray(schema.stocks.symbol, symbols)),
    // effetto cambio: contributi nella valuta base (null senza)
    loadFxContext(db, season, symbols, from, upTo),
  ]);

  const list: LogSession[] = bought.map((s) => {
    const mine = rows.filter((r) => r.sessionId === s.id);
    const p = mine[0];
    const last = s.endDate < upTo ? s.endDate : upTo;
    return {
      number: s.number,
      entryDate: s.entryDate,
      days: last >= s.startDate ? tradingDaysBetween(s.startDate, last, extra) : [],
      live: !!p && p.status === "live" && mine.some((r) => r.item.entryPrice != null),
      copied: p?.origin === "copied",
      startValue: p?.startValue ?? 0,
      holdings: mine.map((r) => toBaseHolding(r.item)),
      swaps: swaps
        .filter((c) => c.usableSessionId === s.id && c.targetSymbol && c.swapSymbol)
        .map((c) => {
          const from = cardFrom(c, s);
          return { sell: c.targetSymbol!, buy: c.swapSymbol!, from, tradeDate: prevTradingDay(from, extra) };
        }),
    };
  });
  const shown = new Set(bought.filter(visible).map((s) => s.number));
  const events = rebalanceLog(list, convertPriceAt(makePriceLookup(priceRows), fx), season.initialCapital).filter((e) => shown.has(e.session));
  return { events, stocks: Object.fromEntries(stockRows.map((r) => [r.symbol, { name: r.name, logoUrl: r.logoUrl }])) };
}
