// Calendario di Borsa USA (NYSE). Le date sono stringhe "YYYY-MM-DD".
// Funzioni pure: usate sia dal server sia dal browser (anteprima calendario del Master).

export type ISODate = string;

const DAY_MS = 86_400_000;

export function toDate(d: ISODate): Date {
  return new Date(`${d}T00:00:00Z`);
}

export function fromDate(date: Date): ISODate {
  return date.toISOString().slice(0, 10);
}

export function addDays(d: ISODate, n: number): ISODate {
  return fromDate(new Date(toDate(d).getTime() + n * DAY_MS));
}

function ymd(y: number, m: number, day: number): ISODate {
  return fromDate(new Date(Date.UTC(y, m - 1, day)));
}

export function weekday(d: ISODate): number {
  return toDate(d).getUTCDay(); // 0 = domenica, 6 = sabato
}

export function isWeekend(d: ISODate): boolean {
  const w = weekday(d);
  return w === 0 || w === 6;
}

// n-esimo giorno della settimana del mese (n = -1 → ultimo)
function nthWeekday(y: number, m: number, dow: number, n: number): ISODate {
  if (n > 0) {
    const first = Date.UTC(y, m - 1, 1);
    const offset = (dow - new Date(first).getUTCDay() + 7) % 7;
    return fromDate(new Date(first + (offset + (n - 1) * 7) * DAY_MS));
  }
  const last = Date.UTC(y, m, 0);
  const offset = (new Date(last).getUTCDay() - dow + 7) % 7;
  return fromDate(new Date(last - offset * DAY_MS));
}

// Pasqua (algoritmo gregoriano anonimo)
function easter(y: number): ISODate {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return ymd(y, month, day);
}

// Festività fissa: sabato → venerdì prima, domenica → lunedì dopo
function observed(d: ISODate): ISODate {
  const w = weekday(d);
  if (w === 6) return addDays(d, -1);
  if (w === 0) return addDays(d, 1);
  return d;
}

const holidayCache = new Map<number, Map<ISODate, string>>();

// Festività NYSE di un anno (regole della Borsa di New York)
export function nyseHolidays(year: number): Map<ISODate, string> {
  const hit = holidayCache.get(year);
  if (hit) return hit;
  const h = new Map<ISODate, string>();
  // Capodanno: se cade di sabato NON si recupera il venerdì precedente (regola NYSE)
  const newYear = ymd(year, 1, 1);
  if (weekday(newYear) !== 6) h.set(observed(newYear), "Capodanno");
  h.set(nthWeekday(year, 1, 1, 3), "Martin Luther King Day");
  h.set(nthWeekday(year, 2, 1, 3), "Presidents' Day");
  h.set(addDays(easter(year), -2), "Venerdì Santo");
  h.set(nthWeekday(year, 5, 1, -1), "Memorial Day");
  if (year >= 2022) h.set(observed(ymd(year, 6, 19)), "Juneteenth");
  h.set(observed(ymd(year, 7, 4)), "Festa dell'Indipendenza");
  h.set(nthWeekday(year, 9, 1, 1), "Labor Day");
  h.set(nthWeekday(year, 11, 4, 4), "Thanksgiving");
  h.set(observed(ymd(year, 12, 25)), "Natale");
  holidayCache.set(year, h);
  return h;
}

export type ClosedDays = ReadonlySet<ISODate> | readonly ISODate[];

function inExtra(d: ISODate, extra?: ClosedDays): boolean {
  if (!extra) return false;
  return Array.isArray(extra) ? extra.includes(d) : (extra as ReadonlySet<ISODate>).has(d);
}

/** Motivo della chiusura, o null se la Borsa è aperta */
export function closedReason(d: ISODate, extra?: ClosedDays): string | null {
  if (isWeekend(d)) return "Weekend";
  const year = Number(d.slice(0, 4));
  const holiday = nyseHolidays(year).get(d);
  if (holiday) return holiday;
  if (inExtra(d, extra)) return "Chiusura straordinaria";
  return null;
}

