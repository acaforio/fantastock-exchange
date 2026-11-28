"use server";

import { revalidatePath } from "next/cache";
import { and, count, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireMaster } from "@/lib/auth";
import { isValidAvatar } from "@/lib/avatars";
import { BENCHMARK_MAX_STOCKS, MAX_13F_BENCHMARKS, normalizeWeights, validateBenchmark, type BenchmarkKind } from "@/lib/benchmarks";
import { preview13F, type Preview13F } from "@/lib/benchmark-import";
import { ensureBenchmarkSymbol, ensureStock, normalizeSymbol } from "@/lib/stocks";
import { fetchYahooHistory } from "@/lib/engine/history";
import { addDays } from "@/lib/calendar";
import { toCents, type DraftItem } from "@/lib/portfolio-rules";
import { getFormat, getLocale, getTranslations } from "@/i18n/server";
import { asTr } from "@/i18n/tr";

/** Frasi nella lingua del Master */
const benchT = async () => asTr(await getTranslations("benchActions"));

export type SymbolCheck = {
  ok?: { symbol: string; name: string; exchange: string; currency: string; logoUrl: string | null; price: number | null; quoteType: string };
  error?: string;
};

/** Verifica di un simbolo per un benchmark: azione (manuale, 13F) oppure anche indice o ETF */
export async function checkBenchmarkSymbol(raw: string, allowIndex: boolean): Promise<SymbolCheck> {
  await requireMaster();
  const symbol = normalizeSymbol(raw);
  if (!symbol) return { error: (await benchT())("badSymbol") };
  const locale = await getLocale();
  const res = allowIndex ? await ensureBenchmarkSymbol(symbol, locale) : await ensureStock(symbol, locale);
  if ("error" in res) return { error: res.error };
  const quoteType: string = "quoteType" in res && typeof res.quoteType === "string" ? res.quoteType : "EQUITY";
  const { info } = res;
  return { ok: { symbol, name: info.name, exchange: info.exchange, currency: info.currency, logoUrl: info.logoUrl, price: info.price, quoteType } };
}

export type IndexTest = { ok?: string; error?: string; detail?: { name: string; quoteType: string; lastClose: number; lastDate: string; closes: number } };

/** Pulsante "Prova": il codice esiste su Yahoo e ha lo storico delle chiusure (quello che userà il motore) */
export async function testIndexSymbol(raw: string): Promise<IndexTest> {
  await requireMaster();
  const symbol = normalizeSymbol(raw);
  const t = await benchT();
  if (!symbol) return { error: t("badCode") };
  const res = await ensureBenchmarkSymbol(symbol, await getLocale());
  if ("error" in res) return { error: res.error };
  try {
    const today = new Date().toISOString().slice(0, 10);
    const rows = await fetchYahooHistory(symbol, addDays(today, -20), today);
    const last = rows.filter((r) => r.source !== "last").at(-1) ?? rows.at(-1);
    if (!last) return { error: t("noCloses", { symbol }) };
    return {
      ok: t("works", { symbol, name: res.info.name }),
      detail: { name: res.info.name, quoteType: res.quoteType, lastClose: last.close, lastDate: last.date, closes: rows.length },
    };
  } catch (err) {
    return { error: t("yahooDown", { error: (err as Error).message }) };
  }
}

export type SaveInput = { id?: number; kind: BenchmarkKind; name: string; description?: string; avatar: string; items: DraftItem[] };
export type ActionResult = { ok?: string; error?: string; id?: number };

async function checkKnownSymbols(symbols: string[], allowIndex: boolean) {
  const db = await getDb();
  const rows = symbols.length
    ? await db.select({ symbol: schema.stocks.symbol, quoteType: schema.stocks.quoteType }).from(schema.stocks).where(inArray(schema.stocks.symbol, symbols))
    : [];
  const ok = rows.filter((r) => r.quoteType === "EQUITY" || (allowIndex && (r.quoteType === "INDEX" || r.quoteType === "ETF")));
  return ok.length === symbols.length;
}

