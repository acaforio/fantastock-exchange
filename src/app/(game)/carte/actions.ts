"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getNow } from "@/lib/clock";
import { getOpenSeasonById, getSessions } from "@/lib/season";
import { notify, seasonLink } from "@/lib/messages";
import { getPortfolio } from "@/lib/portfolio";
import { attackedUserIds, availableShield, isAhead, playedCount, sessionScores } from "@/lib/cards";
import { getExtraClosedDays } from "@/lib/settings";
import { PRICE_MARGIN_DAYS, engineLastDay, refreshCurrentSession, savePrices } from "@/lib/engine/engine";
import { fetchYahooHistory } from "@/lib/engine/history";
import { CARDS, MAX_PLAYED_PER_SESSION, cardPlayable, cardStartDate, coveredDays, isCardType, parachuteFloor, robinHoodPlayable, type CardType } from "@/lib/cards-catalog";
import { composeAfterSwaps } from "@/lib/card-effects";
import { addDays, nyParts, prevTradingDay } from "@/lib/calendar";
import { ensureStock, normalizeSymbol } from "@/lib/stocks";
import { checkMarketCap } from "@/lib/market-cap";
import { capMessage } from "@/lib/market-cap-rules";
import { fxSupported, fxUnsupportedMessage, moneyCurrency } from "@/lib/fx";
import { getLocale, getTranslations } from "@/i18n/server";
import { asTr } from "@/i18n/tr";
import { fairCardStart } from "@/lib/fair-timing";
import { newsRow, tx, type StoredText, type TextValue } from "@/lib/notice-text";
import { exchangeName, exchangeOf } from "@/lib/exchanges";

/** Errori delle mosse nella lingua di chi gioca */
const errors = () => getTranslations("cardActions");

type Result = { ok?: boolean; error?: string; blocked?: boolean };

/**
 * Carta giocabile adesso dal giocatore: sua, disponibile, con la sessione per cui vale già comprata
 * e almeno un giorno di Borsa ancora da coprire (vale dal giorno dopo la giocata fino a fine sessione).
 */
async function playableCard(cardId: number) {
  const user = await requireUser();
  const [t, locale] = await Promise.all([errors(), getLocale()]);
  if (user.role === "master") throw new Error(t("masterNoCards"));
  const db = await getDb();
  const [card] = await db.select().from(schema.powerCards).where(eq(schema.powerCards.id, cardId));
  if (!card || card.userId !== user.id || !isCardType(card.type)) throw new Error(t("notFound"));
  // la stagione è quella della carta (con più stagioni aperte ognuna ha le sue carte)
  const [season, now, extra] = await Promise.all([getOpenSeasonById(card.seasonId), getNow(), getExtraClosedDays()]);
  if (!season) throw new Error(t("seasonOver"));
  const sessions = await getSessions(season.id);
  const type = card.type as CardType;
  if (CARDS[type].passive) throw new Error(t("passive"));
  if (card.status !== "available") throw new Error(t("usedOrExpired"));
  const current = sessions.find((s) => s.id === card.usableSessionId);
  if (!current || current.status !== "active") throw new Error(t("notBought"));
  if (type === "robinhood") {
    if (!robinHoodPlayable(current, now)) throw new Error(t("robinLate"));
  } else if (!season.fairTiming && !cardPlayable(current, now, extra)) throw new Error(t("late"));
  if ((await playedCount(user.id, current.id)) >= MAX_PLAYED_PER_SESSION)
    throw new Error(t("maxPlayed", { max: MAX_PLAYED_PER_SESSION }));
  /**
   * Da quando vale la carta giocata adesso. Con «Prezzi senza vantaggio» parte dalla prima chiusura, dopo la giocata, della Borsa
   * dei titoli coinvolti (la più tarda se sono più di uno) e vale dal giorno di Borsa dopo; altrimenti dal prossimo giorno di Borsa.
   */
  const timing = (symbols: string[]) => {
    let from = cardStartDate(now, extra);
    let base: string | null = null;
    if (season.fairTiming) {
      const fwd = fairCardStart(symbols, now, extra);
      const names = [...new Set(symbols.map((s) => exchangeOf(s)).map((m) => (m ? exchangeName(m, locale) : "?")))].join(t("and"));
      if (!fwd) throw new Error(t("unknownExchange"));
      if (fwd.start > current.endDate) throw new Error(t("tooLate", { symbols: symbols.join(t("and")), exchanges: names }));
      from = fwd.start;
      base = fwd.base;
    }
    const days = coveredDays(from, current, extra);
    // periodo coperto, scritto nella lingua di chi legge la notizia o il messaggio
    const period: TextValue = { k: "cardsPage.period", p: { start: base ? { k: "cardsPage.periodStart", p: { date: { day: base } } } : "", from: { day: from }, days } };
    return { from, period };
  };
  return { user, db, card, type, current, sessions, season, now, extra, timing, t };
}

