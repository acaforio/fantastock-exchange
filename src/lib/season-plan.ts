// Piano della stagione: dalle scelte del Master alle date di ogni sessione (solo giorni di Borsa USA).
import {
  addTradingDays,
  nextTradingDay,
  onOrAfter,
  prevTradingDay,
  type ClosedDays,
  type ISODate,
} from "./calendar";
import { fmtDate } from "./format";
import { MIN_OPTION_SESSIONS } from "./options";
import type { Tr } from "@/i18n/tr";

/**
 * Primo giorno di inizio possibile: il primo portafoglio si compra alla chiusura del giorno di Borsa
 * prima dell'inizio, che quindi non può essere già passato.
 */
export function earliestStartDate(today: ISODate, extra?: ClosedDays): ISODate {
  return nextTradingDay(onOrAfter(today, extra), extra);
}

/**
 * «Prezzi senza vantaggio»: il ribilanciamento di una sessione (dalla 2ª) si apre alla chiusura di Wall Street del giorno di Borsa
 * che precede il primo giorno di ribilanciamento, se quel giorno è un giorno di gara della sessione precedente. Restituisce quel giorno,
 * oppure null (si apre come sempre a mezzanotte di New York del primo giorno). Senza i giorni chiusi dal Master: stessa risposta ovunque.
 */
export function fairRebalanceOpenDay(
  session: { number: number; rebalanceStartDate: ISODate },
  sessions: { number: number; entryDate: ISODate }[],
): ISODate | null {
  const previous = sessions.find((s) => s.number === session.number - 1);
  if (!previous) return null;
  const day = prevTradingDay(session.rebalanceStartDate);
  return day > previous.entryDate ? day : null;
}

export type SeasonParams = {
  startDate: ISODate; // primo giorno di gara (se non è giorno di Borsa si usa il successivo)
  seasonDays: number; // durata stagione in giorni di Borsa
  sessionDays: number; // durata di ogni sessione in giorni di Borsa
  rebalanceDays: number; // ultimi N giorni di sessione in cui si prepara il portafoglio successivo
};

export type PlannedSession = {
  number: number;
  rebalanceStartDate: ISODate; // da quando si può preparare il portafoglio di questa sessione
  entryDate: ISODate; // scadenza: chiusura di questo giorno = prezzo d'acquisto
  startDate: ISODate; // primo giorno di gara
  endDate: ISODate; // ultimo giorno di gara (alla chiusura si vende)
};

export type SeasonPlan = {
  startDate: ISODate;
  endDate: ISODate;
  numSessions: number;
  unusedDays: number; // giorni in eccesso rispetto a sessioni intere
  sessions: PlannedSession[];
};

/**
 * La sessione k inizia il giorno dopo la fine della k-1 e compra alla chiusura dell'ultimo giorno della k-1.
 * Il ribilanciamento per la sessione k+1 si apre negli ultimi `rebalanceDays` giorni della sessione k.
 * Per la sessione 1 il ribilanciamento (pre-stagione) è aperto da subito: `preSeasonFrom`.
 */
export function buildSeasonPlan(params: SeasonParams, preSeasonFrom: ISODate, extra?: ClosedDays): SeasonPlan {
  const { seasonDays, sessionDays, rebalanceDays } = params;
  const numSessions = Math.floor(seasonDays / sessionDays);
  const startDate = onOrAfter(params.startDate, extra);
  const sessions: PlannedSession[] = [];

  let start = startDate;
  for (let n = 1; n <= numSessions; n++) {
    const end = addTradingDays(start, sessionDays - 1, extra);
    const entry = prevTradingDay(start, extra);
    const previous = sessions[n - 2];
    const rebalanceStart = previous ? addTradingDays(previous.endDate, -(rebalanceDays - 1), extra) : preSeasonFrom;
    sessions.push({ number: n, rebalanceStartDate: rebalanceStart, entryDate: entry, startDate: start, endDate: end });
    start = addTradingDays(end, 1, extra);
  }

  return {
    startDate,
    endDate: sessions.at(-1)?.endDate ?? startDate,
    numSessions,
    unusedDays: seasonDays - numSessions * sessionDays,
    sessions,
  };
}

export type SeasonParamsInput = SeasonParams & {
  numStocks: number;
  maxChanges: number;
  rewards: number[];
  rewardSharePct: number; // % di giocatori premiati a ogni sessione (minimo 3)
  dailyReward: number; // premio "Toro del giorno"
  enabledCards: string[]; // carte attive nella stagione
  parachuteDailyPct: number; // Paracadute: perdita massima per ogni giorno coperto (%)
  parachuteMaxPct: number; // Paracadute: perdita massima in assoluto (%)
  spikeSigma: number; // scatti (Colpo di K., Robin Hood): deviazioni standard da superare
  spikeMinPct: number; // scatti: rialzo minimo in un giorno (%)
  optionMarkupPct: number; // opzioni (Airbag, Autostop): ricarico sul prezzo Black & Scholes (%)
  optionVolFloorPct: number; // opzioni: volatilità minima annua del portafoglio (%)
  optionNewStockVolPct: number; // opzioni: volatilità annua dei titoli con poca storia (%)
  optionRatePct: number; // opzioni: tasso r annuo (%)
  cashMaxPct: number; // liquidità remunerata: quota massima (%), 0 = niente liquidità
  cashRatePct: number; // liquidità: tasso annuo (%), giorni di gara / 252
  fxEnabled?: boolean; // effetto cambio: valori e premi nella valuta base
  baseCurrency?: string; // EUR o USD
  initialCapital: number;
  missingPenaltyPct: number;
};

/** Tabella premi proposta: punti della Formula 1 × 40 */
export const DEFAULT_REWARDS = [1000, 720, 600, 480, 400, 320, 240, 160, 80, 40];

