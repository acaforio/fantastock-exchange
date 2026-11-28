import type { Tr } from "@/i18n/tr";
import { addDays, marketCloseInstant, nextTradingDay, nyMidnightInstant, nyParts, tradingDaysBetween, type ClosedDays } from "./calendar";

// Catalogo delle carte: nomi, icone, regole. Unica fonte per pagine, Guida e motore.

export const CARD_TYPES = ["jolly", "virus", "scudo", "paracadute", "mercato", "congelamento", "colpo", "robinhood", "airbag", "autostop"] as const;
export type CardType = (typeof CARD_TYPES)[number];
/** Carte assegnate a fine sessione in base alla classifica (le altre due nascono dagli scatti delle azioni) */
export const AWARD_CARDS = ["jolly", "virus", "scudo", "paracadute", "mercato", "congelamento"] as const;
export type AwardCard = (typeof AWARD_CARDS)[number];
/** Carte degli scatti: rialzi eccezionali di un'azione in un giorno */
export const SPIKE_CARDS = ["colpo", "robinhood"] as const;
/** Carte delle opzioni: alla fine della sessione centrale e poi a sessioni alterne (stagioni con almeno 4 sessioni) */
export const OPTION_CARDS = ["airbag", "autostop"] as const;
export type OptionCard = (typeof OPTION_CARDS)[number];
/** Carte che si possono attivare (le automatiche, Scudo e Colpo di K., non contano): al massimo 2 a sessione */
export const MAX_PLAYED_PER_SESSION = 2;

// Regola unica dei tempi: una carta giocata oggi vale dal prossimo giorno di Borsa fino a fine sessione, mai sul passato.
// "Oggi" è il giorno di New York: giocata la sera della vittoria o nella notte (entro le 6:00 italiane) vale per tutta la sessione.
export const MAX_CARDS_IN_HAND = 2;

export type CardKind = "positiva" | "attacco" | "difesa" | "vincolo" | "opzione";

/** Dati fissi di una carta. I testi (nome, chi la riceve, effetto, motto) sono nel dizionario, area «cardInfo»: `cardText` */
export type CardInfo = {
  type: CardType;
  kind: CardKind;
  icon: string;
  passive: boolean; // si attiva da sola (non va giocata)
  motto: boolean; // ha una frase sua (nel dizionario: «<tipo>.motto»)
};

export const CARDS: Record<CardType, CardInfo> = {
  jolly: { type: "jolly", kind: "positiva", icon: "/cards/jolly.svg", passive: false, motto: false },
  virus: { type: "virus", kind: "attacco", icon: "/cards/virus.svg", passive: false, motto: false },
  scudo: { type: "scudo", kind: "difesa", icon: "/cards/scudo.svg", passive: true, motto: false },
  paracadute: { type: "paracadute", kind: "positiva", icon: "/cards/paracadute.svg", passive: false, motto: false },
  mercato: { type: "mercato", kind: "positiva", icon: "/cards/mercato.svg", passive: false, motto: false },
  congelamento: { type: "congelamento", kind: "attacco", icon: "/cards/congelamento.svg", passive: false, motto: false },
  colpo: { type: "colpo", kind: "vincolo", icon: "/cards/colpo.svg", passive: true, motto: true },
  robinhood: { type: "robinhood", kind: "positiva", icon: "/cards/robinhood.svg", passive: false, motto: true },
  airbag: { type: "airbag", kind: "opzione", icon: "/cards/airbag.svg", passive: false, motto: true },
  autostop: { type: "autostop", kind: "opzione", icon: "/cards/autostop.svg", passive: false, motto: true },
};

export type CardTexts = { name: string; who: string; effect: string; motto?: string };

/**
 * Testi di una carta nella lingua del traduttore dell'area «cardInfo»
 * (`useTranslations("cardInfo")` nel browser, `translator(lingua, "cardInfo")` sul server: vedi `card-texts.ts`).
 */
export function cardText(type: CardType, t: Tr): CardTexts {
  return {
    name: t(`${type}.name`),
    who: t(`${type}.who`),
    effect: t(`${type}.effect`),
    motto: CARDS[type].motto ? t(`${type}.motto`) : undefined,
  };
}

/** Categoria della carta («positiva», «attacco»…) nella lingua del traduttore dell'area «cardInfo» */
export const cardKindText = (type: CardType, t: Tr) => t(`kind.${CARDS[type].kind}`);

export const isOptionCard = (type: string): type is OptionCard => (OPTION_CARDS as readonly string[]).includes(type);

/** Ultimo istante per comprare un'opzione: la chiusura di Wall Street del 1° giorno della sessione per cui vale */
export function optionDeadline(session: { startDate: string }): Date {
  return marketCloseInstant(session.startDate);
}

/** Si può ancora chiedere il prezzo / comprare un'opzione? */
export function optionPlayable(session: { startDate: string }, now: Date): boolean {
  return now.getTime() < optionDeadline(session).getTime();
}

export const ATTACK_CARDS: CardType[] = ["virus", "congelamento"];

export function isCardType(v: string): v is CardType {
  return (CARD_TYPES as readonly string[]).includes(v);
}

// ---------------------------------------------------------------- tempi di gioco (funzioni pure)

/** Robin Hood: si gioca solo fino alla fine del 1° giorno della sessione (giorno di New York, cioè fino alle 6:00 italiane del giorno dopo) */
export function robinHoodPlayable(session: { startDate: string }, now: Date): boolean {
  return nyParts(now).date <= session.startDate;
}

/** Ultimo istante per giocare la Robin Hood: mezzanotte di New York alla fine del 1° giorno della sessione */
export function robinHoodDeadline(session: { startDate: string }): Date {
  return nyMidnightInstant(addDays(session.startDate, 1));
}

/** Primo giorno in cui vale una carta giocata adesso: il giorno di Borsa dopo quello di New York in corso */
export function cardStartDate(now: Date, extra?: ClosedDays): string {
  return nextTradingDay(nyParts(now).date, extra);
}

/** Si può ancora giocare una carta nella sessione? (deve valere almeno l'ultimo giorno: entro la mezzanotte di New York che lo apre) */
export function cardPlayable(session: { endDate: string }, now: Date, extra?: ClosedDays): boolean {
  return cardStartDate(now, extra) <= session.endDate;
}

/** Ultimo istante per giocare una carta nella sessione: mezzanotte di New York dell'ultimo giorno (le 6:00 italiane, a volte le 5:00) */
export function lastPlayInstant(session: { endDate: string }): Date {
  return nyMidnightInstant(session.endDate);
}

/** Giorni di Borsa coperti da una carta che vale da `from` fino a fine sessione */
export function coveredDays(from: string, session: { endDate: string }, extra?: ClosedDays): number {
  return from <= session.endDate ? tradingDaysBetween(from, session.endDate, extra).length : 0;
}

/** Paracadute: perdita massima (frazione, es. 0.02) = % del Master per ogni giorno coperto, fino al massimo del Master */
export function parachuteFloor(season: { parachuteDailyPct: number; parachuteMaxPct: number }, days: number): number {
  return Math.min(season.parachuteDailyPct * days, season.parachuteMaxPct) / 100;
}
