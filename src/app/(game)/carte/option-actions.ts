"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema, type OptionQuoteOffer } from "@/db";
import { requireUser } from "@/lib/auth";
import { getNow, timeMachineEnabled } from "@/lib/clock";
import { getOpenSeasonById, getSessions } from "@/lib/season";
import { getExtraClosedDays, getSetting } from "@/lib/settings";
import { playedCount } from "@/lib/cards";
import { MAX_PLAYED_PER_SESSION, coveredDays, isOptionCard, optionPlayable } from "@/lib/cards-catalog";
import { newsRow, tx, type TextValue } from "@/lib/notice-text";
import { addDays, nyParts } from "@/lib/calendar";
import { cashAmountOf, makePriceLookup, type PriceRow } from "@/lib/scoring";
import { MAX_QUOTES, QUOTE_MINUTES, optionFairPct, withMarkup } from "@/lib/options";
import { PRICE_MARGIN_DAYS, loadPriceRows, refreshCurrentSession } from "@/lib/engine/engine";
import { fetchYahooQuotes } from "@/lib/engine/history";
import { optionTradingDays } from "@/lib/engine/options";
import { fairCardStart } from "@/lib/fair-timing";
import { baseEntryPrice, convertPriceAt, moneyCurrency } from "@/lib/fx";
import { currencyMap, fxContextFrom, fxSymbolsOf } from "@/lib/engine/fx-context";
import { getTranslations } from "@/i18n/server";

// validMs = millisecondi di validità rimasti quando il prezzo arriva al browser (con la macchina del tempo l'ora del gioco non è quella del browser)
export type OptionQuoteView = { id: number; number: number; expiresAt: string; validMs: number; offers: OptionQuoteOffer[] };
type QuoteResult = { ok?: boolean; error?: string; quote?: OptionQuoteView };

/** Carta opzione del giocatore, con la sessione per cui vale (già comprata) e i parametri della stagione */
async function optionCard(cardId: number) {
  const user = await requireUser();
  const t = await getTranslations("cardActions"); // errori nella lingua di chi gioca
  if (user.role === "master") throw new Error(t("masterNoCards"));
  const db = await getDb();
  const [card] = await db.select().from(schema.powerCards).where(eq(schema.powerCards.id, cardId));
  if (!card || card.userId !== user.id || !isOptionCard(card.type)) throw new Error(t("notFound"));
  // la stagione è quella della carta (con più stagioni aperte ognuna ha le sue carte)
  const [season, now, extra] = await Promise.all([getOpenSeasonById(card.seasonId), getNow(), getExtraClosedDays()]);
  if (!season) throw new Error(t("seasonOver"));
  const sessions = await getSessions(season.id);
  const session = sessions.find((s) => s.id === card.usableSessionId);
  if (!session || session.status !== "active") throw new Error(t("optionNotInRace"));
  if (!optionPlayable(session, now)) throw new Error(t("optionLate"));
  return { user, db, card, session, season, now, extra, t, type: card.type as "airbag" | "autostop" };
}

/**
 * «Fai il prezzo»: valore del momento di ogni portafoglio sottostante (prezzi Yahoo freschi; con la macchina del tempo l'ultima chiusura),
 * prezzo Black & Scholes con lo strike fisso e la volatilità calcolata all'assegnazione. Al massimo 2 richieste: la 2ª conta come carta usata.
 */
