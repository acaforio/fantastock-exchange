import "server-only";
import { unstable_cache } from "next/cache";
import { eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { yahoo } from "./yahoo";
import { translator } from "@/i18n/messages";
import type { Locale } from "@/i18n/locales";

export type SearchHit = { symbol: string; name: string; exchange: string };

export type StockInfo = {
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  logoUrl: string | null;
  price: number | null;
  changePct: number | null;
  sector: string | null; // settore Yahoo in inglese (tradotto con sectorLabel)
  industry: string | null;
  marketCap: number | null; // capitalizzazione nella valuta del titolo
  sparkline: number[] | null; // chiusure degli ultimi 3 mesi (mini-grafico)
};

const SYMBOL_RE = /^[A-Z0-9.\-^=]{1,24}$/;

export function normalizeSymbol(raw: string): string | null {
  const s = raw.trim().toUpperCase();
  return SYMBOL_RE.test(s) ? s : null;
}

/** Ricerca titoli su Yahoo: solo azioni (niente ETF, fondi, indici, cripto) */
export const searchEquities = unstable_cache(
  async (query: string): Promise<SearchHit[]> => {
    const res = (await yahoo().search(query, { quotesCount: 15, newsCount: 0 }, { validateResult: false })) as {
      quotes?: Array<Record<string, unknown>>;
    };
    const quotes = res.quotes ?? [];
    return quotes
      .filter((q) => q.quoteType === "EQUITY" && typeof q.symbol === "string")
      .map((q) => ({
        symbol: String(q.symbol),
        name: String(q.longname ?? q.shortname ?? q.symbol).trim(),
        exchange: String(q.exchDisp ?? q.exchange ?? ""),
      }));
  },
  ["search-equities"],
  { revalidate: 86400 },
);

/** Tipi di titolo ammessi nei benchmark del Master (mai sceglibili dai giocatori, tranne le azioni) */
export const BENCHMARK_QUOTE_TYPES = ["EQUITY", "ETF", "INDEX"] as const;

export type BenchmarkHit = SearchHit & { quoteType: string };

/** Ricerca per i benchmark del Master: azioni, ETF e indici */
export const searchBenchmarkSymbols = unstable_cache(
  async (query: string): Promise<BenchmarkHit[]> => {
    const res = (await yahoo().search(query, { quotesCount: 15, newsCount: 0 }, { validateResult: false })) as {
      quotes?: Array<Record<string, unknown>>;
    };
    const allowed: readonly string[] = BENCHMARK_QUOTE_TYPES;
    return (res.quotes ?? [])
      .filter((q) => typeof q.quoteType === "string" && allowed.includes(q.quoteType) && typeof q.symbol === "string")
      .map((q) => ({
        symbol: String(q.symbol),
        name: String(q.longname ?? q.shortname ?? q.symbol).trim(),
        exchange: String(q.exchDisp ?? q.exchange ?? ""),
        quoteType: String(q.quoteType),
      }));
  },
  ["search-benchmark-symbols"],
  { revalidate: 86400 },
);

type Profile = { sector: string | null; industry: string | null; website: string | null };

/** Profilo dell'azienda su Yahoo: settore, industria, sito (per il logo di riserva) */
async function fetchProfile(symbol: string): Promise<Profile> {
  try {
    const summary = (await yahoo().quoteSummary(symbol, { modules: ["assetProfile"] }, { validateResult: false })) as {
      assetProfile?: { website?: string; sector?: string; industry?: string };
    };
    const ap = summary.assetProfile ?? {};
    return { sector: ap.sector?.trim() || null, industry: ap.industry?.trim() || null, website: ap.website ?? null };
  } catch {
    return { sector: null, industry: null, website: null };
  }
}

/** Logo gratuito: FinancialModelingPrep, altrimenti l'icona del sito dell'azienda */
async function resolveLogo(symbol: string, website: string | null): Promise<string | null> {
  const fmp = `https://financialmodelingprep.com/image-stock/${encodeURIComponent(symbol)}.png`;
  try {
    const r = await fetch(fmp, { method: "HEAD", signal: AbortSignal.timeout(5000) });
    if (r.ok && r.headers.get("content-type")?.startsWith("image/")) return fmp;
  } catch {
    /* si prova la riserva */
  }
  try {
    if (website) return `https://www.google.com/s2/favicons?domain=${new URL(website).hostname}&sz=128`;
  } catch {
    /* nessun logo: si useranno le iniziali */
  }
  return null;
}

type QuoteLite = {
  symbol: string;
  quoteType?: string;
  currency?: string;
  price?: number;
  changePct?: number;
  name?: string;
  exchange?: string;
  tz?: string;
  marketCap?: number;
};

async function fetchQuotes(symbols: string[]): Promise<QuoteLite[]> {
  if (!symbols.length) return [];
  const quotes = (await yahoo().quote(symbols, {}, { validateResult: false })) as unknown as Array<Record<string, unknown>>;
  return quotes.map((q) => ({
    symbol: String(q.symbol),
    quoteType: q.quoteType as string | undefined,
    currency: q.currency as string | undefined,
    price: q.regularMarketPrice as number | undefined,
    changePct: q.regularMarketChangePercent as number | undefined,
    name: (q.longName ?? q.shortName) as string | undefined,
    exchange: q.fullExchangeName as string | undefined,
    tz: q.exchangeTimezoneName as string | undefined,
    marketCap: q.marketCap as number | undefined,
  }));
}

/** Tipo, nome e prezzo attuale di più titoli in una sola richiesta, senza cache (import dei benchmark) */
export async function lookupQuotes(symbols: string[]): Promise<Map<string, QuoteLite>> {
  const list = [...new Set(symbols)];
  const out = new Map<string, QuoteLite>();
  for (let i = 0; i < list.length; i += 40) {
    try {
      for (const q of await fetchQuotes(list.slice(i, i + 40))) out.set(q.symbol, q);
    } catch {
      /* Yahoo non risponde: quei titoli risultano da verificare */
    }
  }
  return out;
}

/** Prezzi attuali (ritardati, aggiornati al massimo ogni 5 minuti) */
const cachedQuotes = unstable_cache(async (key: string) => fetchQuotes(key.split(",")), ["quotes"], { revalidate: 300 });

export async function getLiveQuotes(symbols: string[]): Promise<Map<string, QuoteLite>> {
  if (!symbols.length) return new Map();
  try {
    const list = await cachedQuotes([...new Set(symbols)].sort().join(","));
    return new Map(list.map((q) => [q.symbol, q]));
  } catch {
    return new Map();
  }
}

/** Chiusure degli ultimi 3 mesi per il mini-grafico (conservate per 6 ore) */
const cachedSparkline = unstable_cache(
  async (symbol: string): Promise<number[] | null> => {
    try {
      const from = new Date(Date.now() - 92 * 86_400_000).toISOString().slice(0, 10);
      const res = (await yahoo().chart(symbol, { period1: from, interval: "1d" }, { validateResult: false })) as { quotes?: { close: number | null }[] };
      const closes = (res.quotes ?? []).map((q) => q.close).filter((c): c is number => typeof c === "number" && c > 0);
      return closes.length >= 2 ? closes : null;
    } catch {
      return null;
    }
  },
  ["sparkline-3m"],
  { revalidate: 6 * 3600 },
);

export async function getSparkline(symbol: string): Promise<number[] | null> {
  return cachedSparkline(symbol);
}

/** Completa settore e industria dei titoli registrati prima che esistessero questi dati (pochi per volta) */
async function backfillProfiles(rows: (typeof schema.stocks.$inferSelect)[]) {
  const db = await getDb();
  const missing = rows.filter((r) => !r.profileCheckedAt).slice(0, 8);
  await Promise.all(
    missing.map(async (r) => {
      const profile = await fetchProfile(r.symbol);
      r.sector = profile.sector;
      r.industry = profile.industry;
      r.profileCheckedAt = new Date();
      await db
        .update(schema.stocks)
        .set({ sector: profile.sector, industry: profile.industry, profileCheckedAt: r.profileCheckedAt })
        .where(eq(schema.stocks.symbol, r.symbol));
    }),
  );
}

/**
 * Verifica che un simbolo sia un'azione e lo registra nella tabella `stocks` (con logo, settore, industria e
 * capitalizzazione, la prima volta). Restituisce un errore se Yahoo non lo trova o se non è un'azione.
 */
export async function ensureStock(symbol: string, locale: Locale = "it"): Promise<{ info: StockInfo } | { error: string }> {
  return registerSymbol(symbol, ["EQUITY"], locale);
}

/** Come `ensureStock`, ma per i benchmark del Master accetta anche indici (es. ^GSPC) ed ETF (es. VWCE.MI): mai sceglibili dai giocatori */
export async function ensureBenchmarkSymbol(symbol: string, locale: Locale = "it"): Promise<{ info: StockInfo; quoteType: string } | { error: string }> {
  const res = await registerSymbol(symbol, [...BENCHMARK_QUOTE_TYPES], locale);
  if ("error" in res) return res;
  const db = await getDb();
  const [row] = await db.select({ quoteType: schema.stocks.quoteType }).from(schema.stocks).where(eq(schema.stocks.symbol, symbol));
  return { ...res, quoteType: row?.quoteType ?? "EQUITY" };
}

async function registerSymbol(symbol: string, allowed: string[], locale: Locale): Promise<{ info: StockInfo } | { error: string }> {
  // errori nella lingua di chi ha scelto il titolo
  const t = translator(locale, "stockErrors");
  const db = await getDb();
  const [existing] = await db.select().from(schema.stocks).where(eq(schema.stocks.symbol, symbol));
  let quote: QuoteLite | undefined;
  try {
    [quote] = await fetchQuotes([symbol]);
  } catch {
    if (!existing) return { error: t("yahooDown") };
  }
  if (!existing) {
    if (!quote) return { error: t("notFound", { symbol }) };
    if (!quote.quoteType || !allowed.includes(quote.quoteType))
      return {
        error: t(allowed.includes("INDEX") ? "notAnyKind" : "notStock", { symbol, type: quote.quoteType ?? t("unknownType") }),
      };
    const profile = await fetchProfile(symbol);
    const logoUrl = await resolveLogo(symbol, profile.website);
    await db
      .insert(schema.stocks)
      .values({
        symbol,
        name: quote.name ?? symbol,
        exchange: quote.exchange ?? "",
        currency: quote.currency ?? "",
        timezone: quote.tz ?? "America/New_York",
        logoUrl,
        logoCheckedAt: new Date(),
        sector: profile.sector,
        industry: profile.industry,
        marketCap: quote.marketCap ?? null,
        profileCheckedAt: new Date(),
        quoteType: quote.quoteType,
      })
      .onConflictDoNothing();
  } else {
    // un indice o un ETF registrato per un benchmark non diventa mai sceglibile dai giocatori
    if (!allowed.includes(existing.quoteType))
      return { error: t(existing.quoteType === "ETF" ? "isEtf" : "isIndex", { symbol }) };
    if (!existing.profileCheckedAt) await backfillProfiles([existing]);
    if (quote?.marketCap) await db.update(schema.stocks).set({ marketCap: quote.marketCap }).where(eq(schema.stocks.symbol, symbol));
  }
  const [row] = await db.select().from(schema.stocks).where(eq(schema.stocks.symbol, symbol));
  return {
    info: {
      symbol,
      name: row.name,
      exchange: row.exchange,
      currency: row.currency,
      logoUrl: row.logoUrl,
      price: quote?.price ?? null,
      changePct: quote?.changePct ?? null,
      sector: row.sector,
      industry: row.industry,
      marketCap: quote?.marketCap ?? row.marketCap,
      sparkline: await getSparkline(symbol),
    },
  };
}

/** Anagrafica + prezzo attuale (+ mini-grafico se richiesto) per una lista di titoli già registrati */
export async function getStockInfos(symbols: string[], opts: { sparkline?: boolean } = {}): Promise<Map<string, StockInfo>> {
  if (!symbols.length) return new Map();
  const db = await getDb();
  const [rows, quotes] = await Promise.all([
    db.select().from(schema.stocks).where(inArray(schema.stocks.symbol, symbols)),
    getLiveQuotes(symbols),
  ]);
  await backfillProfiles(rows);
  const sparks = opts.sparkline ? await Promise.all(rows.map((r) => getSparkline(r.symbol))) : rows.map(() => null);
  return new Map(
    rows.map((r, i) => [
      r.symbol,
      {
        symbol: r.symbol,
        name: r.name,
        exchange: r.exchange,
        currency: r.currency,
        logoUrl: r.logoUrl,
        price: quotes.get(r.symbol)?.price ?? null,
        changePct: quotes.get(r.symbol)?.changePct ?? null,
        sector: r.sector,
        industry: r.industry,
        marketCap: quotes.get(r.symbol)?.marketCap ?? r.marketCap,
        sparkline: sparks[i],
      },
    ]),
  );
}
