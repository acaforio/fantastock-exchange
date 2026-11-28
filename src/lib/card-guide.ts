// «Come si usa» ed esempio di ogni carta, con i numeri della stagione (funzione pura: Guida, pagina Carte, avviso in dashboard).
// Le frasi sono nel dizionario, area «cardGuide»: chi chiama passa il traduttore di quell'area e i formati della sua lingua.
import { optionFairPct, withMarkup } from "./options";
import type { Format } from "./format";
import type { CardType } from "./cards-catalog";
import type { Tr } from "@/i18n/tr";

export type CardGuideParams = {
  initialCapital: number;
  currency?: "USD" | "EUR";
  sessionDays: number;
  parachuteDailyPct: number;
  parachuteMaxPct: number;
  spikeMinPct: number;
  optionMarkupPct: number;
  optionRatePct: number;
  fairTiming: boolean;
};

export type CardGuide = { how: string[]; example: string };

/** Come si usa una carta (passi brevi) e un esempio con i numeri della stagione */
export function cardGuide(type: CardType, p: CardGuideParams, t: Tr, f: Format): CardGuide {
  const money = (v: number) => f.fmtMoney(v, 0, p.currency ?? "USD");
  const n = (v: number) => f.fmtPrice(v); // al massimo 2 decimali
  const pts = (v: number) => f.fmtDecimal(v * 100); // punti con 2 decimali
  const C = p.initialCapital;
  const start = p.fairTiming ? t("startFair") : t("startNormal");
  const steps = (...keys: string[]) => keys.map((k) => t(`${type}.${k}`, { start, daily: n(p.parachuteDailyPct), max: n(p.parachuteMaxPct) }));
  switch (type) {
    case "jolly": {
      const stake = C * 0.25;
      return { how: steps("how1", "how2", "how3"), example: t("jolly.example", { stake: money(stake), gain: money(stake * 0.08) }) };
    }
    case "virus":
      return { how: steps("how1", "how2", "how3"), example: t("virus.example") };
    case "scudo":
      return { how: steps("how1", "how2"), example: t("scudo.example") };
    case "paracadute": {
      const full = Math.min(p.parachuteDailyPct * p.sessionDays, p.parachuteMaxPct);
      return { how: steps("how1", "how2", "how3"), example: t("paracadute.example", { days: p.sessionDays, full: n(full) }) };
    }
    case "mercato":
      return { how: steps("how1", p.fairTiming ? "how2Fair" : "how2", "how3"), example: t("mercato.example", { stake: money(C * 0.2) }) };
    case "congelamento":
      return { how: steps("how1", "how2", "how3"), example: t("congelamento.example") };
    case "colpo":
      return { how: steps("how1", "how2", "how3"), example: t("colpo.example") };
    case "robinhood":
      return { how: steps("how1", "how2", "how3"), example: t("robinhood.example", { rise: n(p.spikeMinPct + 5), min: n(p.spikeMinPct) }) };
    case "airbag": {
      const premium = withMarkup(optionFairPct("put", 1, 0.14, p.sessionDays, p.optionRatePct), p.optionMarkupPct);
      return {
        how: steps("how1", "how2", "how3"),
        example: t("airbag.example", { capital: money(C), premium: pts(premium), cost: money(C * premium), refund: money(C * 0.04), net: pts(0.03 - premium) }),
      };
    }
    case "autostop": {
      const premium = withMarkup(optionFairPct("call", 1, 0.2, p.sessionDays, p.optionRatePct), p.optionMarkupPct);
      return {
        how: steps("how1", "how2", "how3"),
        example: t("autostop.example", { capital: money(C), premium: pts(premium), cost: money(C * premium), gain: money(C * 0.04), net: pts(0.04 - premium) }),
      };
    }
  }
}

/** Parametri degli esempi dalla stagione */
export function cardGuideParams(season: {
  initialCapital: number;
  sessionDays: number;
  parachuteDailyPct: number;
  parachuteMaxPct: number;
  spikeMinPct: number;
  optionMarkupPct: number;
  optionRatePct: number;
  fairTiming: boolean;
  fxEnabled?: boolean;
  baseCurrency?: string;
}): CardGuideParams {
  return {
    initialCapital: season.initialCapital,
    currency: season.fxEnabled && season.baseCurrency === "EUR" ? "EUR" : "USD",
    sessionDays: season.sessionDays,
    parachuteDailyPct: season.parachuteDailyPct,
    parachuteMaxPct: season.parachuteMaxPct,
    spikeMinPct: season.spikeMinPct,
    optionMarkupPct: season.optionMarkupPct,
    optionRatePct: season.optionRatePct,
    fairTiming: season.fairTiming,
  };
}