export async function quoteOption(cardId: number, confirmFinal = false): Promise<QuoteResult> {
  try {
    const { user, db, card, session, season, now, extra, type, t } = await optionCard(cardId);
    if (card.premiumPct != null) return { error: t("alreadyBought") };
    if (card.quotesUsed >= MAX_QUOTES || card.status !== "available") return { error: t("quotesUsed", { max: MAX_QUOTES }) };
    const final = card.quotesUsed + 1 === MAX_QUOTES;
    if (final && !confirmFinal) return { error: t("confirmFinal") };
    if ((await playedCount(user.id, session.id)) >= MAX_PLAYED_PER_SESSION)
      return { error: t("maxUsed", { max: MAX_PLAYED_PER_SESSION }) };
    const offers = card.offers ?? [];
    if (!offers.length) return { error: t("noOffers") };

    // portafogli sottostanti: titoli, quote e valore a inizio sessione
    const portfolios = await db
      .select()
      .from(schema.portfolios)
      .where(
        inArray(
          schema.portfolios.id,
          offers.map((o) => o.portfolioId),
        ),
      );
    const items = await db
      .select()
      .from(schema.portfolioItems)
      .where(
        inArray(
          schema.portfolioItems.portfolioId,
          offers.map((o) => o.portfolioId),
        ),
      );
    const symbols = [...new Set(items.map((i) => i.symbol))];
    const today = nyParts(now).date;
    // effetto cambio: anche i cambi (fixing e quotazione del momento), valori nella valuta base
    const fxSyms = await fxSymbolsOf(db, season, symbols);
    const rows: PriceRow[] = (await loadPriceRows(db, [...symbols, ...fxSyms], addDays(session.entryDate, -PRICE_MARGIN_DAYS), today)).map((r) => ({
      symbol: r.symbol,
      date: r.date,
      close: r.close,
    }));
    const simulated = timeMachineEnabled() && !!(await getSetting("simulated_now", null));
    // con i prezzi senza vantaggio niente quotazioni in diretta: l'opzione parte dalla prima chiusura dopo l'acquisto (at the money)
    if (!simulated && !season.fairTiming) {
      try {
        // un titolo che sta già trattando il giorno dopo (Asia di notte) resta all'ultima chiusura
        const quotes = (await fetchYahooQuotes([...symbols, ...fxSyms])).filter((q) => q.date && q.date <= today);
        for (const q of quotes) rows.push({ symbol: q.symbol, date: today, close: q.price });
      } catch {
        return { error: t("yahooDown") };
      }
    }
    const priceAt = convertPriceAt(makePriceLookup(rows), fxContextFrom(season, await currencyMap(db, symbols), rows));
    const days = optionTradingDays(session, extra);
    const kind = type === "airbag" ? "put" : "call";
    const quoteOffers: OptionQuoteOffer[] = offers.map((o) => {
      const p = portfolios.find((x) => x.id === o.portfolioId);
      const start = p?.startValue ?? o.strike;
      const mine = items.filter((i) => i.portfolioId === o.portfolioId);
      const fwd = season.fairTiming ? fairCardStart(mine.map((i) => i.symbol), now, extra) : null;
      if (season.fairTiming && (!fwd || fwd.start > session.endDate)) throw new Error(t("optionTooLate"));
      const prices = mine.map((i) => ({ symbol: i.symbol, price: priceAt(i.symbol, today) ?? baseEntryPrice(i) ?? 0 }));
      // valore attuale del portafoglio, liquidità compresa (a valore costante)
      const spot = mine.reduce((s, i) => {
        const price = priceAt(i.symbol, today);
        const entry = baseEntryPrice(i);
        return s + (i.shares != null && entry != null ? i.shares * (price ?? entry) : (start * i.weight) / 100);
      }, cashAmountOf(start, mine));
      if (fwd) {
        // at the money sui giorni davvero coperti: lo strike sarà il valore alla chiusura del giorno base
        const fairPct = optionFairPct(kind, 1, o.sigma, coveredDays(fwd.start, session, extra), season.optionRatePct);
        return { userId: o.userId, spot, strike: spot, sigma: o.sigma, fairPct, premiumPct: withMarkup(fairPct, season.optionMarkupPct), prices, base: fwd.base, start: fwd.start };
      }
      const fairPct = optionFairPct(kind, o.strike > 0 ? spot / o.strike : 1, o.sigma, days, season.optionRatePct);
      return { userId: o.userId, spot, strike: o.strike, sigma: o.sigma, fairPct, premiumPct: withMarkup(fairPct, season.optionMarkupPct), prices };
    });

    const number = card.quotesUsed + 1;
    const expiresAt = new Date(now.getTime() + QUOTE_MINUTES * 60_000);
    const [row] = await db.insert(schema.optionQuotes).values({ cardId: card.id, number, expiresAt, offers: quoteOffers, createdAt: now }).returning();
    // la 2ª richiesta conta subito come carta usata (anche se poi non compri)
    await db
      .update(schema.powerCards)
      .set(final ? { quotesUsed: number, status: "used", usedAt: now, startDate: session.startDate } : { quotesUsed: number })
      .where(eq(schema.powerCards.id, card.id));
    revalidatePath("/carte");
    return { ok: true, quote: { id: row.id, number, expiresAt: expiresAt.toISOString(), validMs: QUOTE_MINUTES * 60_000, offers: quoteOffers } };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** Compra l'opzione al prezzo dell'ultima richiesta (entro 5 minuti); per l'Autostop con il portafoglio di riferimento scelto */
export async function buyOption(cardId: number, quoteId: number, refUserId?: number): Promise<{ ok?: boolean; error?: string }> {
  try {
    const { user, db, card, session, season, now, extra, type, t } = await optionCard(cardId);
    if (card.premiumPct != null) return { error: t("alreadyBought") };
    const [quote] = await db.select().from(schema.optionQuotes).where(eq(schema.optionQuotes.cardId, card.id)).orderBy(desc(schema.optionQuotes.number)).limit(1);
    if (!quote || quote.id !== quoteId) return { error: t("quoteInvalid") };
    if (now.getTime() > quote.expiresAt.getTime()) return { error: t("quoteExpired", { min: QUOTE_MINUTES, more: quote.number < MAX_QUOTES ? t("quoteExpiredMore") : "" }) };
    if (quote.number < MAX_QUOTES) {
      // 1ª richiesta: la carta conta solo adesso
      if (card.status !== "available") return { error: t("usedOrExpired") };
      if ((await playedCount(user.id, session.id)) >= MAX_PLAYED_PER_SESSION) return { error: t("maxUsed", { max: MAX_PLAYED_PER_SESSION }) };
    }
    const offer = type === "airbag" ? quote.offers[0] : quote.offers.find((o) => o.userId === refUserId);
    if (!offer) return { error: t("pickAutostop") };
    // partenza differita: se nel frattempo una Borsa del sottostante ha chiuso, il prezzo fatto non vale più
    if (season.fairTiming && offer.start) {
      const symbols = (await db.select({ symbol: schema.portfolioItems.symbol }).from(schema.portfolioItems).where(eq(schema.portfolioItems.portfolioId, card.offers?.find((o) => o.userId === offer.userId)?.portfolioId ?? -1))).map((r) => r.symbol);
      const fwd = fairCardStart(symbols, now, extra);
      if (!fwd || fwd.start !== offer.start) return { error: t("exchangeClosed") };
    }

    await db
      .update(schema.powerCards)
      .set({
        status: "used",
        premiumPct: offer.premiumPct,
        sigma: offer.sigma,
        targetUserId: type === "autostop" ? offer.userId : null,
        startDate: offer.start ?? session.startDate,
        usedAt: now,
      })
      .where(and(eq(schema.powerCards.id, card.id), eq(schema.powerCards.userId, user.id)));

    const notional = card.notional ?? 0;
    const premium: TextValue = { k: "noticeParts.premium", p: { pct: { dec: offer.premiumPct * 100 }, money: { money: notional * offer.premiumPct, cur: moneyCurrency(season) } } };
    let text = tx("news.airbag", { nick: user.nickname, card: { cardUp: "airbag" }, premium });
    if (type === "autostop") {
      const [ref] = await db.select({ nickname: schema.users.nickname }).from(schema.users).where(eq(schema.users.id, offer.userId));
      text = tx("news.autostop", { nick: user.nickname, card: { cardUp: "autostop" }, ref: ref?.nickname ?? "?", premium });
    }
    await db.insert(schema.events).values(newsRow(season.id, "card", text));
    await refreshCurrentSession(db, session.id, await getExtraClosedDays());
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
