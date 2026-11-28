// Dato «fermo» nella foto provvisoria (richiesta dell'utente del 18/11/2026): durante il giorno alcune Borse non hanno ancora aperto
// (Wall Street prima delle 15:30 italiane) o sono chiuse per festa, e il prezzo della foto è ancora quello della chiusura precedente.
// Puro: nessuna lettura. Usato da getPerformance (portfolio.ts) per segnare 1D, SSTD e FXSTD del titolo in grigio con ⏸.
import { addDays, type ISODate } from "./calendar";
import { covers, exchangeOf, isSession, lastSessionOnOrBefore, sessionCloseInstant } from "./exchanges";

export type StaleQuote = {
  since: ISODate; // seduta (data locale della Borsa) a cui è fermo il prezzo
  reason: "chiusa" | "non-aperta"; // chiusa per festa oggi · non ha ancora aperto oggi
};

/** Margine dopo la chiusura precedente entro cui un ultimo scambio conta ancora di quella seduta (aste di chiusura, ritardi di Yahoo) */
const AFTER_CLOSE_MS = 3 * 3600_000;

/**
 * Il prezzo del titolo nella foto provvisoria del giorno USA `usDay` è fermo alla seduta precedente?
 * - la sua Borsa oggi non ha seduta (festa) → «chiusa»;
 * - l'ultimo scambio secondo Yahoo (`marketTime`) è avvenuto entro poche ore dalla chiusura della seduta precedente → «non-aperta».
 * null se il prezzo è di oggi, o se non si può sapere (Borsa senza calendario, ora dello scambio mancante).
 */
export function staleQuote(symbol: string, usDay: ISODate, marketTime: Date | null): StaleQuote | null {
  const mic = exchangeOf(symbol);
  if (!mic || !covers(mic, usDay)) return null;
  if (!isSession(mic, usDay)) {
    const last = lastSessionOnOrBefore(mic, usDay);
    return last ? { since: last, reason: "chiusa" } : null;
  }
  const prev = lastSessionOnOrBefore(mic, addDays(usDay, -1));
  if (!prev || !marketTime) return null;
  return marketTime.getTime() <= sessionCloseInstant(mic, prev).getTime() + AFTER_CLOSE_MS ? { since: prev, reason: "non-aperta" } : null;
}
