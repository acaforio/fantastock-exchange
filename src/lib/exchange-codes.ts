// Codici delle Borse: nomi in italiano e suffissi dei simboli Yahoo (funzioni pure, leggere: usabili anche nel browser,
// perché non caricano i calendari delle Borse). Orari e festività sono in exchanges.ts.
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";

/** Nome della Borsa in italiano (per i messaggi) */
export const EXCHANGE_NAMES: Record<string, string> = {
  XNYS: "Wall Street", XTSE: "Toronto", BVMF: "San Paolo", XMEX: "Città del Messico", XBUE: "Buenos Aires", XSGO: "Santiago",
  XLON: "Londra", XDUB: "Dublino", XPAR: "Parigi", XAMS: "Amsterdam", XBRU: "Bruxelles", XLIS: "Lisbona", XMIL: "Milano",
  XMAD: "Madrid", XETR: "Francoforte (Xetra)", XFRA: "Francoforte", XDUS: "Düsseldorf", XHAM: "Amburgo", XSTU: "Stoccarda",
  XSWX: "Zurigo", XWBO: "Vienna", XSTO: "Stoccolma", XHEL: "Helsinki", XCSE: "Copenaghen", XOSL: "Oslo", XICE: "Reykjavík",
  XWAR: "Varsavia", XPRA: "Praga", XBUD: "Budapest", ASEX: "Atene", XIST: "Istanbul", XTAE: "Tel Aviv", XJSE: "Johannesburg",
  XBSE: "Bucarest", XTAL: "Tallinn", XRIS: "Riga", XLIT: "Vilnius",
  XTKS: "Tokyo", XHKG: "Hong Kong", XSHG: "Shanghai e Shenzhen", XKRX: "Seul", XTAI: "Taipei", XASX: "Sydney", XNZE: "Wellington",
  XSES: "Singapore", XBOM: "Mumbai", XIDX: "Giacarta", XBKK: "Bangkok", XKLS: "Kuala Lumpur", XPHS: "Manila", XSAU: "Riad",
};

/** Nomi nelle altre lingue (solo quelli diversi dall'italiano; i mancanti restano in italiano) */
const EXCHANGE_NAMES_BY_LOCALE: Partial<Record<Locale, Record<string, string>>> = {
  en: {
    BVMF: "São Paulo", XMEX: "Mexico City", XLON: "London", XDUB: "Dublin", XPAR: "Paris", XBRU: "Brussels", XLIS: "Lisbon",
    XMIL: "Milan", XFRA: "Frankfurt", XETR: "Frankfurt (Xetra)", XHAM: "Hamburg", XSTU: "Stuttgart", XSWX: "Zurich",
    XSTO: "Stockholm", XCSE: "Copenhagen", XWAR: "Warsaw", XPRA: "Prague", ASEX: "Athens", XBSE: "Bucharest",
    XSHG: "Shanghai and Shenzhen", XKRX: "Seoul", XIDX: "Jakarta", XSAU: "Riyadh",
  },
};

const WALL_STREET_LABEL: Partial<Record<Locale, string>> = { it: "Wall Street (senza suffisso, es. AAPL)", en: "Wall Street (no suffix, e.g. AAPL)" };

/** Suffisso del simbolo Yahoo → Borsa (codice MIC). Senza suffisso: Wall Street (NYSE e Nasdaq chiudono insieme) */
export const SUFFIX_MIC: Record<string, string> = {
  TO: "XTSE", V: "XTSE", CN: "XTSE", NE: "XTSE", SA: "BVMF", MX: "XMEX", BA: "XBUE", SN: "XSGO",
  L: "XLON", IL: "XLON", IR: "XDUB", PA: "XPAR", AS: "XAMS", BR: "XBRU", LS: "XLIS", MI: "XMIL", MC: "XMAD",
  DE: "XETR", F: "XFRA", DU: "XDUS", HM: "XHAM", SG: "XSTU", SW: "XSWX", VI: "XWBO", ST: "XSTO", HE: "XHEL",
  CO: "XCSE", OL: "XOSL", IC: "XICE", WA: "XWAR", PR: "XPRA", BD: "XBUD", AT: "ASEX", IS: "XIST", TA: "XTAE",
  JO: "XJSE", RO: "XBSE", TL: "XTAL", RG: "XRIS", VS: "XLIT",
  T: "XTKS", HK: "XHKG", SS: "XSHG", SZ: "XSHG", KS: "XKRX", KQ: "XKRX", TW: "XTAI", TWO: "XTAI", AX: "XASX",
  NZ: "XNZE", SI: "XSES", BO: "XBOM", NS: "XBOM", JK: "XIDX", BK: "XBKK", KL: "XKLS", PS: "XPHS", SR: "XSAU",
};

/** Borsa di un titolo dal simbolo Yahoo, o null se il gioco non ne conosce gli orari */
export function exchangeOf(symbol: string): string | null {
  if (symbol.startsWith("^")) return null;
  const dot = symbol.lastIndexOf(".");
  if (dot < 0) return "XNYS";
  return SUFFIX_MIC[symbol.slice(dot + 1).toUpperCase()] ?? null;
}

export function exchangeName(mic: string, locale: Locale = DEFAULT_LOCALE): string {
  return EXCHANGE_NAMES_BY_LOCALE[locale]?.[mic] ?? EXCHANGE_NAMES[mic] ?? mic;
}

/** Suffissi Yahoo dei titoli di una Borsa: [".T"], [".SS", ".SZ"]; per Wall Street nessuno */
export function suffixesOf(mic: string): string[] {
  return Object.entries(SUFFIX_MIC)
    .filter(([, m]) => m === mic)
    .map(([s]) => `.${s}`);
}

/** «Tokyo (.T)», «Shanghai e Shenzhen (.SS .SZ)», «Wall Street (senza suffisso, es. AAPL)» */
export function exchangeLabel(mic: string, locale: Locale = DEFAULT_LOCALE): string {
  if (mic === "XNYS") return WALL_STREET_LABEL[locale] ?? WALL_STREET_LABEL.it!;
  const suffixes = suffixesOf(mic);
  return suffixes.length ? `${exchangeName(mic, locale)} (${suffixes.join(" ")})` : exchangeName(mic, locale);
}