/** Crea o modifica un benchmark manuale o indice (vale per le stagioni che partono dopo) */
export async function saveBenchmark(input: SaveInput): Promise<ActionResult> {
  await requireMaster();
  const kind = input.kind;
  const [t, f] = await Promise.all([benchT(), getFormat()]);
  if (kind !== "manual" && kind !== "index") return { error: t("badKind") };
  const items = input.items.map((i) => ({ symbol: normalizeSymbol(String(i.symbol)) ?? "", weight: Number(i.weight) }));
  const errors = validateBenchmark(String(input.name ?? ""), items, kind, { t, num: f.fmtNumber });
  if (!isValidAvatar(input.avatar)) errors.push(t("pickIcon"));
  if (errors.length) return { error: errors.join(" · ") };
  if (!(await checkKnownSymbols(items.map((i) => i.symbol), kind === "index"))) return { error: t("unverified") };
  const id = await writeBenchmark(input.id, {
    name: input.name.trim(),
    kind,
    avatar: input.avatar,
    description: input.description?.trim() || null,
    items: items.map((i, position) => ({ position, symbol: i.symbol, weight: toCents(i.weight) / 100, aumPct: null, cusip: null, issuer: null })),
  });
  if (!id) return { error: t("notFound") };
  revalidatePath("/master/benchmark");
  return { ok: input.id ? t("updated") : t("created"), id };
}

type BenchmarkWrite = {
  name: string;
  kind: BenchmarkKind;
  avatar: string;
  description: string | null;
  items: { position: number; symbol: string; weight: number; aumPct: number | null; cusip: string | null; issuer: string | null }[];
  sec?: { cik: string; filerName: string; reportPeriod: string; filedAt: string; accession: string };
};

async function writeBenchmark(id: number | undefined, data: BenchmarkWrite): Promise<number | null> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const values = {
      name: data.name,
      kind: data.kind,
      avatar: data.avatar,
      description: data.description,
      updatedAt: new Date(),
      ...(data.sec ? { ...data.sec, checkedAt: new Date() } : {}),
    };
    let benchmarkId = id ?? null;
    if (benchmarkId) {
      const updated = await tx.update(schema.benchmarks).set(values).where(eq(schema.benchmarks.id, benchmarkId)).returning({ id: schema.benchmarks.id });
      if (!updated.length) return null;
      await tx.delete(schema.benchmarkItems).where(eq(schema.benchmarkItems.benchmarkId, benchmarkId));
    } else {
      const [row] = await tx.insert(schema.benchmarks).values(values).returning({ id: schema.benchmarks.id });
      benchmarkId = row.id;
    }
    await tx.insert(schema.benchmarkItems).values(data.items.map((i) => ({ ...i, benchmarkId: benchmarkId! })));
    return benchmarkId;
  });
}

/** Elimina un benchmark dalla libreria: le stagioni in cui era in gara lo conservano (foto congelata) */
export async function deleteBenchmark(id: number): Promise<ActionResult> {
  await requireMaster();
  const db = await getDb();
  await db.delete(schema.benchmarks).where(eq(schema.benchmarks.id, id));
  // tolto anche dalle stagioni non ancora partite (in quelle partite resta la foto congelata)
  const seasons = await db.select({ id: schema.seasons.id, ids: schema.seasons.benchmarkIds }).from(schema.seasons).where(eq(schema.seasons.status, "scheduled"));
  for (const s of seasons) {
    if (s.ids?.includes(id)) await db.update(schema.seasons).set({ benchmarkIds: s.ids.filter((x) => x !== id) }).where(eq(schema.seasons.id, s.id));
  }
  revalidatePath("/master/benchmark");
  revalidatePath("/master");
  return { ok: (await benchT())("deleted") };
}

export type PreviewResult = { preview?: Preview13F; unchanged?: boolean; error?: string };

/** "Verifica e aggiorna" / "Scarica l'ultimo 13F": l'unico punto in cui il sito contatta la SEC */
export async function preview13FAction(cik: string, benchmarkId?: number): Promise<PreviewResult> {
  await requireMaster();
  try {
    const preview = await preview13F(cik, await getLocale());
    let unchanged = false;
    if (benchmarkId) {
      const db = await getDb();
      const [b] = await db.select().from(schema.benchmarks).where(eq(schema.benchmarks.id, benchmarkId));
      unchanged = !!b && b.accession === preview.filing.accession;
      await db.update(schema.benchmarks).set({ checkedAt: new Date() }).where(eq(schema.benchmarks.id, benchmarkId));
      revalidatePath("/master/benchmark");
    }
    return { preview, unchanged };
  } catch (err) {
    return { error: (err as Error).message };
  }
}

