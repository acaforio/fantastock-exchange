// Dalle carte giocate agli effetti sul calcolo dei valori (funzioni pure: le usano il motore, la foto provvisoria e le pagine)
import { prevTradingDay, type ClosedDays } from "./calendar";
import { coveredDays, parachuteFloor } from "./cards-catalog";
import type { Holding, SessionValueInput } from "./scoring";

export type PlayedCard = {
  id: number;
  type: string;
  userId: number;
  targetUserId: number | null;
  targetSymbol: string | null;
  swapSymbol: string | null;
  startDate: string | null; // primo giorno in cui vale (null = carte giocate con le regole vecchie: tutta la sessione)
  bonusPct?: number | null; // Robin Hood: quota da aggiungere al titolo a fine sessione
  premiumPct?: number | null; // opzioni: premio pagato (null = non comprata)
};

/** Portafogli di riferimento dell'Autostop: valore a inizio sessione e titoli, per giocatore */
export type OptionRefs = Map<number, { startValue: number; holdings: Holding[] }>;

type SessionDays = { startDate: string; endDate: string };
type ParachuteParams = { parachuteDailyPct: number; parachuteMaxPct: number };

/** Carte usate (e non parate) che toccano il portafoglio di un giocatore: le sue (Jolly, Paracadute, Mercato, Robin Hood) e gli attacchi subiti */
export function cardsTouching<T extends PlayedCard>(cards: T[], userId: number): T[] {
  return cards.filter(
    (c) =>
      ((c.type === "jolly" || c.type === "paracadute" || c.type === "robinhood") && c.userId === userId && c.targetSymbol) ||
      (c.type === "mercato" && c.userId === userId && c.targetSymbol && c.swapSymbol) ||
      ((c.type === "virus" || c.type === "congelamento") && c.targetUserId === userId) ||
      ((c.type === "airbag" || c.type === "autostop") && c.userId === userId && c.premiumPct != null),
  );
}

/** Primo giorno in cui vale la carta */
export const cardFrom = (c: PlayedCard, session: SessionDays) => c.startDate ?? session.startDate;

/** Opzioni del calcolo dei valori per un elenco di carte (già filtrate con `cardsTouching`) */
export function cardOptions(list: PlayedCard[], session: SessionDays, season: ParachuteParams, extra?: ClosedDays, refs?: OptionRefs): Partial<SessionValueInput> {
  const from = (c: PlayedCard) => cardFrom(c, session);
  const viruses = list.filter((c) => c.type === "virus").map(from).sort();
  const option = list.find((c) => (c.type === "airbag" || c.type === "autostop") && c.premiumPct != null);
  return {
    option: option
      ? {
          kind: option.type === "airbag" ? "put" : "call",
          premiumPct: option.premiumPct!,
          ref: option.type === "autostop" && option.targetUserId != null ? refs?.get(option.targetUserId) : undefined,
          from: from(option),
        }
      : undefined,
    jollies: list.filter((c) => c.type === "jolly").map((c) => ({ symbol: c.targetSymbol!, from: from(c) })),
    parachutes: list
      .filter((c) => c.type === "paracadute")
      .map((c) => ({ symbol: c.targetSymbol!, from: from(c), floor: parachuteFloor(season, coveredDays(from(c), session, extra)) })),
    freezes: list.filter((c) => c.type === "congelamento" && c.targetSymbol).map((c) => ({ symbol: c.targetSymbol!, from: from(c) })),
    virusFrom: viruses[0] ?? null,
    swaps: list
      .filter((c) => c.type === "mercato")
      .map((c) => ({ sell: c.targetSymbol!, buy: c.swapSymbol!, from: from(c), tradeDate: prevTradingDay(from(c), extra) })),
    bonuses: list.filter((c) => c.type === "robinhood").map((c) => ({ symbol: c.targetSymbol!, pct: c.bonusPct ?? 0, on: session.endDate })),
  };
}

/** Composizione dopo le sostituzioni del Mercato (per il ribilanciamento e per la copia del portafoglio): stesso peso, titolo nuovo */
export function composeAfterSwaps<T extends { symbol: string }>(items: T[], swaps: { targetSymbol: string | null; swapSymbol: string | null }[]): T[] {
  return items.map((i) => {
    const sw = swaps.find((s) => s.targetSymbol === i.symbol && s.swapSymbol);
    return sw ? { ...i, symbol: sw.swapSymbol! } : i;
  });
}