/**
 * Controlli sulle scelte del Master; restituisce l'elenco degli errori (vuoto = tutto ok).
 * Le frasi vengono dal traduttore dell'area «seasonPlan» (`o.t`; senza, la chiave della frase: basta per contarle) e la data da `o.fmtDate`.
 */
export function validateSeasonParams(
  p: SeasonParamsInput,
  today: ISODate,
  extra?: ClosedDays,
  o: { t?: Tr; fmtDate?: (d: ISODate) => string } = {},
): string[] {
  const errors: string[] = [];
  const msg = (key: string, values?: Record<string, string | number>) => (o.t ? o.t(key, values) : key);
  const int = (v: number) => Number.isInteger(v);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.startDate)) errors.push(msg("startInvalid"));
  else if (prevTradingDay(onOrAfter(p.startDate, extra), extra) < today)
    errors.push(
      msg("startTooSoon", { date: (o.fmtDate ?? fmtDate)(earliestStartDate(today, extra)) }),
    );
  if (!int(p.sessionDays) || p.sessionDays < 2 || p.sessionDays > 260) errors.push(msg("sessionDays"));
  if (!int(p.seasonDays) || p.seasonDays < 2 * p.sessionDays || p.seasonDays > 1300)
    errors.push(msg("seasonDays"));
  if (!int(p.rebalanceDays) || p.rebalanceDays < 1 || p.rebalanceDays >= p.sessionDays)
    errors.push(msg("rebalanceDays"));
  if (!int(p.numStocks) || p.numStocks < 1 || p.numStocks > 30) errors.push(msg("numStocks"));
  if (!int(p.maxChanges) || p.maxChanges < 0 || p.maxChanges > p.numStocks)
    errors.push(msg("maxChanges"));
  if (p.rewards.length < 1 || p.rewards.length > 10 || p.rewards.some((r) => !(r >= 0)))
    errors.push(msg("rewards"));
  if (!(p.rewardSharePct >= 1 && p.rewardSharePct <= 100)) errors.push(msg("rewardShare"));
  if (!(p.dailyReward >= 0 && p.dailyReward <= 1e6)) errors.push(msg("dailyReward"));
  if (!Array.isArray(p.enabledCards)) errors.push(msg("cards"));
  if (!(p.parachuteDailyPct > 0 && p.parachuteDailyPct <= 100)) errors.push(msg("parachuteDaily"));
  if (!(p.parachuteMaxPct >= p.parachuteDailyPct && p.parachuteMaxPct <= 100)) errors.push(msg("parachuteMax"));
  if (!(p.spikeSigma >= 1 && p.spikeSigma <= 10)) errors.push(msg("spikeSigma"));
  if (!(p.spikeMinPct >= 1 && p.spikeMinPct <= 100)) errors.push(msg("spikeMin"));
  if (p.enabledCards?.some((c) => c === "airbag" || c === "autostop") && Math.floor(p.seasonDays / p.sessionDays) < MIN_OPTION_SESSIONS)
    errors.push(msg("optionsSessions", { n: MIN_OPTION_SESSIONS }));
  if (!(p.optionMarkupPct >= 0 && p.optionMarkupPct <= 200)) errors.push(msg("optionMarkup"));
  if (!(p.optionVolFloorPct >= 0 && p.optionVolFloorPct <= 200)) errors.push(msg("optionVolFloor"));
  if (!(p.optionNewStockVolPct >= 1 && p.optionNewStockVolPct <= 300)) errors.push(msg("optionNewVol"));
  if (!(p.optionRatePct >= 0 && p.optionRatePct <= 10)) errors.push(msg("optionRate"));
  if (!(p.cashMaxPct >= 0 && p.cashMaxPct <= 50) || Math.round(p.cashMaxPct * 100) !== p.cashMaxPct * 100)
    errors.push(msg("cashMax"));
  if (!(p.cashRatePct >= 0 && p.cashRatePct <= 20)) errors.push(msg("cashRate"));
  if (p.fxEnabled && p.baseCurrency !== "EUR" && p.baseCurrency !== "USD") errors.push(msg("fxBase"));
  if (!(p.initialCapital >= 1000) || p.initialCapital > 1e9) errors.push(msg("capital"));
  if (!(p.missingPenaltyPct >= 0 && p.missingPenaltyPct <= 100)) errors.push(msg("penalty"));
  return errors;
}

/**
 * Modifica di una stagione non ancora partita: le sessioni con lo stesso numero si aggiornano sul posto (stessi id: le bozze
 * della sessione 1 restano), quelle nuove si aggiungono, quelle in più si cancellano.
 * La sessione 1 conserva il suo inizio del ribilanciamento se viene prima della nuova scadenza (i portafogli già aperti restano aperti).
 */
export function planSessionChanges<T extends { id: number; number: number; rebalanceStartDate: ISODate }>(
  existing: T[],
  planned: PlannedSession[],
): { update: { id: number; values: PlannedSession }[]; insert: PlannedSession[]; remove: number[] } {
  const update: { id: number; values: PlannedSession }[] = [];
  const insert: PlannedSession[] = [];
  for (const p of planned) {
    const old = existing.find((s) => s.number === p.number);
    if (!old) {
      insert.push(p);
      continue;
    }
    const keepStart = p.number === 1 && old.rebalanceStartDate <= p.entryDate && old.rebalanceStartDate < p.rebalanceStartDate;
    update.push({ id: old.id, values: keepStart ? { ...p, rebalanceStartDate: old.rebalanceStartDate } : p });
  }
  const remove = existing.filter((s) => !planned.some((p) => p.number === s.number)).map((s) => s.id);
  return { update, insert, remove };
}
