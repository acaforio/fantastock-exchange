"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getNow } from "@/lib/clock";
import { getOpenSeasonById, getSessions, isEnrolled } from "@/lib/season";
import { seasonState } from "@/lib/season-state";
import { ensureStock, normalizeSymbol, type StockInfo } from "@/lib/stocks";
import { frozenReference, referencePortfolio } from "@/lib/portfolio";
import { colpoSymbols } from "@/lib/cards";
import { toCents, validatePortfolio, type DraftItem } from "@/lib/portfolio-rules";
import { checkMarketCap } from "@/lib/market-cap";
import { capMessage } from "@/lib/market-cap-rules";
import { exchangeLocks, frozenErrors, unknownExchangeErrors } from "@/lib/fair-timing";
import { stockRuleErrors } from "@/lib/draft-check";
import { fxSupported, fxUnsupportedMessage, moneyCurrency } from "@/lib/fx";
import { getLocale, getTranslations } from "@/i18n/server";
import { asTr } from "@/i18n/tr";

/**
 * Aggiunta di un titolo: verifica su Yahoo che sia un'azione e restituisce prezzo e logo.
 * Se il Master ha fissato una capitalizzazione minima per la stagione, la controlla qui (la ricerca non filtra nulla).
 */
export async function lookupStock(rawSymbol: string, sessionId: number): Promise<{ info?: StockInfo; error?: string }> {
  await requireUser();
  const [locale, t] = await Promise.all([getLocale(), getTranslations("portfolioActions")]);
  const symbol = normalizeSymbol(rawSymbol);
  if (!symbol) return { error: t("invalidSymbol") };
  // regole della stagione del portafoglio che si sta preparando (con più stagioni aperte ognuna ha le sue)
  const [res, season] = await Promise.all([ensureStock(symbol, await getLocale()), seasonOfSession(sessionId)]);
  if ("error" in res) return { error: res.error };
  // effetto cambio: niente titoli in valute senza un cambio affidabile
  if (season?.fxEnabled && !fxSupported(res.info.currency))
    return { error: fxUnsupportedMessage(symbol, res.info.currency, moneyCurrency(season), asTr(await getTranslations("fx"))) };
  if (season?.minMarketCap) {
    const check = await checkMarketCap(symbol, res.info.marketCap, res.info.currency, season.minMarketCap);
    if (!check.ok) return { error: capMessage(check, asTr(await getTranslations("marketCap")), locale) };
  }
  // «Prezzi senza vantaggio»: niente Borse senza calendario, niente titoli nuovi di una Borsa che ha già chiuso
  if (season?.fairTiming) {
    const [user, now, sessions] = await Promise.all([requireUser(), getNow(), getSessions(season.id)]);
    const state = seasonState(sessions, now, { fairTiming: true });
    const target = state.rebalance?.session;
    const { locks, unknown } = exchangeLocks([symbol], target?.entryDate ?? state.next?.entryDate ?? sessions[0].entryDate, now);
    if (unknown.length) return { error: unknownExchangeErrors(unknown, locale)[0] };
    if (target && locks[0]?.locked) {
      const ref = await frozenReference(sessions, target, user.id);
      if (!ref.some((i) => i.symbol === symbol)) return { error: frozenErrors([...ref, { symbol, weight: 1 }], ref, locks, state.rebalance!.deadline, locale)[0] };
    }
  }
  return { info: res.info };
}

/** Stagione aperta a cui appartiene la sessione (null se la sessione non esiste o la stagione è conclusa) */
async function seasonOfSession(sessionId: number) {
  const db = await getDb();
  const [session] = await db.select({ seasonId: schema.sessions.seasonId }).from(schema.sessions).where(eq(schema.sessions.id, sessionId));
  return session ? getOpenSeasonById(session.seasonId) : null;
}

export type SaveResult = { ok?: boolean; errors?: string[]; savedAt?: string };

