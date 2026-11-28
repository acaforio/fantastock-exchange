// Formattazione di date, ore, importi e numeri nella lingua di chi guarda (funziona sul server, nel browser e nel motore).
// Le funzioni esportate da sole sono in italiano (identiche a prima delle lingue); per un'altra lingua: `makeFormat(locale)`,
// nelle pagine `await getFormat()` (src/i18n/server.ts), nei componenti del browser `useFormat()` (src/i18n/client.tsx).
// Date e ore degli eventi sono sempre in ora italiana, in ogni lingua.
import { marketCloseInstant, toDate, type ISODate } from "./calendar";
import { DEFAULT_LOCALE, LOCALE_INFO, type Locale } from "../i18n/locales";

export type Format = ReturnType<typeof buildFormat>;

function buildFormat(locale: Locale) {
  const { intl, numericDates, moneySpace, words } = LOCALE_INFO[locale];
  const dateFmt = new Intl.DateTimeFormat(intl, { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const dateShortFmt = new Intl.DateTimeFormat(intl, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const romeTimeFmt = new Intl.DateTimeFormat(intl, { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
  const whenFmt = new Intl.DateTimeFormat(intl, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
  const dayRomeFmt = new Intl.DateTimeFormat(intl, { weekday: "short", day: "numeric", month: "numeric", timeZone: "Europe/Rome" });
  const romeDateFmt = new Intl.DateTimeFormat(
    intl,
    numericDates
      ? { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Rome" }
      : { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Rome" },
  );
  const romeDateTimeFmt = new Intl.DateTimeFormat(
    intl,
    numericDates
      ? { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Rome" }
      : { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" },
  );
  const plural = (n: number, w: { one: string; other: string }) => (n === 1 ? w.one : w.other);

  function fmtDate(d: ISODate, short = false): string {
    return (short ? dateShortFmt : dateFmt).format(toDate(d));
  }

  /** Ora italiana della chiusura di Borsa USA di quel giorno (di solito 22:00, 21:00 nelle settimane di cambio ora) */
  function closeTimeRome(d: ISODate): string {
    return romeTimeFmt.format(marketCloseInstant(d));
  }

  /** Ora italiana di un istante («21:00») */
  function fmtTimeRome(d: Date): string {
    return romeTimeFmt.format(d);
  }

  /** Giorno e ora italiana di un evento del tabellone («lun 17 nov, 15:30») */
  function fmtWhenRome(d: Date): string {
    return whenFmt.format(d);
  }

  /** Giorno in breve, in ora italiana («mar 14/10») */
  function fmtDayRome(d: Date): string {
    return dayRomeFmt.format(d);
  }

  // useGrouping "always": anche 5.550 col punto (di default l'italiano scrive 5550)
  /** Importo in dollari virtuali o, con l'effetto cambio in base euro, in euro virtuali */
  function fmtMoney(v: number, decimals = 0, currency: "USD" | "EUR" = "USD"): string {
    const symbol = currency === "EUR" ? "€" : "$";
    const opts = { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: "always" } as const;
    if (moneySpace) return `${symbol} ${v.toLocaleString(intl, opts)}`; // italiano: «$ -1.234», come sempre
    const s = Math.abs(v).toLocaleString(intl, opts);
    return (v < 0 && Number(s.replace(/[^\d]/g, "")) !== 0 ? "-" : "") + symbol + s; // inglese: «-$1,234»
  }

  /** Formattatore di importi nella valuta della stagione: `const money = moneyFmt(cur)` poi `money(v)` */
  const moneyFmt =
    (currency: "USD" | "EUR" = "USD") =>
    (v: number, decimals = 0) =>
      fmtMoney(v, decimals, currency);

  function fmtPct(raw: number, decimals = 2): string {
    const v = Math.abs(raw) < 0.5 * 10 ** -(decimals + 2) ? 0 : raw; // niente "-0,00%"
    const s = (v * 100).toLocaleString(intl, { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: "always" });
    return (v > 0 ? "+" : "") + s + "%";
  }

  function fmtNumber(v: number): string {
    return v.toLocaleString(intl, { useGrouping: "always" });
  }

  /** Punti di performance con il segno («+1,25 pt», «−0,40 pt»; 0 senza segno) */
  function fmtPoints(v: number): string {
    return `${(v * 100).toLocaleString(intl, { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero" })} pt`;
  }

  /** Prezzo di un titolo: al massimo 2 decimali («1.234,5») */
  function fmtPrice(v: number): string {
    return v.toLocaleString(intl, { maximumFractionDigits: 2, useGrouping: "always" });
  }

  /** Cambio tra due valute: 6 cifre significative («1,11663») */
  function fmtRate(v: number): string {
    return v.toLocaleString(intl, { maximumSignificantDigits: 6, useGrouping: "always" });
  }

  /** Numero con un numero fisso di decimali («1,25» / «1.25») */
  function fmtDecimal(v: number, decimals = 2): string {
    return v.toLocaleString(intl, { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: "always" });
  }

  /** "21 giorni di Borsa" → indicazione approssimativa in settimane/mesi */
  function approxDuration(tradingDays: number): string {
    if (tradingDays >= 240) {
      const years = tradingDays / 252;
      return `≈ ${years.toLocaleString(intl, { maximumFractionDigits: 1 })} ${years >= 1.5 ? words.year.other : words.year.one}`;
    }
    if (tradingDays >= 20) {
      const months = Math.round(tradingDays / 21);
      return `≈ ${months} ${plural(months, words.month)}`;
    }
    if (tradingDays >= 5) {
      const weeks = Math.round(tradingDays / 5);
      return `≈ ${weeks} ${plural(weeks, words.week)}`;
    }
    return `${tradingDays} ${plural(tradingDays, words.day)}`;
  }

  function fmtDateRome(d: Date | string): string {
    return romeDateFmt.format(new Date(d));
  }

  function fmtDateTimeRome(d: Date | string): string {
    return romeDateTimeFmt.format(new Date(d));
  }

  /** Capitalizzazione in forma breve: "3.450 mld USD", "812 mln EUR" */
  function fmtMarketCap(v: number | null | undefined, currency?: string): string {
    if (!v || !(v > 0)) return words.na;
    const cur = currency ? ` ${currency}` : "";
    if (v >= 1e9) return `${(v / 1e9).toLocaleString(intl, { maximumFractionDigits: v >= 1e11 ? 0 : 1, useGrouping: "always" })} ${words.billion}${cur}`;
    if (v >= 1e6) return `${(v / 1e6).toLocaleString(intl, { maximumFractionDigits: 0, useGrouping: "always" })} ${words.million}${cur}`;
    return `${v.toLocaleString(intl, { maximumFractionDigits: 0, useGrouping: "always" })}${cur}`;
  }

  return {
    locale,
    fmtDate,
    closeTimeRome,
    fmtTimeRome,
    fmtWhenRome,
    fmtDayRome,
    fmtMoney,
    moneyFmt,
    fmtPct,
    signOf,
    fmtNumber,
    fmtDecimal,
    fmtPrice,
    fmtRate,
    fmtPoints,
    approxDuration,
    fmtDateRome,
    fmtDateTimeRome,
    fmtMarketCap,
  };
}

const cache = new Map<Locale, Format>();

/** Tutte le funzioni di formattazione in una lingua (preparate una volta sola per lingua) */
export function makeFormat(locale: Locale): Format {
  let f = cache.get(locale);
  if (!f) {
    f = buildFormat(locale);
    cache.set(locale, f);
  }
  return f;
}

/** Segno di una percentuale come la si legge con fmtPct (−0,001% arrotondato = 0): per frecce ▲▼ e colori coerenti col numero */
export function signOf(raw: number, decimals = 2): -1 | 0 | 1 {
  return Math.abs(raw) < 0.5 * 10 ** -(decimals + 2) ? 0 : raw > 0 ? 1 : -1;
}

// Funzioni in italiano, come prima delle lingue (il codice non ancora tradotto e il motore le usano così)
const it = makeFormat(DEFAULT_LOCALE);
export const {
  fmtDate,
  closeTimeRome,
  fmtTimeRome,
  fmtMoney,
  moneyFmt,
  fmtPct,
  fmtNumber,
  fmtDecimal,
  approxDuration,
  fmtDateRome,
  fmtDateTimeRome,
  fmtMarketCap,
} = it;
