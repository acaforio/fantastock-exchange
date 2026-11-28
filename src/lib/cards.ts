import { fairLatestPlay } from "./fair-timing";
import "server-only";
import { cache } from "react";
import { and, asc, desc, eq, inArray, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Session } from "./season";
import { CARDS, CARD_TYPES, cardPlayable, isCardType, isOptionCard, optionPlayable, robinHoodPlayable, type CardType } from "./cards-catalog";
import { marketCloseInstant, type ClosedDays } from "./calendar";

export type Card = typeof schema.powerCards.$inferSelect;

export type CardView = Omit<Card, "type"> & {
  type: CardType;
  // pronta da giocare · attiva da sola (Scudo, Colpo di K.) · tempo scaduto · si userà più avanti · usata · scaduta
  phase: "ready" | "active" | "missed" | "waiting" | "used" | "expired";
  earnedNumber: number;
  usableNumber: number;
  targetNickname: string | null;
  lastQuote: { id: number; number: number; expiresAt: string; validMs: number; offers: (typeof schema.optionQuotes.$inferSelect)["offers"] } | null; // opzioni: ultima richiesta di prezzo
};

/**
 * Carte del giocatore nella stagione, con lo stato di adesso. Una carta si gioca dalla sera in cui viene vinta
 * (la sessione per cui vale è già comprata) fino alla mezzanotte di New York dell'ultimo giorno di quella sessione.
 */
export async function getMyCards(userId: number, seasonId: number, sessions: Session[], now: Date, extra?: ClosedDays, fairTiming = false): Promise<CardView[]> {
  const db = await getDb();
  const cards = await db
    .select()
    .from(schema.powerCards)
    .where(and(eq(schema.powerCards.userId, userId), eq(schema.powerCards.seasonId, seasonId)))
    .orderBy(asc(schema.powerCards.id));
  const optionIds = cards.filter((c) => isOptionCard(c.type)).map((c) => c.id);
  const quotes = optionIds.length
    ? await db.select().from(schema.optionQuotes).where(inArray(schema.optionQuotes.cardId, optionIds)).orderBy(desc(schema.optionQuotes.number))
    : [];
  const targets = cards.map((c) => c.targetUserId).filter((x): x is number => x !== null);
  const users = targets.length
    ? await db.select({ id: schema.users.id, nickname: schema.users.nickname }).from(schema.users).where(inArray(schema.users.id, targets))
    : [];
  const num = (id: number) => sessions.find((s) => s.id === id)?.number ?? 0;
  return cards
    .filter((c) => isCardType(c.type))
    .map((c) => {
      const type = c.type as CardType;
      const info = CARDS[type];
      const usable = sessions.find((s) => s.id === c.usableSessionId);
      const last = quotes.find((q) => q.cardId === c.id) ?? null;
      let phase: CardView["phase"];
      // opzione: dopo la 2ª richiesta (carta già contata) si può ancora comprare finché il prezzo vale
      if (isOptionCard(type) && c.premiumPct == null && c.status !== "expired" && usable && optionPlayable(usable, now) && last && now < last.expiresAt) phase = "ready";
      else if (c.status === "used") phase = "used";
      else if (c.status === "expired" || (usable && now >= marketCloseInstant(usable.endDate))) phase = "expired";
      else if (type === "colpo") phase = "active"; // blocca il ribilanciamento della sessione per cui vale
      else if (!usable || usable.status === "upcoming") phase = "waiting";
      else if (type === "robinhood") phase = robinHoodPlayable(usable, now) ? "ready" : "missed";
      else if (isOptionCard(type)) phase = optionPlayable(usable, now) ? "ready" : "missed";
      else if (info.passive) phase = "active";
      else if (fairTiming ? now >= fairLatestPlay(usable, extra) : !cardPlayable(usable, now, extra)) phase = "missed";
      else phase = "ready";
      return {
        ...c,
        type,
        phase,
        earnedNumber: num(c.earnedSessionId),
        usableNumber: num(c.usableSessionId),
        targetNickname: users.find((u) => u.id === c.targetUserId)?.nickname ?? null,
        lastQuote: last ? { id: last.id, number: last.number, expiresAt: last.expiresAt.toISOString(), validMs: Math.max(0, last.expiresAt.getTime() - now.getTime()), offers: last.offers } : null,
      };
    });
}

/** Come getMyCards, ma letta una sola volta per pagina (menu e dashboard chiedono le stesse carte) */
export const getMyCardsForPage = cache(getMyCards);

/** Numero di carte da giocare adesso (per il badge nel menu): esclude quelle automatiche */
export async function countReadyCards(userId: number, seasonId: number | null, sessions: Session[], now: Date, extra?: ClosedDays, fairTiming = false) {
  if (!seasonId) return 0;
  return (await getMyCardsForPage(userId, seasonId, sessions, now, extra, fairTiming)).filter((c) => c.phase === "ready").length;
}

/** Giocatori che hanno già subito un attacco (Virus o Congelamento non parato) nella sessione: max 1 a testa */
export async function attackedUserIds(sessionId: number): Promise<Set<number>> {
  const db = await getDb();
  const rows = await db
    .select({ target: schema.powerCards.targetUserId })
    .from(schema.powerCards)
    .where(
      and(
        eq(schema.powerCards.usableSessionId, sessionId),
        inArray(schema.powerCards.type, ["virus", "congelamento"]),
        eq(schema.powerCards.status, "used"),
        eq(schema.powerCards.blocked, false),
      ),
    );
  return new Set(rows.map((r) => r.target).filter((x): x is number => x !== null));
}

