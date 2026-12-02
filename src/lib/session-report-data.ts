import "server-only";
import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { addDays, tradingDaysBetween, type ClosedDays } from "./calendar";
import { makePriceLookup, type PriceRow } from "./scoring";
import { cardOptions, cardsTouching } from "./card-effects";
import { PRICE_MARGIN_DAYS } from "./engine/engine";
import { convertPriceAt } from "./fx";
import { loadFxContext } from "./engine/fx-context";
import { getLiveInfo, getLivePrices, getLiveSnapshots } from "./live";
import { sessionReport, type ReportSession, type ReportSessionInput } from "./session-report";
import type { Season, Session } from "./season";

export type SessionReportData = {
  sessions: ReportSession[];
  stocks: Record<string, { name: string; logoUrl: string | null; currency: string }>;
  takenAt: string | null; // ora della foto provvisoria usata per la sessione in gara
  penaltyPct: number;
};

/**
 * Report sessione per sessione di un giocatore nella stagione (solo lettura).
 * `visible(session)`: quali sessioni si possono mostrare (le stesse regole della composizione e del Registro dei ribilanciamenti).
 */
export async function getSessionReport(
  userId: number,
  season: Season,
  sessions: Session[],
  upTo: string,
  extra: ClosedDays,
  visible: (s: Session) => boolean,
): Promise<SessionReportData | null> {
  const bought = sessions.filter((s) => s.entryDate <= upTo && s.startDate <= upTo).sort((a, b) => a.number - b.number);
  if (!bought.length || !bought.some(visible)) return null;
  const db = await getDb();
  const ids = bought.map((s) => s.id);
  const [rows, cards, info] = await Promise.all([
    db
      .select({ p: schema.portfolios, item: schema.portfolioItems })
      .from(schema.portfolios)
      .leftJoin(schema.portfolioItems, eq(schema.portfolioItems.portfolioId, schema.portfolios.id))
      .where(and(eq(schema.portfolios.userId, userId), inArray(schema.portfolios.sessionId, ids))),
    db
      .select()
      .from(schema.powerCards)
      .where(and(inArray(schema.powerCards.usableSessionId, ids), eq(schema.powerCards.status, "used"), eq(schema.powerCards.blocked, false))),
    getLiveInfo(season.id),
  ]);
  const ports = [...new Map(rows.map((r) => [r.p.id, r.p])).values()].filter((p) => p.status === "live" || p.status === "penalty");
  if (!ports.length) return null;
  const portIds = ports.map((p) => p.id);
  const livePort = info ? ports.find((p) => p.sessionId === info.sessionId) : undefined;
  const symbols = [
    ...new Set([...rows.flatMap((r) => (r.item ? [r.item.symbol] : [])), ...cards.flatMap((c) => (c.userId === userId && c.type === "mercato" && c.swapSymbol ? [c.swapSymbol] : []))]),
  ];
  const from = addDays(bought[0].entryDate, -PRICE_MARGIN_DAYS);
  const live = info && livePort ? info : null;
  const [snaps, liveSnaps, priceRows, livePrices, stockRows, fx] = await Promise.all([
    db
      .select({ portfolioId: schema.dailySnapshots.portfolioId, date: schema.dailySnapshots.date, value: schema.dailySnapshots.value })
      .from(schema.dailySnapshots)
      .where(and(inArray(schema.dailySnapshots.portfolioId, portIds), lte(schema.dailySnapshots.date, upTo))),
    livePort ? getLiveSnapshots([livePort.id]) : Promise.resolve([]),
    symbols.length
      ? db
          .select({ symbol: schema.prices.symbol, date: schema.prices.date, close: schema.prices.close })
          .from(schema.prices)
          .where(and(inArray(schema.prices.symbol, symbols), gte(schema.prices.date, from), lte(schema.prices.date, upTo)))
      : Promise.resolve([]),
    live && symbols.length ? getLivePrices(symbols) : Promise.resolve([]),
    symbols.length
      ? db.select({ symbol: schema.stocks.symbol, name: schema.stocks.name, logoUrl: schema.stocks.logoUrl, currency: schema.stocks.currency }).from(schema.stocks).where(inArray(schema.stocks.symbol, symbols))
      : Promise.resolve([]),
    loadFxContext(db, season, symbols, from, live?.date ?? upTo, live),
  ]);

  const prices: PriceRow[] = priceRows.map((r) => ({ symbol: r.symbol, date: r.date, close: r.close }));
  if (live) for (const lp of livePrices) if (lp.date === live.date) prices.push({ symbol: lp.symbol, date: lp.date, close: lp.price });
  const priceAt = convertPriceAt(makePriceLookup(prices), fx);

  const input: ReportSessionInput[] = bought.flatMap((s) => {
    const p = ports.find((x) => x.sessionId === s.id);
    if (!p) return [];
    const values: ReportSessionInput["values"] = snaps.filter((v) => v.portfolioId === p.id).map((v) => ({ date: v.date, value: v.value }));
    const ls = liveSnaps.find((v) => v.portfolioId === p.id);
    if (live && ls && ls.date === live.date && ls.date > (values.map((v) => v.date).sort().at(-1) ?? "")) values.push({ date: ls.date, value: ls.value, provisional: true });
    const touching = cardsTouching(
      cards.filter((c) => c.usableSessionId === s.id),
      userId,
    );
    return [
      {
        number: s.number,
        entryDate: s.entryDate,
        startDate: s.startDate,
        endDate: s.endDate,
        status: p.status as "live" | "penalty",
        copied: p.origin === "copied",
        startValue: p.startValue ?? season.initialCapital,
        items: rows.filter((r) => r.p.id === p.id && r.item).map((r) => r.item!),
        values,
        cards: cardOptions(touching, s, season, extra),
        cashRatePct: season.cashRatePct,
        sessionDays: tradingDaysBetween(s.startDate, s.endDate, extra).length,
      },
    ];
  });
  const shown = new Set(bought.filter(visible).map((s) => s.number));
  const report = sessionReport(input, priceAt).filter((r) => shown.has(r.number));
  if (!report.length) return null;
  return {
    sessions: report,
    stocks: Object.fromEntries(stockRows.map((r) => [r.symbol, { name: r.name, logoUrl: r.logoUrl, currency: r.currency }])),
    takenAt: report.some((r) => r.provisional) && live ? live.takenAt : null,
    penaltyPct: season.missingPenaltyPct,
  };
}