export type Apply13FInput = {
  id?: number;
  name: string;
  avatar: string;
  description?: string;
  cik: string;
  filerName: string;
  reportPeriod: string;
  filedAt: string;
  accession: string;
  rows: { cusip: string; issuer: string; symbol: string; aumPct: number; byMaster: boolean }[];
};

/** Applica il 13F: le prime azioni (max 10) con i pesi proporzionali alla % del patrimonio. Vale dalla prossima stagione */
export async function apply13F(input: Apply13FInput): Promise<ActionResult> {
  await requireMaster();
  const db = await getDb();
  const [t, f] = await Promise.all([benchT(), getFormat()]);
  if (!input.id) {
    const [{ n }] = await db.select({ n: count() }).from(schema.benchmarks).where(eq(schema.benchmarks.kind, "13f"));
    if (n >= MAX_13F_BENCHMARKS) return { error: t("max13f", { n: MAX_13F_BENCHMARKS }) };
  }
  const rows = input.rows.slice(0, BENCHMARK_MAX_STOCKS).map((r) => ({ ...r, symbol: normalizeSymbol(r.symbol) ?? "" }));
  if (!rows.length) return { error: t("nothing") };
  if (rows.some((r) => !r.symbol)) return { error: t("badRow") };
  if (!isValidAvatar(input.avatar)) return { error: t("pickIcon") };
  for (const r of rows) {
    const res = await ensureStock(r.symbol, await getLocale());
    if ("error" in res) return { error: `${r.issuer}: ${res.error}` };
  }
  const weights = normalizeWeights(rows.map((r) => r.aumPct));
  const items = rows.map((r, position) => ({ position, symbol: r.symbol, weight: weights[position], aumPct: r.aumPct, cusip: r.cusip, issuer: r.issuer }));
  const errors = validateBenchmark(input.name, items, "13f", { t, num: f.fmtNumber });
  if (errors.length) return { error: errors.join(" · ") };
  const id = await writeBenchmark(input.id, {
    name: input.name.trim(),
    kind: "13f",
    avatar: input.avatar,
    description: input.description?.trim() || input.filerName,
    items,
    sec: { cik: input.cik, filerName: input.filerName, reportPeriod: input.reportPeriod, filedAt: input.filedAt, accession: input.accession },
  });
  if (!id) return { error: t("notFound") };
  // memoria delle associazioni CUSIP → simbolo (quelle del Master restano tali)
  for (const r of rows) {
    await db
      .insert(schema.cusipSymbols)
      .values({ cusip: r.cusip, symbol: r.symbol, issuer: r.issuer, setBy: r.byMaster ? "master" : "auto", updatedAt: new Date() })
      .onConflictDoUpdate({
        target: schema.cusipSymbols.cusip,
        set: { symbol: r.symbol, issuer: r.issuer, updatedAt: new Date(), ...(r.byMaster ? { setBy: "master" as const } : {}) },
      });
  }
  revalidatePath("/master/benchmark");
  return { ok: input.id ? t("applied") : t("created13f"), id };
}

/** Benchmark in confronto in una stagione: si possono cambiare fino all'acquisto della 1ª sessione */
export async function setSeasonBenchmarks(seasonId: number, ids: number[]): Promise<ActionResult> {
  await requireMaster();
  const db = await getDb();
  const [[first], t] = await Promise.all([
    db.select().from(schema.sessions).where(and(eq(schema.sessions.seasonId, seasonId), eq(schema.sessions.number, 1))),
    benchT(),
  ]);
  if (!first) return { error: t("seasonNotFound") };
  if (first.status !== "upcoming") return { error: t("frozen") };
  const valid = ids.length ? await db.select({ id: schema.benchmarks.id }).from(schema.benchmarks).where(inArray(schema.benchmarks.id, ids)) : [];
  const keep = ids.filter((id) => valid.some((v) => v.id === id));
  await db.update(schema.seasons).set({ benchmarkIds: keep }).where(eq(schema.seasons.id, seasonId));
  revalidatePath("/", "layout");
  return { ok: keep.length ? t("inSeason", { n: keep.length }) : t("noneInSeason") };
}
