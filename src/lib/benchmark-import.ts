import { translator } from "@/i18n/messages";
import type { Locale } from "@/i18n/locales";
import "server-only";
// Import dei 13F per i benchmark (solo su richiesta del Master): ultimo 13F dalla SEC, simboli Yahoo dei titoli, anteprima.
import { inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { fetchLatest13F, mapCusipsOpenFigi, type Latest13F } from "./sec13f";
import { lookupQuotes, searchEquities } from "./stocks";
import { BENCHMARK_MAX_STOCKS } from "./benchmarks";

/** Righe esaminate per arrivare a 10 azioni (scartando ETF, opzioni e titoli non trovati) */
const CANDIDATES = 25;

export type CandidateStatus = "ok" | "notStock" | "unknown";

export type Candidate = {
  cusip: string;
  issuer: string;
  titleOfClass: string;
  aumPct: number;
  symbol: string | null; // simbolo Yahoo (null = da associare a mano)
  name: string | null; // nome su Yahoo
  status: CandidateStatus;
  quoteType: string | null; // per i titoli scartati (es. ETF)
  suggestion: { symbol: string; name: string } | null; // proposta dalla ricerca Yahoo per nome, da confermare
  fromMaster: boolean; // associazione fatta in passato dal Master
};

export type Preview13F = Omit<Latest13F, "holdings"> & { candidates: Candidate[]; holdingsCount: number };

export function secContactEmail(): string | null {
  const email = process.env.SEC_CONTACT_EMAIL?.trim();
  return email && /.+@.+\..+/.test(email) ? email : null;
}

/** Nome dell'emittente ripulito per la ricerca Yahoo (es. "ALLY FINL INC" → "ALLY FINL") */
const searchName = (issuer: string) =>
  issuer
    .replace(/\b(INC|CORP|CO|LTD|PLC|SA|NV|AG|HLDGS?|HOLDINGS?|GROUP|THE|DEL|NEW|CL [A-Z]|COM)\b\.?/gi, " ")
    .replace(/[^\w&\s.-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Ultimo 13F dell'investitore con i simboli Yahoo delle prime partecipazioni (anteprima per il Master) */
export async function preview13F(cik: string, locale: Locale = "it"): Promise<Preview13F> {
  const email = secContactEmail();
  if (!email) throw new Error(translator(locale, "benchActions")("noEmail"));
  const latest = await fetchLatest13F(cik, { email, locale });
  const top = latest.holdings.slice(0, CANDIDATES);
  const db = await getDb();

  // 1. associazioni già note (anche quelle fatte a mano dal Master)
  const known = top.length ? await db.select().from(schema.cusipSymbols).where(inArray(schema.cusipSymbols.cusip, top.map((h) => h.cusip))) : [];
  const symbolOf = new Map(known.map((k) => [k.cusip, k.symbol]));
  const byMaster = new Set(known.filter((k) => k.setBy === "master").map((k) => k.cusip));
  // 2. le altre con OpenFIGI
  const missing = top.filter((h) => !symbolOf.has(h.cusip)).map((h) => h.cusip);
  for (const [cusip, symbol] of await mapCusipsOpenFigi(missing)) symbolOf.set(cusip, symbol);
  // 3. verifica su Yahoo (un'unica richiesta): azione, ETF, fondo…
  const quotes = await lookupQuotes([...new Set(symbolOf.values())]);

  const candidates: Candidate[] = [];
  let ok = 0;
  for (const h of top) {
    const symbol = symbolOf.get(h.cusip) ?? null;
    const q = symbol ? quotes.get(symbol) : undefined;
    const status: CandidateStatus = !symbol || !q ? "unknown" : q.quoteType === "EQUITY" ? "ok" : "notStock";
    candidates.push({
      cusip: h.cusip,
      issuer: h.issuer,
      titleOfClass: h.titleOfClass,
      aumPct: h.aumPct,
      symbol: status === "unknown" ? null : symbol,
      name: q?.name ?? null,
      status,
      quoteType: q?.quoteType ?? null,
      suggestion: null,
      fromMaster: byMaster.has(h.cusip),
    });
    if (status !== "notStock") ok++;
    if (ok >= BENCHMARK_MAX_STOCKS + 5) break; // qualche riserva per chi viene escluso
  }
  // 4. proposta dalla ricerca Yahoo per i titoli non riconosciuti (da confermare a mano)
  await Promise.all(
    candidates
      .filter((c) => c.status === "unknown")
      .map(async (c) => {
        try {
          const hit = (await searchEquities(searchName(c.issuer)))[0];
          if (hit) c.suggestion = { symbol: hit.symbol, name: hit.name };
        } catch {
          /* nessuna proposta */
        }
      }),
  );
  const { holdings, ...rest } = latest;
  return { ...rest, candidates, holdingsCount: holdings.length };
}
