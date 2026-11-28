// Messaggi della campanella e notizie del floor salvati come CHIAVE + VALORI: la frase si compone quando qualcuno la legge,
// nella sua lingua (fase 4 del piano delle lingue). Nel database resta anche il testo italiano di sempre (colonne title/body/message),
// così una versione precedente del sito li mostra normalmente e una frase sparita dal dizionario ha comunque un testo.
// Server e motore (anche su GitHub Actions): importa i dizionari, mai nel browser.
import { createTranslator } from "use-intl/core";
import { messagesFor } from "@/i18n/messages";
import { DEFAULT_LOCALE, LOCALE_INFO, isLocale, type Locale } from "@/i18n/locales";
import { exchangeName } from "./exchange-codes";
import { makeFormat } from "./format";
import { cardName } from "./card-texts";
import { isCardType } from "./cards-catalog";

/**
 * Un valore dentro una frase: testo o numero così com'è, oppure qualcosa da scrivere nella lingua di chi legge
 * (date in ora italiana, percentuali, importi, nome di una carta, una frase annidata, un elenco di valori).
 */
export type TextValue =
  | string
  | number
  | { date: string } // «lun 16 nov 2026» (giorno di Borsa, AAAA-MM-GG)
  | { day: string } // «lun 16 nov» (giorno di Borsa, forma breve)
  | { at: string } // data e ora italiana di un istante
  | { time: string } // ora italiana di un istante («22:00»)
  | { pct: number } // percentuale con il segno («+1,25%»)
  | { num: number } // numero («1.234,5»)
  | { money: number; cur?: "USD" | "EUR" } // importo intero
  | { close: string } // ora italiana della chiusura di Wall Street di un giorno di Borsa
  | { dec: number } // numero con 2 decimali fissi («1,50»)
  | { n2: number } // numero con al massimo 2 decimali («3,33»)
  | { p4: number } // prezzo con al massimo 4 decimali
  | { card: string } // nome di una carta
  | { cardUp: string } // nome di una carta in maiuscolo («JOLLY»)
  | { ex: string } // nome di una Borsa (codice MIC)
  | { k: string; p?: TextParams } // frase annidata (chiave completa, es. «news.what.virus»)
  | { join: TextValue[]; sep?: string }; // elenco (separatore « · » se non indicato)

export type TextParams = Record<string, TextValue>;
/** Frase da salvare: chiave completa nel dizionario (es. «notices.clanJoined») e valori */
export type StoredText = { key: string; params?: TextParams };

/** Costruttore comodo: `tx("notices.clanJoined", { nick, clan })` */
export const tx = (key: string, params?: TextParams): StoredText => ({ key, params });

type Loose = ((key: string, values?: Record<string, string | number>) => string) & { has: (key: string) => boolean };

const translators = new Map<Locale, Loose>();
/** Traduttore di tutto il dizionario (chiavi complete), uno per lingua */
function translatorAll(locale: Locale): Loose {
  let t = translators.get(locale);
  if (!t) {
    t = createTranslator({
      locale,
      messages: messagesFor(locale),
      timeZone: "Europe/Rome",
      onError: (e) => console.error(`[lingue] ${e.message}`),
    }) as unknown as Loose;
    translators.set(locale, t);
  }
  return t;
}

function resolve(v: TextValue, locale: Locale): string | number {
  if (typeof v === "string" || typeof v === "number") return v;
  const f = makeFormat(locale);
  if ("date" in v) return f.fmtDate(v.date);
  if ("day" in v) return f.fmtDate(v.day, true);
  if ("at" in v) return f.fmtDateTimeRome(v.at);
  if ("time" in v) return f.fmtTimeRome(new Date(v.time));
  if ("pct" in v) return f.fmtPct(v.pct);
  if ("num" in v) return f.fmtNumber(v.num);
  if ("close" in v) return f.closeTimeRome(v.close);
  if ("dec" in v) return f.fmtDecimal(v.dec);
  if ("n2" in v) return f.fmtPrice(v.n2);
  if ("p4" in v) return v.p4.toLocaleString(LOCALE_INFO[locale].intl, { maximumFractionDigits: 4, useGrouping: "always" });
  if ("cardUp" in v) return (isCardType(v.cardUp) ? cardName(v.cardUp, locale) : v.cardUp).toLocaleUpperCase(LOCALE_INFO[locale].intl);
  if ("ex" in v) return exchangeName(v.ex, locale);
  if ("money" in v) return f.fmtMoney(v.money, 0, v.cur ?? "USD");
  if ("card" in v) return isCardType(v.card) ? cardName(v.card, locale) : v.card;
  if ("join" in v) return v.join.map((x) => resolve(x, locale)).join(v.sep ?? " · ");
  return renderText(locale, { key: v.k, params: v.p }) ?? v.k;
}

/** Frase nella lingua indicata; null se la chiave non c'è nel dizionario (si mostra il testo salvato) */
export function renderText(locale: Locale, text: StoredText): string | null {
  const t = translatorAll(locale);
  if (!t.has(text.key)) return null;
  const values = Object.fromEntries(Object.entries(text.params ?? {}).map(([k, v]) => [k, resolve(v, locale)]));
  return t(text.key, values);
}

/** Il testo italiano da salvare nelle colonne di sempre */
export const italianText = (text: StoredText) => renderText(DEFAULT_LOCALE, text) ?? text.key;

/** Lettura dal database: chiave e valori salvati (colonne text_key / text_params), se ci sono */
export function storedText(key: string | null | undefined, params: unknown): StoredText | null {
  return key ? { key, params: (params as TextParams | null) ?? undefined } : null;
}

/** Messaggio della campanella nella lingua di chi legge: titolo e testo (con il testo italiano salvato come riserva) */
export function readMessage(
  locale: string,
  m: { title: string; body: string | null; textKey: string | null; textParams: unknown },
): { title: string; body: string | null } {
  const lang = isLocale(locale) ? locale : DEFAULT_LOCALE;
  if (!m.textKey) return { title: m.title, body: m.body };
  const params = (m.textParams as TextParams | null) ?? undefined;
  const title = renderText(lang, { key: `${m.textKey}.title`, params });
  if (title == null) return { title: m.title, body: m.body };
  // un messaggio senza frase «body» nel dizionario non ha testo sotto il titolo
  return { title, body: renderText(lang, { key: `${m.textKey}.body`, params }) };
}

/** Notizia del floor nella lingua di chi legge (testo italiano salvato come riserva) */
export function readNews(locale: string, e: { message: string; textKey: string | null; textParams: unknown }): string {
  const lang = isLocale(locale) ? locale : DEFAULT_LOCALE;
  const text = storedText(e.textKey, e.textParams);
  return (text && renderText(lang, text)) ?? e.message;
}

/** Riga della tabella delle notizie: chiave + valori e, per le versioni precedenti del sito, il testo italiano */
export function newsRow(seasonId: number, type: string, text: StoredText | string) {
  return typeof text === "string"
    ? { seasonId, type, message: text }
    : { seasonId, type, message: italianText(text), textKey: text.key, textParams: text.params ?? null };
}

/** Solo le colonne del testo di una notizia (per gli inserimenti che indicano già stagione e tipo) */
export const newsParts = (text: StoredText) => ({ message: italianText(text), textKey: text.key, textParams: text.params ?? null });