/** Composizione attuale del portafoglio in gara (con l'eventuale sostituzione del Mercato) */
async function currentSymbols(sessionId: number, userId: number) {
  const db = await getDb();
  const portfolio = await getPortfolio(sessionId, userId);
  if (!portfolio || portfolio.status !== "live") return null;
  const swaps = await db
    .select()
    .from(schema.powerCards)
    .where(
      and(eq(schema.powerCards.usableSessionId, sessionId), eq(schema.powerCards.userId, userId), eq(schema.powerCards.type, "mercato"), eq(schema.powerCards.status, "used")),
    );
  return composeAfterSwaps(portfolio.items, swaps).map((i) => i.symbol);
}

/** Titoli venduti con il Mercato di riparazione in questa sessione (contano fino al giorno della sostituzione) */
async function soldSymbols(sessionId: number, userId: number) {
  const db = await getDb();
  const swaps = await db
    .select({ symbol: schema.powerCards.targetSymbol })
    .from(schema.powerCards)
    .where(
      and(eq(schema.powerCards.usableSessionId, sessionId), eq(schema.powerCards.userId, userId), eq(schema.powerCards.type, "mercato"), eq(schema.powerCards.status, "used")),
    );
  return swaps.map((s) => s.symbol).filter((s): s is string => !!s);
}

async function afterPlay(sessionId: number) {
  const db = await getDb();
  await refreshCurrentSession(db, sessionId, await getExtraClosedDays());
  revalidatePath("/", "layout");
}

async function news(seasonId: number, text: StoredText) {
  const db = await getDb();
  await db.insert(schema.events).values(newsRow(seasonId, "card", text));
}

