import "server-only";
// FONDO DELLA STAGIONE: fuori gara, nessuna scrittura nel database. Si ricava dai valori "senza carte" dei portafogli
// in gara (daily_snapshots.rawValue, session_results.rawEndValue): vale anche per le stagioni già giocate.
import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { translator } from "@/i18n/messages";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";
import { addDays } from "./calendar";
import { makePriceLookup } from "./scoring";
import { convertPriceAt } from "./fx";
import { loadFxContext } from "./engine/fx-context";
import { getLivePrices } from "./live";
import { fundComposition, fundSeason, fundSessionPoints, type FundLine, type FundMember, type FundPoint, type FundSeasonSummary, type FundSessionSummary } from "./fund-math";
import type { SessionRow } from "./standings";
import type { Season, Session } from "./season";

/** «Fondo Wallet Wars» / «Wallet Wars Fund» */
export const fundName = (season: Pick<Season, "name">, locale: Locale = DEFAULT_LOCALE) => translator(locale, "fund")("seasonFund", { name: season.name });
export const fundHref = (season: Pick<Season, "id">, sessionNumber?: number) => `/fondo/${season.id}${sessionNumber ? `?sessione=${sessionNumber}` : ""}`;

type SeriesPortfolio = { p: Pick<typeof schema.portfolios.$inferSelect, "id" | "status" | "startValue"> };
type Snap = { portfolioId: number; date: string; rawValue: number };

/** Il Fondo in una sessione, dai valori giornalieri già letti per la classifica (nessuna lettura in più) */
export function fundSessionFromSeries(
  portfolios: SeriesPortfolio[],
  snaps: Snap[],
  initialCapital: number,
  liveDate: string | null = null,
): { start: number; points: FundPoint[]; members: number } {
  const live = portfolios.filter((x) => x.p.status === "live");
  const members: FundMember[] = live.map((x) => ({
    startValue: x.p.startValue ?? initialCapital,
    points: snaps.filter((s) => s.portfolioId === x.p.id).map((s) => ({ date: s.date, rawValue: s.rawValue })),
  }));
  const { start, points } = fundSessionPoints(members);
  return { start, points: points.map((p) => (liveDate && p.date === liveDate ? { ...p, provisional: true } : p)), members: live.length };
}

export type FundCurrent = { sessionId: number; number: number; start: number; value: number; members: number };

/** Sessione in corso dalla sua classifica (valori senza carte dei portafogli in gara) */
export function fundCurrentFromRows(session: Pick<Session, "id" | "number">, rows: SessionRow[]): FundCurrent | null {
  const live = rows.filter((r) => r.status === "live");
  if (!live.length) return null;
  return {
    sessionId: session.id,
    number: session.number,
    start: live.reduce((s, r) => s + r.startValue, 0),
    value: live.reduce((s, r) => s + r.startValue * (1 + r.rawCumReturn), 0),
    members: live.length,
  };
}

/** Il Fondo nella stagione: sessioni concluse (session_results) + l'eventuale sessione in corso. Una sola lettura */
export async function getFundSeason(season: Season, sessions: Session[], current: FundCurrent | null): Promise<FundSeasonSummary | null> {
  const ids = sessions.map((s) => s.id);
  if (!ids.length) return null;
  const db = await getDb();
  const rows = await db
    .select({
      sessionId: schema.sessionResults.sessionId,
      startValue: schema.sessionResults.startValue,
      endValue: schema.sessionResults.endValue,
      rawEndValue: schema.sessionResults.rawEndValue,
      status: schema.portfolios.status,
    })
    .from(schema.sessionResults)
    .innerJoin(schema.portfolios, eq(schema.portfolios.id, schema.sessionResults.portfolioId))
    .where(inArray(schema.sessionResults.sessionId, ids));
  const list: FundSessionSummary[] = [];
  for (const s of sessions) {
    if (current && current.sessionId === s.id) continue;
    const mine = rows.filter((r) => r.sessionId === s.id && r.status === "live");
    if (!mine.length) continue;
    const start = mine.reduce((a, r) => a + r.startValue, 0);
    const end = mine.reduce((a, r) => a + (r.rawEndValue ?? r.endValue), 0);
    list.push({ number: s.number, start, end, ret: start > 0 ? end / start - 1 : 0, closed: true, members: mine.length });
  }
  if (current) {
    list.push({
      number: current.number,
      start: current.start,
      end: current.value,
      ret: current.start > 0 ? current.value / current.start - 1 : 0,
      closed: false,
      members: current.members,
    });
  }
  return fundSeason(list);
}

