"use server";
// Factor Team: pulsante «Aggiorna portafogli» del Master (scarica i dati delle aziende e mostra le 10 composizioni con i motivi)
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireMaster } from "@/lib/auth";
import { getNow } from "@/lib/clock";
import { getExtraClosedDays } from "@/lib/settings";
import { FACTOR_KEYS, type FactorKey } from "@/lib/factor-catalog";
import { computeLineups, factorPlan, factorWindow, refreshFactorStocks, saveLineups } from "@/lib/engine/factors";
import { fetchFactorStocks } from "@/lib/engine/factor-data";
import { renderText, type StoredText } from "@/lib/notice-text";
import { getLocale, getTranslations } from "@/i18n/server";

export type FactorPreview = {
  key: FactorKey;
  items: { symbol: string; name: string; weight: number }[];
  buys: { symbol: string; reason: string }[];
  sells: { symbol: string; reason: string }[];
};
export type FactorRefresh = { error?: string; saved?: boolean; note?: string; coverage?: number; rows?: FactorPreview[] };

const MIN_STOCKS = 50;

/** `target` = «s:<id della stagione>» oppure «n:<numero di azioni>» */
export async function refreshFactorTeam(_prev: FactorRefresh, formData: FormData): Promise<FactorRefresh> {
  await requireMaster();
  const [t, locale, db, now, extra] = await Promise.all([getTranslations("masterFactors"), getLocale(), getDb(), getNow(), getExtraClosedDays()]);
  const target = String(formData.get("target") ?? "");
  const id = target.startsWith("s:") ? Number(target.slice(2)) : 0;
  const n = target === "n" ? Number(formData.get("numStocks")) : 0;
  const [season] = id ? await db.select().from(schema.seasons).where(eq(schema.seasons.id, id)) : [];
  if (id ? !season || season.factorTeam === "off" : !(Number.isInteger(n) && n >= 1 && n <= 30)) return { error: t(id ? "noSeason" : "badNumber") };

  const plan = season ? await factorPlan(db, season) : null;
  if (season && !plan) return { error: t("nothingToPrepare") };
  // due clic ravvicinati non riscaricano tutto
  const clock = new Date();
  const { stocks, coverage } = await refreshFactorStocks(db, fetchFactorStocks, new Date(clock.getTime() - 10 * 60_000), clock);
  if (stocks.length < MIN_STOCKS) return { error: t("yahooDown") };

  const rules = season ?? { numStocks: n, maxChanges: n, minMarketCap: 1e9, fxEnabled: false, fairTiming: false };
  const lineups = computeLineups(rules, plan?.keys ?? FACTOR_KEYS, stocks, { entryDate: plan?.session.entryDate, previous: plan?.previous });
  // si salvano solo prima della partenza e prima che chiuda la prima Borsa del giorno di scadenza; altrimenti è un'anteprima
  const saved = !!plan && plan.session.number === 1 && now < factorWindow(plan.session.entryDate, extra).until;
  if (saved) await saveLineups(db, plan.session.id, lineups, stocks, now);

  const names = new Map(stocks.map((s) => [s.symbol, s.name]));
  const told = (list: { symbol: string; reason: StoredText }[]) => list.map((m) => ({ symbol: m.symbol, reason: renderText(locale, m.reason) ?? "" }));
  return {
    saved,
    note: t(saved ? "noteSaved" : season ? "noteStarted" : "noteTry"),
    coverage,
    rows: [...lineups].map(([key, l]) => ({ key, items: l.items.map((i) => ({ ...i, name: names.get(i.symbol) ?? i.symbol })), buys: told(l.buys), sells: told(l.sells) })),
  };
}
