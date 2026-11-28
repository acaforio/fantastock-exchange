"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq, lt, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireMaster } from "@/lib/auth";
import { getExtraClosedDays, setSetting } from "@/lib/settings";
import { validateSchedule } from "@/lib/schedule";
import { addDays, isTradingDay } from "@/lib/calendar";
import { getFormat, getLocale, getTranslations } from "@/i18n/server";
import { LOCALE_INFO } from "@/i18n/locales";
import { asTr } from "@/i18n/tr";
import { renderText, tx, type StoredText } from "@/lib/notice-text";
import { getGameContext } from "@/lib/game-context";
import { PRICE_MARGIN_DAYS, addEvent, engineLastDay, refreshCurrentSession, savePrices, symbolsOf } from "@/lib/engine/engine";
import { fetchYahooHistory } from "@/lib/engine/history";
import { runEngineNow, takeLivePhotoNow } from "@/lib/engine/run";

type Msg = { ok?: string; error?: string };

const parseNumber = (v: FormDataEntryValue | null) => Number(String(v ?? "").trim().replace(",", "."));

export async function saveSchedule(_prev: unknown, formData: FormData): Promise<Msg> {
  await requireMaster();
  const list = (name: string) => formData.getAll(name).map(String);
  const [t, ts] = await Promise.all([getTranslations("masterPrices"), getTranslations("schedule")]);
  const res = validateSchedule({
    officialTime: String(formData.get("officialTime") ?? ""),
    checkTimes: list("checkTimes"),
    closeWaitHours: parseNumber(formData.get("closeWaitHours")),
  }, asTr(ts));
  if ("error" in res) return { error: res.error };
  await setSetting("market_schedule", res.schedule);
  revalidatePath("/master/prezzi");
  return { ok: t("saved") };
}

/** Esito del motore o della foto nella lingua del Master (il testo italiano resta la riserva) */
async function resultMsg(r: { ok: boolean; message: string; text?: StoredText }): Promise<Msg> {
  const text = (r.text && renderText(await getLocale(), r.text)) ?? r.message;
  return r.ok ? { ok: text } : { error: text };
}

export async function livePhotoAction(): Promise<Msg> {
  await requireMaster();
  const r = await takeLivePhotoNow();
  revalidatePath("/", "layout");
  return resultMsg(r);
}

export async function refreshPricesAction(): Promise<Msg> {
  await requireMaster();
  const r = await runEngineNow();
  revalidatePath("/", "layout");
  return resultMsg(r);
}

/** Sessione in gara e giorni correggibili (dal giorno d'acquisto all'ultimo giorno elaborato) */
async function correctable() {
  const ctx = await getGameContext();
  const session = ctx.sessions.find((s) => s.status === "active");
  if (!ctx.season || !session) return null;
  const db = await getDb();
  const lastDay = await engineLastDay(db, ctx.season.id);
  if (!lastDay || lastDay < session.entryDate) return null;
  const until = lastDay < session.endDate ? lastDay : session.endDate;
  return { db, season: ctx.season, session, from: session.entryDate, until, symbols: await symbolsOf(db, [session.id]), extra: ctx.extra };
}

/**
 * Dopo una correzione: ricalcolo della sessione in gara della stagione mostrata e delle sessioni in gara
 * delle altre stagioni aperte che hanno lo stesso titolo (il prezzo è uno solo per tutte)
 */
async function refreshHolders(db: Awaited<ReturnType<typeof getDb>>, sessionId: number, symbol: string) {
  const extra = await getExtraClosedDays();
  const others = await db
    .selectDistinct({ id: schema.portfolios.sessionId })
    .from(schema.portfolioItems)
    .innerJoin(schema.portfolios, eq(schema.portfolios.id, schema.portfolioItems.portfolioId))
    .innerJoin(schema.sessions, eq(schema.sessions.id, schema.portfolios.sessionId))
    .where(and(eq(schema.portfolioItems.symbol, symbol), eq(schema.sessions.status, "active"), ne(schema.sessions.id, sessionId)));
  for (const id of [sessionId, ...others.map((o) => o.id)]) await refreshCurrentSession(db, id, extra);
}

export type YahooCheckRow ={ symbol: string; stored: number | null; source: string | null; yahoo: number | null };

