import { translator } from "@/i18n/messages";
import type { Locale } from "@/i18n/locales";
// 13F della SEC: lettura dell'ultimo modulo 13F-HR di un investitore e conversione CUSIP → simbolo (OpenFIGI).
// Usato solo quando il Master preme "Verifica e aggiorna": il sito non contatta mai la SEC da solo.
// Le funzioni di lettura sono pure (testate con file veri della SEC salvati in tests/fixtures).

export type InfoRow = {
  issuer: string;
  titleOfClass: string;
  cusip: string;
  value: number; // dollari
  shares: number;
  shareType: string; // SH (azioni) | PRN (obbligazioni)
  putCall: string | null; // opzioni Put/Call
};

export type Holding13F = { cusip: string; issuer: string; titleOfClass: string; value: number; shares: number; aumPct: number };

export type Filing = { form: string; accession: string; filingDate: string; reportDate: string };

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();

/** Valore di un tag (con o senza prefisso, es. <ns1:cusip>) */
function tag(block: string, name: string): string | null {
  const m = new RegExp(`<(?:[\\w-]+:)?${name}>([^<]*)</(?:[\\w-]+:)?${name}>`).exec(block);
  return m ? decode(m[1]) : null;
}

/** Righe della "information table" del 13F */
export function parseInformationTable(xml: string): InfoRow[] {
  const rows: InfoRow[] = [];
  const re = /<(?:[\w-]+:)?infoTable>([\s\S]*?)<\/(?:[\w-]+:)?infoTable>/g;
  for (let m = re.exec(xml); m; m = re.exec(xml)) {
    const b = m[1];
    const cusip = (tag(b, "cusip") ?? "").toUpperCase();
    if (!cusip) continue;
    rows.push({
      issuer: tag(b, "nameOfIssuer") ?? cusip,
      titleOfClass: tag(b, "titleOfClass") ?? "",
      cusip,
      value: Number(tag(b, "value") ?? 0) || 0,
      shares: Number(tag(b, "sshPrnamt") ?? 0) || 0,
      shareType: (tag(b, "sshPrnamtType") ?? "SH").toUpperCase(),
      putCall: tag(b, "putCall"),
    });
  }
  return rows;
}

/**
 * Partecipazioni azionarie: solo azioni (SH) senza opzioni, sommate per CUSIP (lo stesso titolo compare su più righe),
 * ordinate per valore. La % è sul valore totale dichiarato nel 13F ("% del patrimonio").
 */
export function aggregate13F(rows: InfoRow[]): { holdings: Holding13F[]; totalValue: number } {
  const totalValue = rows.reduce((s, r) => s + r.value, 0);
  const byCusip = new Map<string, Holding13F>();
  for (const r of rows) {
    if (r.shareType !== "SH" || r.putCall) continue;
    const h = byCusip.get(r.cusip);
    if (h) {
      h.value += r.value;
      h.shares += r.shares;
    } else byCusip.set(r.cusip, { cusip: r.cusip, issuer: r.issuer, titleOfClass: r.titleOfClass, value: r.value, shares: r.shares, aumPct: 0 });
  }
  const holdings = [...byCusip.values()].filter((h) => h.value > 0).sort((a, b) => b.value - a.value || a.cusip.localeCompare(b.cusip));
  for (const h of holdings) h.aumPct = totalValue > 0 ? (100 * h.value) / totalValue : 0;
  return { holdings, totalValue };
}

type Submissions = { name?: string; filings?: { recent?: { form: string[]; accessionNumber: string[]; filingDate: string[]; reportDate: string[] } } };

/**
 * Ultimo modulo trimestrale dell'investitore: il 13F-HR più recente, oppure un 13F-NT ("notice") se è più recente:
 * vuol dire che le partecipazioni ora sono dichiarate nel 13F di un'altra società (es. Pershing Square → Pershing Square Inc.).
 * Le correzioni (13F-HR/A) si ignorano.
 */
export function pickLatest13F(sub: Submissions): Filing | null {
  const r = sub.filings?.recent;
  if (!r) return null;
  const list: Filing[] = [];
  for (let i = 0; i < r.form.length; i++) {
    if (r.form[i] === "13F-HR" || r.form[i] === "13F-NT")
      list.push({ form: r.form[i], accession: r.accessionNumber[i], filingDate: r.filingDate[i], reportDate: r.reportDate[i] });
  }
  list.sort((a, b) => b.reportDate.localeCompare(a.reportDate) || b.filingDate.localeCompare(a.filingDate) || (a.form === "13F-HR" ? -1 : 1));
  return list[0] ?? null;
}

/** Nel 13F-NT: la società che ora dichiara le partecipazioni */
export function parseNoticeManager(xml: string): { cik: string; name: string } | null {
  const m = /<(?:[\w-]+:)?otherManager>([\s\S]*?)<\/(?:[\w-]+:)?otherManager>/.exec(xml);
  if (!m) return null;
  const cik = tag(m[1], "cik");
  return cik ? { cik: String(Number(cik)), name: tag(m[1], "name") ?? cik } : null;
}

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

