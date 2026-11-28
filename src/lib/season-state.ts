// Dove si trova la stagione in un certo istante (funzione pura, calcolata dalle date)
import { marketCloseInstant, nyMidnightInstant, nyParts, type ISODate } from "./calendar";
import { fairRebalanceOpenDay } from "./season-plan";
import { nyseCloseInstant } from "./exchanges";

export type SessionDates = {
  id: number;
  number: number;
  rebalanceStartDate: ISODate;
  entryDate: ISODate;
  startDate: ISODate;
  endDate: ISODate;
};

export type SeasonState<T extends SessionDates = SessionDates> = {
  phase: "preseason" | "running" | "finished";
  current: T | null; // sessione in gara oggi
  // sessione di cui si sta preparando il portafoglio (ribilanciamento aperto), con scadenza
  rebalance: { session: T; deadline: Date } | null;
  next: T | null; // prossima sessione che partirà
};

/**
 * Quando si apre il ribilanciamento di una sessione.
 * - Di regola: mezzanotte di New York del primo giorno di ribilanciamento (le 6:00 italiane, le 5:00 nelle settimane sfasate).
 * - Con «Prezzi senza vantaggio»: alla chiusura di Wall Street del giorno di Borsa precedente (le 22:00 italiane, le 21:00 nelle
 *   settimane sfasate), purché quel giorno sia un giorno di gara della sessione precedente. Così, anche con 1 solo giorno di
 *   ribilanciamento, le Borse che chiudono all'alba italiana (Wellington, Sydney, Tokyo…) hanno la notte per i cambi.
 *   È equo: i prezzi d'acquisto si formano comunque dopo. Non usa i giorni chiusi dal Master: stessa risposta ovunque (pagine, server, timer).
 */
export function rebalanceOpensAt<T extends SessionDates>(session: T, sessions: T[], opts: { fairTiming?: boolean } = {}): Date {
  const day = opts.fairTiming ? fairRebalanceOpenDay(session, sessions) : null;
  return day ? nyseCloseInstant(day) : nyMidnightInstant(session.rebalanceStartDate);
}

/** `fairTiming` («Prezzi senza vantaggio»): la scadenza è la chiusura vera di Wall Street, anche nelle mezze sedute */
export function seasonState<T extends SessionDates>(sessions: T[], now: Date, opts: { fairTiming?: boolean } = {}): SeasonState<T> {
  const deadlineOf = (entryDate: ISODate) => (opts.fairTiming ? nyseCloseInstant(entryDate) : marketCloseInstant(entryDate));
  const sorted = [...sessions].sort((a, b) => a.number - b.number);
  const { date: today } = nyParts(now);

  // In gara: dal primo giorno (incluso) fino alla chiusura dell'ultimo giorno
  const current =
    sorted.find((s) => today >= s.startDate && now < marketCloseInstant(s.endDate) && today <= s.endDate) ?? null;

  const rebalanceSession =
    sorted.find((s) => now >= rebalanceOpensAt(s, sorted, opts) && now < deadlineOf(s.entryDate)) ?? null;

  const next = sorted.find((s) => today < s.startDate) ?? null;
  const last = sorted.at(-1);
  const finished = !!last && now >= marketCloseInstant(last.endDate);

  return {
    phase: finished ? "finished" : current ? "running" : "preseason",
    current,
    rebalance: rebalanceSession ? { session: rebalanceSession, deadline: deadlineOf(rebalanceSession.entryDate) } : null,
    next,
  };
}

/**
 * Sessione da mostrare con portafogli e valori: quella in gara oggi se è già stata comprata, altrimenti l'ultima comprata e non ancora chiusa.
 * Se il motore rimanda la chiusura della sessione precedente (prezzi che mancano), quella di oggi resta da comprare: finché non la compra
 * si continua a vedere la precedente invece di pagine vuote (successo la mattina del 4/11/2026).
 */
export function boughtSession<T extends { number: number; status: string }>(current: T | null, sessions: T[]): T | null {
  if (current && current.status !== "upcoming") return current;
  return [...sessions].filter((s) => s.status === "active").sort((a, b) => b.number - a.number)[0] ?? null;
}

/**
 * Si possono ancora cambiare i parametri della stagione? Sì finché è in programma, la sessione 1 non è stata comprata
 * e non è passata la scadenza del 1° portafoglio (stessa scadenza dei giocatori: con «Prezzi senza vantaggio» la chiusura vera di Wall Street).
 */
export function seasonEditable(
  season: { status: string; fairTiming: boolean },
  sessions: { number: number; status: string; entryDate: ISODate }[],
  now: Date,
): boolean {
  const first = sessions.find((s) => s.number === 1);
  if (season.status !== "scheduled" || !first || first.status !== "upcoming") return false;
  return now < (season.fairTiming ? nyseCloseInstant(first.entryDate) : marketCloseInstant(first.entryDate));
}