/** Composizione del Fondo in una sessione partita: titoli dei portafogli in gara, pesati sul capitale complessivo */
export async function getFundComposition(sessionId: number, initialCapital: number, userIds?: number[]): Promise<FundLine[]> {
  const db = await getDb();
  // con `userIds`: solo quei giocatori (il Fondo di un clan nell'Arena); senza: tutti, come sempre
  const portfolios = await db
    .select({ id: schema.portfolios.id, startValue: schema.portfolios.startValue })
    .from(schema.portfolios)
    .where(
      and(
        eq(schema.portfolios.sessionId, sessionId),
        eq(schema.portfolios.status, "live"),
        userIds ? inArray(schema.portfolios.userId, userIds.length ? userIds : [-1]) : undefined,
      ),
    );
  if (!portfolios.length) return [];
  const items = await db
    .select()
    .from(schema.portfolioItems)
    .where(inArray(schema.portfolioItems.portfolioId, portfolios.map((p) => p.id)));
  return fundComposition(
    portfolios.map((p) => ({
      startValue: p.startValue ?? initialCapital,
      items: items.filter((i) => i.portfolioId === p.id).map((i) => ({ symbol: i.symbol, weight: i.weight, shares: i.shares, entryPrice: i.entryPrice })),
    })),
  );
}

export type FundRow = FundLine & { price: number | null; value: number; ret: number };

/** Capitale complessivo del Fondo all'acquisto, dai pesi della composizione (peso = investito ÷ capitale) */
export function fundStartOf(lines: FundLine[]): number {
  const l = lines.find((x) => x.weight > 0);
  return l ? (l.invested * 100) / l.weight : 0;
}

/**
 * Valore e variazione di ogni titolo del Fondo nel giorno `last` (anche la foto provvisoria), con i prezzi nella valuta
 * della stagione (con l'effetto cambio il prezzo è convertito: la variazione comprende il cambio). Stesso calcolo per il
 * Fondo della stagione e per i Fondi dei Clan.
 */
export async function fundRowsAt(
  season: { fxEnabled: boolean; baseCurrency: string },
  entryDate: string,
  lines: FundLine[],
  last: { date: string; provisional?: boolean } | null,
): Promise<FundRow[]> {
  const symbols = lines.map((l) => l.symbol);
  if (!last || !symbols.length) return lines.map((l) => ({ ...l, price: l.entryPrice, value: l.invested, ret: 0 }));
  const db = await getDb();
  const from = addDays(entryDate, -10);
  const [priceRows, livePrices, fx] = await Promise.all([
    db
      .select()
      .from(schema.prices)
      .where(and(inArray(schema.prices.symbol, symbols), gte(schema.prices.date, from), lte(schema.prices.date, last.date))),
    last.provisional ? getLivePrices(symbols) : Promise.resolve([]),
    loadFxContext(db, season, symbols, from, last.date, last.provisional ? { date: last.date } : null),
  ]);
  const priceAt = convertPriceAt(makePriceLookup([...priceRows, ...livePrices.map((p) => ({ symbol: p.symbol, date: p.date, close: p.price }))]), fx);
  return lines.map((l) => {
    const price = priceAt(l.symbol, last.date) ?? l.entryPrice;
    const value = l.shares > 0 && price != null ? l.shares * price : l.invested;
    return { ...l, price, value, ret: l.entryPrice && price ? price / l.entryPrice - 1 : 0 };
  });
}

export type FundOwner = { userId: number; symbol: string; invested: number };

/**
 * Chi possiede cosa nel Fondo di un clan (solo per il proprio clan e il Master: i portafogli dei compagni si vedono a sessione partita).
 * Per ogni giocatore e titolo il capitale investito all'acquisto (capitale del portafoglio × peso).
 */
export async function getFundHoldings(sessionId: number, initialCapital: number, userIds: number[]): Promise<FundOwner[]> {
  if (!userIds.length) return [];
  const db = await getDb();
  const portfolios = await db
    .select({ id: schema.portfolios.id, userId: schema.portfolios.userId, startValue: schema.portfolios.startValue })
    .from(schema.portfolios)
    .where(and(eq(schema.portfolios.sessionId, sessionId), eq(schema.portfolios.status, "live"), inArray(schema.portfolios.userId, userIds)));
  if (!portfolios.length) return [];
  const items = await db
    .select({ portfolioId: schema.portfolioItems.portfolioId, symbol: schema.portfolioItems.symbol, weight: schema.portfolioItems.weight })
    .from(schema.portfolioItems)
    .where(inArray(schema.portfolioItems.portfolioId, portfolios.map((p) => p.id)));
  return items.map((i) => {
    const p = portfolios.find((x) => x.id === i.portfolioId)!;
    return { userId: p.userId, symbol: i.symbol, invested: ((p.startValue ?? initialCapital) * i.weight) / 100 };
  });
}