export type Latest13F = {
  cik: string; // CIK che ha depositato il 13F (può essere diverso da quello richiesto, vedi 13F-NT)
  filerName: string;
  filing: Filing;
  holdings: Holding13F[];
  totalValue: number;
  movedFrom: { cik: string; name: string } | null;
};

export const secUserAgent = (email: string) => `FantaStock ${email}`;

/** Scarica l'ultimo 13F-HR di un CIK (seguendo al massimo due 13F-NT) */
export async function fetchLatest13F(cikInput: string, opts: { email: string; fetch?: Fetcher; locale?: Locale }): Promise<Latest13F> {
  const t = translator(opts.locale ?? "it", "benchActions");
  const doFetch = opts.fetch ?? fetch;
  const headers = { "User-Agent": secUserAgent(opts.email), Accept: "application/json, text/xml, */*" };
  const get = async (url: string) => {
    const res = await doFetch(url, { headers, signal: AbortSignal.timeout(20_000) });
    if (res.status === 404) throw new Error(t("secNotFound"));
    if (!res.ok) throw new Error(t("secDown", { status: res.status }));
    return res;
  };
  let cik = String(Number(cikInput));
  if (!/^\d{1,10}$/.test(cik) || cik === "0") throw new Error(t("badCik"));
  let movedFrom: Latest13F["movedFrom"] = null;
  for (let hop = 0; hop < 3; hop++) {
    const sub = (await (await get(`https://data.sec.gov/submissions/CIK${cik.padStart(10, "0")}.json`)).json()) as Submissions;
    const filing = pickLatest13F(sub);
    if (!filing) throw new Error(t("no13f", { name: sub.name ?? `CIK ${cik}` }));
    const base = `https://www.sec.gov/Archives/edgar/data/${cik}/${filing.accession.replace(/-/g, "")}`;
    const index = (await (await get(`${base}/index.json`)).json()) as { directory?: { item?: { name: string; size?: string }[] } };
    const files = index.directory?.item ?? [];
    if (filing.form === "13F-NT") {
      const notice = parseNoticeManager(await (await get(`${base}/primary_doc.xml`)).text());
      if (!notice) throw new Error(t("unclearMove", { name: sub.name ?? cik }));
      movedFrom = { cik, name: sub.name ?? cik };
      cik = notice.cik;
      continue;
    }
    const table = files
      .filter((f) => f.name.toLowerCase().endsWith(".xml") && f.name.toLowerCase() !== "primary_doc.xml")
      .sort((a, b) => Number(b.size || 0) - Number(a.size || 0))[0];
    if (!table) throw new Error(t("noTable"));
    const rows = parseInformationTable(await (await get(`${base}/${table.name}`)).text());
    const { holdings, totalValue } = aggregate13F(rows);
    return { cik, filerName: sub.name ?? `CIK ${cik}`, filing, holdings, totalValue, movedFrom };
  }
  throw new Error(t("tooManyMoves"));
}

/** Simbolo OpenFIGI → simbolo Yahoo (classi di azioni: BRK/B → BRK-B) */
export const figiToYahoo = (ticker: string) => ticker.trim().toUpperCase().replace(/[/ ]/g, "-");

/**
 * CUSIP → simbolo con OpenFIGI (gratuito, senza chiave: 10 codici per richiesta).
 * Restituisce solo i codici riconosciuti come azioni quotate negli USA.
 */
export async function mapCusipsOpenFigi(cusips: string[], opts: { fetch?: Fetcher } = {}): Promise<Map<string, string>> {
  const doFetch = opts.fetch ?? fetch;
  const out = new Map<string, string>();
  for (let i = 0; i < cusips.length; i += 10) {
    const batch = cusips.slice(i, i + 10);
    try {
      const res = await doFetch("https://api.openfigi.com/v3/mapping", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // i codici che iniziano con una lettera sono CINS (CUSIP di società estere, es. Chubb H1467J104)
        body: JSON.stringify(batch.map((c) => ({ idType: /^[A-Z]/.test(c) ? "ID_CINS" : "ID_CUSIP", idValue: c, exchCode: "US" }))),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) continue; // limite di richieste o servizio giù: quei titoli restano da associare a mano
      const data = (await res.json()) as { data?: { ticker?: string; marketSector?: string }[] }[];
      data.forEach((d, k) => {
        const hit = d.data?.find((x) => x.ticker && (x.marketSector ?? "Equity") === "Equity");
        if (hit?.ticker) out.set(batch[k], figiToYahoo(hit.ticker));
      });
    } catch {
      /* rete: si continua, il Master potrà associare a mano */
    }
  }
  return out;
}
