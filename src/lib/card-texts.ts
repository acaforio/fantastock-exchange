// Testi delle carte per il server e il motore, nella lingua indicata (italiano se non indicata).
// NON va importato dai componenti del browser: porta con sé i dizionari. Nel browser: `cardText(tipo, useTranslations("cardInfo"))`.
import { translator } from "@/i18n/messages";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";
import { asTr } from "@/i18n/tr";
import { makeFormat } from "./format";
import { optionSchedule, type OptionParams } from "./options";
import { cardText, type CardTexts, type CardType } from "./cards-catalog";

/** Testi delle carte in una lingua: `const card = cardTexts(locale); card("jolly").name` */
export function cardTexts(locale: Locale = DEFAULT_LOCALE): (type: CardType) => CardTexts {
  const t = asTr(translator(locale, "cardInfo"));
  return (type) => cardText(type, t);
}

/** Nome di una carta («Jolly», «Joker»…) */
export const cardName = (type: CardType, locale: Locale = DEFAULT_LOCALE) => cardTexts(locale)(type).name;

/** Testo del Paracadute con i valori della stagione */
export function parachuteRule(season: { parachuteDailyPct: number; parachuteMaxPct: number }, locale: Locale = DEFAULT_LOCALE): string {
  const n = makeFormat(locale).fmtPrice; // al massimo 2 decimali
  return translator(locale, "cardRules")("parachute", { daily: n(season.parachuteDailyPct), max: n(season.parachuteMaxPct) });
}

/** Testo delle opzioni con i valori della stagione: quando arrivano e come si calcola il premio */
export function optionRule(season: OptionParams & { numSessions: number }, locale: Locale = DEFAULT_LOCALE): string {
  const t = translator(locale, "cardRules");
  const n = makeFormat(locale).fmtPrice;
  const at = optionSchedule(season.numSessions);
  const when = at.length ? t(at.length === 1 ? "optionWhenOne" : "optionWhenMany", { list: at.join(", ") }) : t("optionWhenNever");
  return t("option", {
    when,
    markup: n(season.optionMarkupPct),
    floor: n(season.optionVolFloorPct),
    newVol: n(season.optionNewStockVolPct),
    rate: n(season.optionRatePct),
  });
}

/** Testo della soglia degli scatti con i valori della stagione */
export function spikeRule(season: { spikeSigma: number; spikeMinPct: number }, locale: Locale = DEFAULT_LOCALE): string {
  const n = makeFormat(locale).fmtPrice;
  return translator(locale, "cardRules")("spike", { sigma: n(season.spikeSigma), min: n(season.spikeMinPct) });
}

/** Una carta che ha toccato un portafoglio, come la restituiscono le classifiche (`CardMark` in `standings.ts`) */
export type CardMarkData = {
  type: CardType;
  blocked: boolean;
  symbol: string | null; // titolo colpito o scelto (venduto, per il Mercato)
  swap: string | null; // Mercato: titolo comprato
  other: string; // l'altro giocatore: chi ha attaccato, chi è stato parato dallo Scudo, il portafoglio dell'Autostop
  premiumPct: number | null; // opzioni: premio pagato
  bonusPct: number | null; // Robin Hood: quota
};

/** Etichetta di una carta in classifica e nella contabilità della sessione («Jolly su AAPL», «Carta Virus di Rossi (parato)»…) */
export function cardMarkLabel(m: CardMarkData, locale: Locale = DEFAULT_LOCALE): string {
  const t = translator(locale, "cardMarks");
  const f = makeFormat(locale);
  const name = cardName(m.type, locale);
  const premium = t("premium", { pct: f.fmtPct(-(m.premiumPct ?? 0)) });
  const symbol = m.symbol ?? "";
  switch (m.type) {
    case "airbag":
      return t("airbag", { premium });
    case "autostop":
      return t("autostop", { nick: m.other, premium });
    case "jolly":
    case "paracadute":
      return t("onStock", { name, symbol });
    case "robinhood":
      return t("robinhood", { symbol, pct: f.fmtPct(m.bonusPct ?? 0) });
    case "mercato":
      return t("mercato", { sold: symbol, bought: m.swap ?? "" });
    case "scudo":
      return t("scudo", { nick: m.other });
    default:
      return t("attack", {
        name,
        nick: m.other,
        on: m.symbol ? t("attackOn", { symbol: m.symbol }) : "",
        blocked: m.blocked ? t("attackBlocked") : "",
      });
  }
}