/**
 * Classifica della sessione per gli attacchi (chi "ti sta davanti"): punteggio più alto = più avanti.
 * Con giorni di gara già elaborati vale la performance ufficiale della sessione all'ultimo giorno elaborato;
 * prima del 1° giorno vale l'ordine finale della sessione precedente (chi non c'era è in fondo).
 */
export async function sessionScores(session: Session, sessions: Session[], lastDay: string | null): Promise<{ scores: Map<number, number>; basis: "session" | "previous" }> {
  const db = await getDb();
  const scores = new Map<number, number>();
  if (lastDay && lastDay >= session.startDate) {
    const portfolios = await db
      .select({ id: schema.portfolios.id, userId: schema.portfolios.userId })
      .from(schema.portfolios)
      .where(and(eq(schema.portfolios.sessionId, session.id), inArray(schema.portfolios.status, ["live", "penalty"])));
    const snaps = portfolios.length
      ? await db
          .select({ portfolioId: schema.dailySnapshots.portfolioId, date: schema.dailySnapshots.date, cumReturn: schema.dailySnapshots.cumReturn })
          .from(schema.dailySnapshots)
          .where(and(inArray(schema.dailySnapshots.portfolioId, portfolios.map((p) => p.id)), lte(schema.dailySnapshots.date, lastDay)))
      : [];
    for (const p of portfolios) {
      const last = snaps.filter((x) => x.portfolioId === p.id).sort((a, b) => b.date.localeCompare(a.date))[0];
      scores.set(p.userId, last?.cumReturn ?? 0);
    }
    return { scores, basis: "session" };
  }
  const prev = sessions.find((s) => s.number === session.number - 1);
  if (prev) {
    const results = await db.select({ userId: schema.sessionResults.userId, rank: schema.sessionResults.rank }).from(schema.sessionResults).where(eq(schema.sessionResults.sessionId, prev.id));
    for (const r of results) scores.set(r.userId, -r.rank);
  }
  return { scores, basis: "previous" };
}

/** Il bersaglio ti sta davanti? (strettamente: a pari merito no) */
export function isAhead(scores: Map<number, number>, target: number, me: number): boolean {
  return (scores.get(target) ?? -Infinity) > (scores.get(me) ?? -Infinity);
}

/** Scudo pronto del giocatore nella sessione (para il primo attacco) */
export async function availableShield(userId: number, sessionId: number): Promise<Card | null> {
  const db = await getDb();
  const [card] = await db
    .select()
    .from(schema.powerCards)
    .where(
      and(
        eq(schema.powerCards.userId, userId),
        eq(schema.powerCards.usableSessionId, sessionId),
        eq(schema.powerCards.type, "scudo"),
        eq(schema.powerCards.status, "available"),
      ),
    )
    .limit(1);
  return card ?? null;
}

/** Carte che si attivano a scelta (Scudo e Colpo di K. sono automatiche): al massimo `MAX_PLAYED_PER_SESSION` a sessione */
export const PLAYABLE_TYPES = CARD_TYPES.filter((t) => !CARDS[t].passive);

/** Carte attivate dal giocatore nella sessione (anche un attacco parato dallo Scudo conta) */
export async function playedCount(userId: number, sessionId: number): Promise<number> {
  const db = await getDb();
  const rows = await db
    .select({ id: schema.powerCards.id })
    .from(schema.powerCards)
    .where(
      and(
        eq(schema.powerCards.userId, userId),
        eq(schema.powerCards.usableSessionId, sessionId),
        eq(schema.powerCards.status, "used"),
        inArray(schema.powerCards.type, [...PLAYABLE_TYPES]),
      ),
    );
  return rows.length;
}

/** Colpo di K.: azioni che il giocatore deve tenere nel portafoglio della sessione indicata */
export async function colpoSymbols(userId: number, sessionId: number): Promise<{ symbol: string; date: string | null }[]> {
  const db = await getDb();
  const rows = await db
    .select({ symbol: schema.powerCards.targetSymbol, date: schema.powerCards.startDate })
    .from(schema.powerCards)
    .where(
      and(
        eq(schema.powerCards.userId, userId),
        eq(schema.powerCards.usableSessionId, sessionId),
        eq(schema.powerCards.type, "colpo"),
        inArray(schema.powerCards.status, ["available", "used"]),
      ),
    );
  return rows.flatMap((r) => (r.symbol ? [{ symbol: r.symbol, date: r.date }] : []));
}

export type SpikeView = typeof schema.stockSpikes.$inferSelect & { holderNames: string[]; recipientNames: string[] };

/** Scatti delle sessioni indicate (dal più recente), con i nomi dei giocatori */
export async function getSpikes(sessionIds: number[]): Promise<SpikeView[]> {
  if (!sessionIds.length) return [];
  const db = await getDb();
  const rows = await db.select().from(schema.stockSpikes).where(inArray(schema.stockSpikes.sessionId, sessionIds));
  if (!rows.length) return [];
  const ids = [...new Set(rows.flatMap((r) => [...r.holders, ...r.recipients]))];
  const users = ids.length ? await db.select({ id: schema.users.id, nickname: schema.users.nickname }).from(schema.users).where(inArray(schema.users.id, ids)) : [];
  const nick = (id: number) => users.find((u) => u.id === id)?.nickname ?? `#${id}`;
  return rows
    .sort((a, b) => b.date.localeCompare(a.date) || a.symbol.localeCompare(b.symbol))
    .map((r) => ({ ...r, holderNames: r.holders.map(nick), recipientNames: r.recipients.map(nick) }));
}
