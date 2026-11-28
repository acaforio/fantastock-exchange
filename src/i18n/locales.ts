// Elenco delle lingue del sito: è l'unico punto da toccare per aggiungerne una
// (più il suo dizionario `src/i18n/messages/<codice>.json` e la bandierina `public/flags/<codice>.svg`). Puro: vale sul server, nel browser e nel motore.

export const LOCALES = ["it", "en"] as const;
export type Locale = (typeof LOCALES)[number];

/** Lingua di riserva: la fonte dei testi; una frase che manca in un'altra lingua compare in italiano */
export const DEFAULT_LOCALE: Locale = "it";

/** Cookie con la lingua scelta da chi non è entrato (icona 🌐 delle pagine pubbliche) */
export const LOCALE_COOKIE = "fs-lingua";

type Plural = { one: string; other: string };

export type LocaleProfile = {
  /** nome nella lingua stessa (menu delle lingue) */
  name: string;
  /** bandierina (immagine: su Windows le bandiere emoji compaiono come lettere) */
  flag: string;
  /** codice per Intl (date e numeri) */
  intl: string;
  /** date degli eventi in cifre («16/11/2026») oppure col mese in parole («16 Nov 2026») */
  numericDates: boolean;
  /** spazio tra simbolo e importo («$ 3.020» / «$3,020») */
  moneySpace: boolean;
  /** parole dei formati brevi (durate, capitalizzazioni) */
  words: { year: Plural; month: Plural; week: Plural; day: Plural; billion: string; million: string; na: string };
};

export const LOCALE_INFO: Record<Locale, LocaleProfile> = {
  it: {
    name: "Italiano",
    flag: "/flags/it.svg",
    intl: "it-IT",
    numericDates: true,
    moneySpace: true,
    words: {
      year: { one: "anno", other: "anni" },
      month: { one: "mese", other: "mesi" },
      week: { one: "settimana", other: "settimane" },
      day: { one: "giorno", other: "giorni" },
      billion: "mld",
      million: "mln",
      na: "n.d.",
    },
  },
  en: {
    name: "English",
    flag: "/flags/en.svg",
    intl: "en-GB",
    numericDates: false,
    moneySpace: false,
    words: {
      year: { one: "year", other: "years" },
      month: { one: "month", other: "months" },
      week: { one: "week", other: "weeks" },
      day: { one: "day", other: "days" },
      billion: "bn",
      million: "m",
      na: "n/a",
    },
  },
};

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (LOCALES as readonly string[]).includes(v);
}

/** Prima lingua disponibile tra quelle del browser (intestazione Accept-Language), in ordine di preferenza */
export function matchAcceptLanguage(header: string | null | undefined): Locale | null {
  if (!header) return null;
  const wanted = header
    .split(",")
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      return { tag: tag.trim().toLowerCase(), q: q ? Number(q.slice(2)) : 1, i };
    })
    .filter((w) => w.tag && w.q > 0 && !Number.isNaN(w.q))
    .sort((a, b) => b.q - a.q || a.i - b.i);
  for (const w of wanted) {
    const base = w.tag.split("-")[0];
    if (isLocale(base)) return base;
  }
  return null;
}