/** Chiave del dizionario (area «holidays») per il motivo di chiusura dato da `closedReason` */
const HOLIDAY_KEYS: Record<string, string> = {
  Capodanno: "Capodanno",
  "Martin Luther King Day": "MLK",
  "Presidents' Day": "Presidents",
  "Venerdì Santo": "VenerdiSanto",
  "Memorial Day": "Memorial",
  Juneteenth: "Juneteenth",
  "Festa dell'Indipendenza": "Indipendenza",
  "Labor Day": "Labor",
  Thanksgiving: "Thanksgiving",
  Natale: "Natale",
  Weekend: "Weekend",
  "Chiusura straordinaria": "Straordinaria",
};

/** Motivo di chiusura nella lingua del traduttore dell'area «holidays» (un nome sconosciuto resta com'è) */
export function closedReasonText(reason: string, t: (key: string) => string): string {
  const key = HOLIDAY_KEYS[reason];
  return key ? t(key) : reason;
}

export function isTradingDay(d: ISODate, extra?: ClosedDays): boolean {
  return closedReason(d, extra) === null;
}

export function nextTradingDay(d: ISODate, extra?: ClosedDays): ISODate {
  let x = addDays(d, 1);
  while (!isTradingDay(x, extra)) x = addDays(x, 1);
  return x;
}

export function prevTradingDay(d: ISODate, extra?: ClosedDays): ISODate {
  let x = addDays(d, -1);
  while (!isTradingDay(x, extra)) x = addDays(x, -1);
  return x;
}

/** Primo giorno di Borsa uguale o successivo a d */
export function onOrAfter(d: ISODate, extra?: ClosedDays): ISODate {
  return isTradingDay(d, extra) ? d : nextTradingDay(d, extra);
}

/** Primo giorno di Borsa uguale o precedente a d */
export function onOrBefore(d: ISODate, extra?: ClosedDays): ISODate {
  return isTradingDay(d, extra) ? d : prevTradingDay(d, extra);
}

/** Sposta di n giorni di Borsa (n può essere negativo); d deve essere un giorno di Borsa */
export function addTradingDays(d: ISODate, n: number, extra?: ClosedDays): ISODate {
  let x = d;
  for (let i = 0; i < Math.abs(n); i++) x = n > 0 ? nextTradingDay(x, extra) : prevTradingDay(x, extra);
  return x;
}

/** Giorni di Borsa nell'intervallo [from, to] (estremi inclusi) */
export function tradingDaysBetween(from: ISODate, to: ISODate, extra?: ClosedDays): ISODate[] {
  const out: ISODate[] = [];
  for (let x = from; x <= to; x = addDays(x, 1)) if (isTradingDay(x, extra)) out.push(x);
  return out;
}

export function countTradingDays(from: ISODate, to: ISODate, extra?: ClosedDays): number {
  return tradingDaysBetween(from, to, extra).length;
}

// ---------- Ora di New York ----------

const nyFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Data e minuti del giorno a New York per un istante */
export function nyParts(now: Date): { date: ISODate; minutes: number } {
  const p = Object.fromEntries(nyFormatter.formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

export const MARKET_OPEN_MINUTES = 9 * 60 + 30; // 9:30 New York
export const MARKET_CLOSE_MINUTES = 16 * 60; // 16:00 New York

/** Istante di un orario di New York (minuti dalla mezzanotte) in un certo giorno */
export function nyInstant(d: ISODate, minutes: number): Date {
  // New York è UTC-5 (inverno) o UTC-4 (ora legale): proviamo entrambe
  for (const offset of [4, 5]) {
    const candidate = new Date(toDate(d).getTime() + (minutes + offset * 60) * 60_000);
    const p = nyParts(candidate);
    if (p.date === d && p.minutes === minutes) return candidate;
  }
  return new Date(toDate(d).getTime() + (minutes + 5 * 60) * 60_000);
}

/** Campanella d'apertura (9:30 New York) */
export function marketOpenInstant(d: ISODate): Date {
  return nyInstant(d, MARKET_OPEN_MINUTES);
}

/** Chiusura di Borsa (16:00 New York) */
export function marketCloseInstant(d: ISODate): Date {
  return nyInstant(d, MARKET_CLOSE_MINUTES);
}

/** Mezzanotte di New York di un giorno */
export function nyMidnightInstant(d: ISODate): Date {
  return nyInstant(d, 0);
}