/** Jolly o Paracadute su un'azione del proprio portafoglio */
export async function playOwnStockCard(cardId: number, symbol: string): Promise<Result> {
  try {
    const { user, db, card, type, current, season, timing, extra, t } = await playableCard(cardId);
    if (type !== "jolly" && type !== "paracadute") return { error: t("wrongMove") };
    const symbols = await currentSymbols(current.id, user.id);
    if (!symbols || !symbols.includes(symbol)) return { error: t("pickOwn") };
    const { from, period } = timing([symbol]);
    const already = await db
      .select({ id: schema.powerCards.id })
      .from(schema.powerCards)
      .where(
        and(
          eq(schema.powerCards.userId, user.id),
          eq(schema.powerCards.usableSessionId, current.id),
          eq(schema.powerCards.type, type),
          eq(schema.powerCards.status, "used"),
          eq(schema.powerCards.targetSymbol, symbol),
        ),
      );
    if (already.length) return { error: t("alreadyOn", { symbol }) };

    await db.update(schema.powerCards).set({ status: "used", targetSymbol: symbol, startDate: from, usedAt: new Date() }).where(eq(schema.powerCards.id, card.id));
    const floor = parachuteFloor(season, coveredDays(from, current, extra)) * 100;
    await news(
      season.id,
      type === "jolly"
        ? tx("news.jolly", { nick: user.nickname, symbol, period })
        : tx("news.parachute", { nick: user.nickname, symbol, period, pct: { n2: floor } }),
    );
    await afterPlay(current.id);
    return { ok: true };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** Virus o Congelamento contro un avversario che ti sta davanti nella classifica della sessione */
export async function playAttackCard(cardId: number, targetUserId: number, symbol?: string): Promise<Result> {
  try {
    const { user, db, card, type, current, sessions, season, timing, t } = await playableCard(cardId);
    if (type !== "virus" && type !== "congelamento") return { error: t("wrongMove") };
    if (targetUserId === user.id) return { error: t("notSelf") };
    const targetSymbols = await currentSymbols(current.id, targetUserId);
    if (!targetSymbols) return { error: t("targetNoPortfolio") };
    if ((await attackedUserIds(current.id)).has(targetUserId)) return { error: t("targetAttacked") };

    // solo contro chi ti sta davanti nella classifica della sessione (prima del 1° giorno: quella della sessione precedente)
    const { scores } = await sessionScores(current, sessions, await engineLastDay(db, season.id));
    if (!isAhead(scores, targetUserId, user.id)) return { error: t("onlyAhead") };

    if (type === "congelamento" && (!symbol || !targetSymbols.includes(symbol))) return { error: t("pickTargetStock") };
    // Virus: contano tutte le Borse del portafoglio del bersaglio (anche il titolo venduto con un suo Mercato); Congelamento: il titolo colpito
    const { from, period } = timing(type === "virus" ? [...targetSymbols, ...(await soldSymbols(current.id, targetUserId))] : [symbol!]);

    const [victim] = await db.select({ nickname: schema.users.nickname }).from(schema.users).where(eq(schema.users.id, targetUserId));
    const name = victim?.nickname ?? "?";

    // lo Scudo del bersaglio para il primo attacco
    const shield = await availableShield(targetUserId, current.id);
    if (shield) {
      await db
        .update(schema.powerCards)
        .set({ status: "used", targetUserId, targetSymbol: symbol ?? null, startDate: from, blocked: true, usedAt: new Date() })
        .where(eq(schema.powerCards.id, card.id));
      await db.update(schema.powerCards).set({ status: "used", targetUserId: user.id, usedAt: new Date() }).where(eq(schema.powerCards.id, shield.id));
      const what: TextValue = { k: type === "virus" ? "noticeParts.whatVirus" : "noticeParts.whatFreeze" };
      await news(season.id, tx("news.shield", { target: name, what, nick: user.nickname }));
      await notify(db, [targetUserId], {
        kind: "attacco",
        seasonId: season.id,
        text: tx("notices.shieldBlockedYou", { season: season.name, what, nick: user.nickname }),
        link: seasonLink(season.id, "/carte"),
      });
      await notify(db, [user.id], { kind: "attacco", seasonId: season.id, text: tx("notices.shieldBlockedAttacker", { season: season.name, what, target: name }), link: "/carte" });
      revalidatePath("/", "layout");
      return { ok: true, blocked: true };
    }

    await db
      .update(schema.powerCards)
      .set({ status: "used", targetUserId, targetSymbol: symbol ?? null, startDate: from, usedAt: new Date() })
      .where(eq(schema.powerCards.id, card.id));
    await news(
      season.id,
      type === "virus"
        ? tx("news.virus", { nick: user.nickname, target: name, period })
        : tx("news.freeze", { nick: user.nickname, symbol: symbol ?? "", target: name, period }),
    );
    await notify(db, [targetUserId], {
      kind: "attacco",
      seasonId: season.id,
      text:
        type === "virus"
          ? tx("notices.virusHit", { season: season.name, nick: user.nickname, period })
          : tx("notices.freezeHit", { season: season.name, nick: user.nickname, symbol: symbol ?? "", period }),
      link: seasonLink(season.id, "/portafoglio"),
    });
    await afterPlay(current.id);
    return { ok: true };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/**
 * Mercato di riparazione: vendi un'azione e con tutto il ricavato ne compri un'altra, alla chiusura di oggi (giorno di New York);
 * la nuova conta dal giorno di Borsa dopo. Non si può vendere un'azione colpita da una carta in questa sessione.
 */
export async function playMarketSwap(cardId: number, sell: string, rawBuy: string): Promise<Result> {
  try {
    const { user, db, card, type, current, season, timing, now, extra, t } = await playableCard(cardId);
    if (type !== "mercato") return { error: t("wrongMove") };
    const symbols = await currentSymbols(current.id, user.id);
    if (!symbols || !symbols.includes(sell)) return { error: t("pickSell") };
    const buy = normalizeSymbol(rawBuy);
    if (!buy) return { error: t("badSymbol") };
    if (symbols.includes(buy)) return { error: t("alreadyOwned", { symbol: buy }) };

    const touched = await db
      .select()
      .from(schema.powerCards)
      .where(and(eq(schema.powerCards.usableSessionId, current.id), eq(schema.powerCards.status, "used"), eq(schema.powerCards.blocked, false)));
    const hit = touched.some(
      (c) =>
        c.targetSymbol === sell &&
        (((c.type === "jolly" || c.type === "paracadute" || c.type === "robinhood") && c.userId === user.id) ||
          ((c.type === "congelamento" || c.type === "virus") && c.targetUserId === user.id)),
    );
    if (hit) return { error: t("hitSell", { symbol: sell }) };
    // Colpo di K. guadagnato in questa sessione: l'azione va tenuta
    const colpo = await db
      .select({ id: schema.powerCards.id })
      .from(schema.powerCards)
      .where(
        and(
          eq(schema.powerCards.earnedSessionId, current.id),
          eq(schema.powerCards.userId, user.id),
          eq(schema.powerCards.type, "colpo"),
          eq(schema.powerCards.targetSymbol, sell),
        ),
      );
    if (colpo.length) return { error: t("colpoSell", { symbol: sell }) };

    const stock = await ensureStock(buy, await getLocale());
    if ("error" in stock) return { error: stock.error };
    if (season.fxEnabled && !fxSupported(stock.info.currency)) return { error: fxUnsupportedMessage(buy, stock.info.currency, moneyCurrency(season), asTr(await getTranslations("fx"))) };
    if (season.minMarketCap) {
      const check = await checkMarketCap(buy, stock.info.marketCap, stock.info.currency, season.minMarketCap);
      if (!check.ok) return { error: capMessage(check, asTr(await getTranslations("marketCap")), await getLocale()) };
    }

    // vendita e acquisto alle chiusure dello stesso giorno: con i prezzi senza vantaggio, il primo in cui entrambe le Borse chiudono dopo la giocata
    const { from, period } = timing([sell, buy]);

    // prezzi del titolo nuovo subito nel database (servono per la sostituzione e per le foto provvisorie)
    try {
      const tradeDate = prevTradingDay(from, extra);
      const today = nyParts(now).date;
      const rows = await fetchYahooHistory(buy, addDays(current.entryDate, -PRICE_MARGIN_DAYS), today > tradeDate ? today : tradeDate);
      if (rows.length) await savePrices(db, rows);
    } catch {
      // il motore li scarica comunque alla prossima esecuzione
    }

    await db
      .update(schema.powerCards)
      .set({ status: "used", targetSymbol: sell, swapSymbol: buy, startDate: from, usedAt: new Date() })
      .where(eq(schema.powerCards.id, card.id));
    await news(season.id, tx("news.market", { nick: user.nickname, sold: sell, bought: buy, period }));
    await afterPlay(current.id);
    return { ok: true };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** Robin Hood: la quota di extra-rendimento va a un'azione del proprio portafoglio e conta alla fine della sessione */
export async function playRobinHood(cardId: number, symbol: string): Promise<Result> {
  try {
    const { user, db, card, type, current, season, t } = await playableCard(cardId);
    if (type !== "robinhood") return { error: t("wrongMove") };
    const symbols = await currentSymbols(current.id, user.id);
    if (!symbols || !symbols.includes(symbol)) return { error: t("pickOwn") };
    await db
      .update(schema.powerCards)
      .set({ status: "used", targetSymbol: symbol, startDate: current.startDate, usedAt: new Date() })
      .where(eq(schema.powerCards.id, card.id));
    await news(season.id, tx("news.robin", { nick: user.nickname, symbol, quota: { pct: card.bonusPct ?? 0 } }));
    await afterPlay(current.id);
    return { ok: true };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
