// Dizionari delle lingue. L'italiano è la fonte: ogni altra lingua si sovrappone all'italiano,
// così una frase non ancora tradotta compare in italiano invece di sparire.
import { createTranslator } from "use-intl/core";
import it from "./messages/it.json";
import en from "./messages/en.json";
import { DEFAULT_LOCALE, type Locale } from "./locales";

export type Messages = typeof it;
type Tree = { [key: string]: string | Tree };

const DICTIONARIES: Record<Locale, Tree> = { it, en };

function overlay(base: Tree, over: Tree): Tree {
  const out: Tree = { ...base };
  for (const [k, v] of Object.entries(over)) {
    const b = base[k];
    out[k] = typeof v === "object" && typeof b === "object" ? overlay(b, v) : v;
  }
  return out;
}

const merged = new Map<Locale, Messages>();

/** Dizionario completo di una lingua (con l'italiano sotto per le frasi mancanti) */
export function messagesFor(locale: Locale): Messages {
  let m = merged.get(locale);
  if (!m) {
    m = (locale === DEFAULT_LOCALE ? it : overlay(it, DICTIONARIES[locale])) as Messages;
    merged.set(locale, m);
  }
  return m;
}

/** Solo le aree del dizionario che servono ai componenti del browser di una pagina (niente peso inutile) */
export function pickMessages(locale: Locale, namespaces: readonly (keyof Messages)[]): Partial<Messages> {
  const all = messagesFor(locale);
  return Object.fromEntries(namespaces.map((ns) => [ns, all[ns]])) as Partial<Messages>;
}

/**
 * Frasi di un'area nella lingua indicata, fuori dalle pagine (funzioni pure come i timer, motore, messaggi):
 * `const t = translator(locale, "timers")`. Ore e date sempre in ora italiana.
 */
export function translator<NS extends keyof Messages>(locale: Locale, namespace: NS) {
  return createTranslator({
    locale,
    messages: messagesFor(locale),
    namespace,
    timeZone: "Europe/Rome",
    onError: (e) => console.error(`[lingue] ${e.message}`),
    getMessageFallback: ({ key, namespace: ns }) => (ns ? `${ns}.${key}` : key),
  });
}

/** Dizionario grezzo di una lingua, senza l'italiano sotto (per i controlli: chiavi mancanti o in più) */
export function rawDictionary(locale: Locale): Tree {
  return DICTIONARIES[locale];
}
