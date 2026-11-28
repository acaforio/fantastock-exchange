// Orari, festività e mezze sedute delle Borse dei titoli (funzioni pure, server e browser).
// I dati vengono da exchange_calendars (scripts/calendars/build_exchange_calendars.py → src/data/exchange-calendars.json).
// Servono alla regola «Prezzi senza vantaggio»: ogni prezzo usato come base deve formarsi DOPO la decisione.
//
// Il gioco ragiona per giorni di Borsa USA: il prezzo di un titolo nel giorno USA d è l'ultima seduta della sua Borsa
// con data locale ≤ d (come `makePriceLookup` in scoring.ts). Qui si calcola QUANDO quel prezzo si forma.

import data from "@/data/exchange-calendars.json";
import { addDays, nextTradingDay, nyInstant, nyParts, onOrAfter, toDate, weekday, MARKET_CLOSE_MINUTES, type ClosedDays, type ISODate } from "./calendar";

type RawCalendar = {
  tz: string;
  weekmask: string; // 7 cifre, lunedì → domenica
  close: string; // "HH:MM" ora locale
  from: ISODate;
  until: ISODate;
  holidays: ISODate[];
  closes: Record<ISODate, string>;
  extraSessions: ISODate[];
};

type Calendar = RawCalendar & { holidaySet: Set<ISODate>; extraSet: Set<ISODate> };

const RAW = (data as { exchanges: Record<string, RawCalendar> }).exchanges;
const cache = new Map<string, Calendar>();

function calendarOf(mic: string): Calendar | null {
  const hit = cache.get(mic);
  if (hit) return hit;
  const raw = RAW[mic];
  if (!raw) return null;
  const cal = { ...raw, holidaySet: new Set(raw.holidays), extraSet: new Set(raw.extraSessions) };
  cache.set(mic, cal);
  return cal;
}

// nomi e suffissi delle Borse: modulo leggero, usabile anche nel browser
export { EXCHANGE_NAMES, SUFFIX_MIC, exchangeLabel, exchangeName, exchangeOf, suffixesOf } from "./exchange-codes";

// ---------- fusi orari ----------

const formatters = new Map<string, Intl.DateTimeFormat>();

function zoneParts(at: Date, tz: string): { date: ISODate; minutes: number } {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    formatters.set(tz, f);
  }
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

/** Istante di un orario locale (minuti dalla mezzanotte) in un giorno, nel fuso `tz` (ora legale compresa) */
export function zonedInstant(d: ISODate, minutes: number, tz: string): Date {
  const wanted = toDate(d).getTime() + minutes * 60_000;
  let t = wanted;
  for (let i = 0; i < 3; i++) {
    const p = zoneParts(new Date(t), tz);
    const diff = toDate(p.date).getTime() + p.minutes * 60_000 - wanted;
    if (diff === 0) break;
    t -= diff;
  }
  return new Date(t);
}

const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

// ---------- sedute ----------

/** Il calendario della Borsa copre questo giorno? (fuori da [from, until] il gioco non sa se è aperta) */
export function covers(mic: string, d: ISODate): boolean {
  const cal = calendarOf(mic);
  return !!cal && cal.from <= d && d <= cal.until;
}

/** Ultimo giorno coperto dal calendario della Borsa */
export function coveredUntil(mic: string): ISODate | null {
  return calendarOf(mic)?.until ?? null;
}

/** C'è seduta in quella data locale? */
export function isSession(mic: string, d: ISODate): boolean {
  const cal = calendarOf(mic);
  if (!cal || d < cal.from || d > cal.until) return false;
  if (cal.extraSet.has(d)) return true;
  return cal.weekmask[(weekday(d) + 6) % 7] === "1" && !cal.holidaySet.has(d);
}

/** Chiusura di una seduta (mezze sedute comprese) */
export function sessionCloseInstant(mic: string, d: ISODate): Date {
  const cal = calendarOf(mic)!;
  return zonedInstant(d, toMinutes(cal.closes[d] ?? cal.close), cal.tz);
}

/** Ultima seduta con data locale ≤ d, o null se il calendario non la conosce */
export function lastSessionOnOrBefore(mic: string, d: ISODate): ISODate | null {
  const cal = calendarOf(mic);
  if (!cal || d > cal.until) return null;
  for (let x = d, i = 0; i < 30 && x >= cal.from; x = addDays(x, -1), i++) if (isSession(mic, x)) return x;
  return null;
}

/** Chiusura vera di Wall Street in un giorno USA (16:00 New York, 13:00 nelle mezze sedute) */
export function nyseCloseInstant(d: ISODate): Date {
  const special = calendarOf("XNYS")?.closes[d];
  return nyInstant(d, special ? toMinutes(special) : MARKET_CLOSE_MINUTES);
}

/**
 * Quando si forma il prezzo del titolo per il giorno USA d (l'ultima seduta della sua Borsa con data ≤ d).
 * Mai dopo la chiusura di Wall Street di d: se il calendario desse un orario più tardi (es. San Paolo),
 * conviene considerarlo formato prima (blocco anticipato, carta che slitta): è la direzione prudente.
 * null se il calendario non copre quel giorno.
 */
export function priceFormedAt(mic: string, usDay: ISODate): Date | null {
  const s = lastSessionOnOrBefore(mic, usDay);
  if (!s) return null;
  const close = sessionCloseInstant(mic, s).getTime();
  return new Date(Math.min(close, nyseCloseInstant(usDay).getTime()));
}

/** Seduta della Borsa usata come prezzo nel giorno USA d (per i messaggi: «conta la seduta di lunedì 2/11») */
export function priceSessionFor(mic: string, usDay: ISODate): ISODate | null {
  return lastSessionOnOrBefore(mic, usDay);
}

/**
 * Primo giorno di Borsa USA il cui prezzo del titolo si forma DOPO l'istante `at` (la base di una carta giocata in quel momento).
 * null se il calendario non arriva abbastanza lontano.
 */
export function firstFormedUsDay(mic: string, at: Date, extra?: ClosedDays): ISODate | null {
  let d = onOrAfter(nyParts(at).date, extra);
  for (let i = 0; i < 40; i++) {
    const formed = priceFormedAt(mic, d);
    if (!formed) return null;
    if (formed.getTime() > at.getTime()) return d;
    d = nextTradingDay(d, extra);
  }
  return null;
}

/** Quando vale (ora italiana) il prezzo del giorno USA d: utile nei testi («chiusura di Tokyo di gio 29/10») */
export function priceFormedLabel(mic: string, usDay: ISODate): { session: ISODate; at: Date } | null {
  const session = lastSessionOnOrBefore(mic, usDay);
  const at = priceFormedAt(mic, usDay);
  return session && at ? { session, at } : null;
}