export async function savePortfolio(sessionId: number, name: string, items: DraftItem[]): Promise<SaveResult> {
  const user = await requireUser();
  const [locale, t, tr] = await Promise.all([getLocale(), getTranslations("portfolioActions"), getTranslations("portfolioRules")]);
  if (user.role === "master") return { errors: [t("master")] };
  const [season, now] = await Promise.all([seasonOfSession(sessionId), getNow()]);
  if (!season) return { errors: [t("seasonClosed")] };
  const enrolled = await isEnrolled(season, user.id);
  if (!enrolled && season.mode === "arena") return { errors: [t("arenaNotRoster")] };
  const sessions = await getSessions(season.id);
  const state = seasonState(sessions, now, { fairTiming: season.fairTiming });
  const target = sessions.find((s) => s.id === sessionId);
  if (!target || state.rebalance?.session.id !== sessionId) {
    return { errors: [t("rebalanceClosed")] };
  }

  const clean = items.map((i) => ({ symbol: normalizeSymbol(String(i.symbol)) ?? "", weight: Number(i.weight) }));
  const [reference, colpi] = await Promise.all([referencePortfolio(sessions, target, user.id), colpoSymbols(user.id, target.id)]);
  const errors = validatePortfolio(String(name ?? ""), clean, {
    numStocks: season.numStocks,
    maxChanges: season.maxChanges,
    maxCashPct: season.cashMaxPct,
    previousSymbols: reference ? reference.items.map((i) => i.symbol) : null,
    // Colpo di K.: azioni da tenere con peso non inferiore a quello del portafoglio in gara
    locked: colpi.map((c) => ({ symbol: c.symbol, minWeight: reference?.items.find((i) => i.symbol === c.symbol)?.weight ?? 1 })),
  }, asTr(tr));
  if (errors.length) return { errors };

  // «Prezzi senza vantaggio»: i titoli delle Borse che hanno già chiuso restano come nell'ultima versione registrata
  if (season.fairTiming) {
    const ref = await frozenReference(sessions, target, user.id);
    const { locks, unknown } = exchangeLocks([...clean, ...ref].map((i) => i.symbol), target.entryDate, now);
    const unknownHere = unknown.filter((s) => clean.some((i) => i.symbol === s));
    const fair = [...unknownExchangeErrors(unknownHere, locale), ...frozenErrors(clean, ref, locks, state.rebalance!.deadline, locale)];
    if (fair.length) return { errors: fair };
  }

  // titoli verificati come azioni, valute ammesse con l'effetto cambio, capitalizzazione minima per le azioni nuove
  // (quelle già in gara possono restare)
  const kept = new Set(reference?.items.map((i) => i.symbol) ?? []);
  const stockErrors = await stockRuleErrors(
    season,
    clean.map((i) => i.symbol),
    clean.filter((i) => !kept.has(i.symbol)).map((i) => i.symbol),
    locale,
  );
  if (stockErrors.length) return { errors: stockErrors };

  const db = await getDb();
  await db.transaction(async (tx) => {
    // stagione con iscrizione: registrare il portafoglio vale come «Partecipo»
    if (!enrolled) await tx.insert(schema.seasonEntries).values({ seasonId: season.id, userId: user.id, joinedAt: now }).onConflictDoNothing();
    const [p] = await tx
      .insert(schema.portfolios)
      .values({ sessionId, userId: user.id, name: name.trim(), status: "draft", origin: "submitted", updatedAt: new Date() })
      .onConflictDoUpdate({
        target: [schema.portfolios.sessionId, schema.portfolios.userId],
        set: { name: name.trim(), status: "draft", origin: "submitted", updatedAt: new Date() },
      })
      .returning({ id: schema.portfolios.id });
    await tx.delete(schema.portfolioItems).where(eq(schema.portfolioItems.portfolioId, p.id));
    await tx.insert(schema.portfolioItems).values(clean.map((i) => ({ portfolioId: p.id, symbol: i.symbol, weight: toCents(i.weight) / 100 })));
    // storico delle versioni (ora del gioco): serve al motore per controllare i blocchi per Borsa
    await tx.insert(schema.portfolioVersions).values({
      sessionId,
      userId: user.id,
      savedAt: now,
      name: name.trim(),
      items: clean.map((i) => ({ symbol: i.symbol, weight: toCents(i.weight) / 100 })),
    });
  });

  revalidatePath("/portafoglio");
  revalidatePath("/");
  return { ok: true, savedAt: new Date().toISOString() };
}
