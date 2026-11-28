import "server-only";
import { and, desc, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getGameContext } from "./game-context";
import { tradingDaysBetween } from "./calendar";
import { engineLastDay, symbolsOf } from "./engine/engine";
import { getLiveInfo, getLivePrices } from "./live";

export type HealthCell = { close: number; source: "yahoo" | "last" | "manual" } | null;

/**
 * Salute dei prezzi della sessione in gara: per ogni titolo e ogni giorno elaborato dal motore
 * (dal giorno d'acquisto all'ultimo giorno) il prezzo salvato e la sua fonte.
 */
export async function getPriceHealth() {
  const ctx = await getGameContext();
  if (!ctx.season) return null;
  const session = ctx.sessions.find((s) => s.status === "active") ?? null;
  if (!session) return null;
  const db = await getDb();
  const [lastDay, symbols, live] = await Promise.all([engineLastDay(db, ctx.season.id), symbolsOf(db, [session.id]), getLiveInfo()]);
  const until = lastDay && lastDay < session.endDate ? lastDay : session.endDate;
  const days = lastDay && lastDay >= session.entryDate ? tradingDaysBetween(session.entryDate, until, ctx.extra) : [];
  const [rows, names, livePrices] = await Promise.all([
    days.length && symbols.length
      ? db
          .select()
          .from(schema.prices)
          .where(and(inArray(schema.prices.symbol, symbols), gte(schema.prices.date, days[0]), lte(schema.prices.date, days.at(-1)!)))
      : Promise.resolve([]),
    symbols.length ? db.select({ symbol: schema.stocks.symbol, name: schema.stocks.name }).from(schema.stocks).where(inArray(schema.stocks.symbol, symbols)) : Promise.resolve([]),
    live ? getLivePrices(symbols) : Promise.resolve([]),
  ]);
  const cell = (symbol: string, day: string): HealthCell => {
    const r = rows.find((x) => x.symbol === symbol && x.date === day);
    return r ? { close: r.close, source: r.source } : null;
  };
  return {
    season: ctx.season,
    session,
    lastDay,
    days,
    live,
    stocks: symbols.map((symbol) => ({
      symbol,
      name: names.find((n) => n.symbol === symbol)?.name ?? symbol,
      cells: days.map((d) => cell(symbol, d)),
      live: live ? (livePrices.find((p) => p.symbol === symbol && p.date === live.date)?.price ?? null) : null,
    })),
  };
}

/** Ultime correzioni dei prezzi (registro del Master) */
export async function getPriceCorrections(limit = 20) {
  const db = await getDb();
  return db
    .select({ c: schema.priceCorrections, nickname: schema.users.nickname })
    .from(schema.priceCorrections)
    .leftJoin(schema.users, eq(schema.users.id, schema.priceCorrections.userId))
    .orderBy(desc(schema.priceCorrections.id))
    .limit(limit);
}

/** Minuti trascorsi da un istante (ora reale, non quella della macchina del tempo) */
export function minutesSince(iso: string): number {
  return (Date.now() - Date.parse(iso)) / 60_000;
}