/** Confronto tra i prezzi salvati e quelli che Yahoo dà adesso per un giorno */
export async function checkYahoo(_prev: unknown, formData: FormData): Promise<{ error?: string; date?: string; rows?: YahooCheckRow[] }> {
  await requireMaster();
  const c = await correctable();
  const [t, f] = await Promise.all([getTranslations("masterPrices"), getFormat()]);
  if (!c) return { error: t("noCorrectable") };
  const date = String(formData.get("date") ?? "");
  if (date < c.from || date > c.until) return { error: t("pickDay", { from: f.fmtDate(c.from, true), to: f.fmtDate(c.until, true) }) };
  const stored = await c.db.select().from(schema.prices).where(eq(schema.prices.date, date));
  const rows: YahooCheckRow[] = [];
  const queue = [...c.symbols];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let symbol = queue.shift(); symbol; symbol = queue.shift()) {
        const s = stored.find((x) => x.symbol === symbol);
        let yahoo: number | null = null;
        try {
          yahoo = (await fetchYahooHistory(symbol, addDays(date, -7), date)).find((r) => r.date === date)?.close ?? null;
        } catch {
          yahoo = null;
        }
        rows.push({ symbol, stored: s?.close ?? null, source: s?.source ?? null, yahoo });
      }
    }),
  );
  rows.sort((a, b) => a.symbol.localeCompare(b.symbol));
  return { date, rows };
}

export async function setManualPrice(_prev: unknown, formData: FormData): Promise<Msg> {
  const master = await requireMaster();
  const c = await correctable();
  const [t, f] = await Promise.all([getTranslations("masterPrices"), getFormat()]);
  if (!c) return { error: t("nothingToFix") };
  const symbol = String(formData.get("symbol") ?? "");
  const date = String(formData.get("date") ?? "");
  const mode = String(formData.get("mode") ?? "price");
  const value = parseNumber(formData.get("value"));
  const note = String(formData.get("note") ?? "").trim().slice(0, 200) || null;
  if (!c.symbols.includes(symbol)) return { error: t("pickStock") };
  if (date < c.from || date > c.until || !isTradingDay(date, c.extra)) return { error: t("pickTradingDay", { from: f.fmtDate(c.from, true), to: f.fmtDate(c.until, true) }) };
  if (!Number.isFinite(value)) return { error: t("badValue") };

  const [existing] = await c.db.select().from(schema.prices).where(and(eq(schema.prices.symbol, symbol), eq(schema.prices.date, date)));
  let price = value;
  if (mode === "pct") {
    const [prev] = await c.db
      .select()
      .from(schema.prices)
      .where(and(eq(schema.prices.symbol, symbol), lt(schema.prices.date, date)))
      .orderBy(desc(schema.prices.date))
      .limit(1);
    if (!prev) return { error: t("noPrev") };
    if (value <= -100) return { error: t("pctTooLow") };
    price = prev.close * (1 + value / 100);
  }
  if (!(price > 0)) return { error: t("pricePositive") };

  await c.db
    .insert(schema.prices)
    .values({ symbol, date, close: price, source: "manual" })
    .onConflictDoUpdate({ target: [schema.prices.symbol, schema.prices.date], set: { close: price, source: "manual" } });
  await c.db.insert(schema.priceCorrections).values({ symbol, date, action: "manual", oldClose: existing?.close ?? null, newClose: price, note, userId: master.id });
  await addEvent(
    c.db,
    c.season.id,
    "correction",
    tx("news.priceFixed", {
      symbol,
      day: { day: date },
      before: existing ? { p4: existing.close } : { k: "noticeParts.missing" },
      price: { p4: price },
      note: note ? { k: "noticeParts.note", p: { note } } : "",
    }),
  );
  await refreshHolders(c.db, c.session.id, symbol);
  revalidatePath("/", "layout");
  return { ok: t("priceSet", { symbol, date: f.fmtDate(date, true), price: price.toLocaleString(LOCALE_INFO[await getLocale()].intl, { maximumFractionDigits: 4, useGrouping: "always" }) }) };
}

export async function removeManualPrice(formData: FormData): Promise<void> {
  const master = await requireMaster();
  const c = await correctable();
  if (!c) return;
  const symbol = String(formData.get("symbol") ?? "");
  const date = String(formData.get("date") ?? "");
  const [row] = await c.db
    .select()
    .from(schema.prices)
    .where(and(eq(schema.prices.symbol, symbol), eq(schema.prices.date, date), eq(schema.prices.source, "manual")));
  if (!row) return;
  await c.db.delete(schema.prices).where(and(eq(schema.prices.symbol, symbol), eq(schema.prices.date, date)));
  // di nuovo il prezzo di Yahoo
  let yahoo: number | null = null;
  try {
    const rows = await fetchYahooHistory(symbol, addDays(c.from, -PRICE_MARGIN_DAYS), c.until);
    if (rows.length) await savePrices(c.db, rows);
    yahoo = rows.find((r) => r.date === date)?.close ?? null;
  } catch {
    yahoo = null;
  }
  await c.db.insert(schema.priceCorrections).values({ symbol, date, action: "remove", oldClose: row.close, newClose: yahoo, userId: master.id });
  await addEvent(
    c.db,
    c.season.id,
    "correction",
    tx("news.priceUnfixed", { symbol, day: { day: date }, yahoo: yahoo != null ? { k: "noticeParts.yahoo", p: { price: { p4: yahoo } } } : "" }),
  );
  await refreshHolders(c.db, c.session.id, symbol);
  revalidatePath("/", "layout");
}
