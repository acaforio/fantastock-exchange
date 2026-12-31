import { CARDS, CARD_TYPES, MAX_PLAYED_PER_SESSION, isOptionCard } from "@/lib/cards-catalog";
import { cardTexts, optionRule, parachuteRule, spikeRule } from "@/lib/card-texts";
import type { OptionParams } from "@/lib/options";
import type { ReactNode } from "react";
import { getFormat, getTranslations } from "@/i18n/server";
import Link from "@/components/Link";
import { FundIcon } from "@/components/FundPanel";
import { fmtUsdCap } from "@/lib/market-cap-rules";
import { fairTimingRule } from "@/lib/fair-timing";
import { getLocale } from "@/i18n/server";
import { asTr } from "@/i18n/tr";
import { cashRule } from "@/lib/portfolio-rules";

type Props = {
  rewards: number[];
  rewardSharePct: number;
  dailyReward: number;
  enabledCards: string[];
  parachuteDailyPct: number;
  parachuteMaxPct: number;
  spikeSigma?: number;
  spikeMinPct?: number;
  benchmarks?: string[]; // nomi dei benchmark di confronto della stagione
  factorTeam?: string; // Factor Team: off, hold o rebalance
  minMarketCap?: number; // capitalizzazione minima delle azioni in dollari (0 = nessun limite)
  options?: OptionParams & { numSessions: number }; // parametri delle opzioni (Airbag e Autostop)
  fairTiming?: boolean; // «Prezzi senza vantaggio»: blocco per Borsa, carte dalla prima chiusura dopo la giocata
  cash?: { cashMaxPct: number; cashRatePct: number }; // liquidità remunerata (quota massima 0 = spenta)
  currency?: "USD" | "EUR"; // valuta degli importi della stagione (euro con l'effetto cambio in base EUR)
  fxBase?: "USD" | "EUR" | null; // effetto cambio attivo: valuta base
  arena?: { quorumPct: number; visiblePct: number } | null; // Take Profit Arena: gareggiano i Fondi dei Clan (niente premi né carte)
  compact?: boolean;
};

/** Informativa della stagione: premi e carte scelti dal Master (visibile a tutti) */
export async function SeasonRules({
  rewards,
  rewardSharePct,
  dailyReward,
  enabledCards,
  parachuteDailyPct,
  parachuteMaxPct,
  spikeSigma = 3,
  spikeMinPct = 10,
  benchmarks = [],
  factorTeam = "off",
  minMarketCap = 0,
  options,
  fairTiming = false,
  cash,
  currency = "USD",
  fxBase = null,
  arena = null,
  compact = false,
}: Props) {
  const [t, tc, f, locale, tpr] = await Promise.all([getTranslations("seasonRules"), getTranslations("common"), getFormat(), getLocale(), getTranslations("portfolioRules")]);
  const fmtMoney = f.moneyFmt(currency);
  const card = cardTexts(locale);
  const b = (c: ReactNode) => <b className="text-ink">{c}</b>;
  // regole che valgono in ogni modalità (anche nell'Arena)
  const extras = (
    <>
      {minMarketCap > 0 && (
        <p className="mt-1 text-sm text-muted">
          {t.rich("minCap", { cap: fmtUsdCap(minMarketCap), b })}
        </p>
      )}
      {benchmarks.length > 0 && (
        <p className="mt-1 text-sm text-muted">
          {t.rich("benchmarks", { list: benchmarks.join(", "), b })}
        </p>
      )}
      {(factorTeam === "hold" || factorTeam === "rebalance") && !arena && (
        <p className="mt-1 text-sm text-muted">
          {t.rich(factorTeam === "hold" ? "factorsHold" : "factorsRebalance", {
            b,
            link: (c) => (
              <Link href="/guida#factor-team" className="text-cyan hover:underline">
                {c}
              </Link>
            ),
          })}
        </p>
      )}
      {fxBase && (
        <p className="mt-1 text-sm text-muted">
          {t.rich("fx", { cur: fxBase === "EUR" ? t("euro") : t("dollars"), b })}
        </p>
      )}
      {cash && cash.cashMaxPct > 0 && (
        <p className="mt-1 text-sm text-muted">
          {t.rich("cash", { rule: cashRule(cash, asTr(tpr)), b })}
        </p>
      )}
      {fairTiming && (
        <p className="mt-1 text-sm text-muted">
          {t.rich("fair", { rule: fairTimingRule(locale), b })}
        </p>
      )}
    </>
  );
  return (
    <div className={`grid gap-4 ${compact || arena ? "" : "lg:grid-cols-2"}`}>
      {arena && (
        <div className="rounded-xl border border-gold/50 bg-gold/5 p-4" aria-label={t("arenaAria")}>
          <div className="font-mono font-semibold text-[11px] uppercase tracking-[0.1em] text-gold">🏟️ Take Profit Arena</div>
          <p className="mt-2 text-sm text-ink/90">{t.rich("arenaText", { b: (c) => <b>{c}</b> })}</p>
          <p className="mt-1 text-sm text-muted">{t("arenaQuorum", { quorum: f.fmtNumber(arena.quorumPct), visible: f.fmtNumber(arena.visiblePct) })}</p>
          {extras}
        </div>
      )}
      {!arena && (
      <div className="rounded-xl border border-line bg-bg/50 p-4">
        <div className="font-mono font-semibold text-[11px] uppercase tracking-[0.1em] text-gold">{t("prizesTitle")}</div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {rewards.map((r, i) => (
            <span key={i} className="rounded-md border border-line bg-panel-2 px-2 py-1 font-display text-xs text-ink">
              <span className={["text-gold", "text-silver", "text-bronze"][i] ?? "text-muted"}>{tc("ordinal", { n: i + 1 })}</span> {fmtMoney(r)}
            </span>
          ))}
        </div>
        <p className="mt-2 text-sm text-muted">
          {t.rich("rewardShare", { pct: f.fmtNumber(rewardSharePct), max: rewards.length, b })}
        </p>
        <p className="mt-1 text-sm text-muted">
          {dailyReward > 0 ? t.rich("bull", { amount: fmtMoney(dailyReward), b }) : t("bullOff")}
        </p>
        {extras}
        <p className="mt-1 text-sm text-muted">
          <FundIcon /> {t.rich("fund", { b })}
        </p>
      </div>
      )}
      {!arena && (
      <div className="rounded-xl border border-line bg-bg/50 p-4">
        <div className="font-mono font-semibold text-[11px] uppercase tracking-[0.1em] text-gold">{t("cardsTitle")}</div>
        <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
          {CARD_TYPES.map((ct) => {
            const c = { ...CARDS[ct], ...card(ct) };
            const on = enabledCards.includes(ct);
            return (
              <li key={ct} className={`flex items-center gap-2 text-sm ${on ? "text-ink" : "text-muted line-through opacity-60"}`} title={on ? (ct === "paracadute" ? parachuteRule({ parachuteDailyPct, parachuteMaxPct }, locale) : ct === "colpo" || ct === "robinhood" ? `${c.effect}. ${spikeRule({ spikeSigma, spikeMinPct }, locale)}` : isOptionCard(ct) && options ? `${c.effect}. ${optionRule(options, locale)}` : c.effect) : t("disabled")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.icon} alt="" className="h-5 w-5" />
                {c.name}
                {!on && <span className="text-[10px] no-underline">{t("off")}</span>}
              </li>
            );
          })}
        </ul>
        {enabledCards.length === 0 && <p className="mt-2 text-sm text-muted">{t("noCards")}</p>}
        {enabledCards.length > 0 && (
          <p className="mt-2 text-sm text-muted">
            ⏱️{" "}
            {fairTiming ? t("timingFair") : t("timingNormal")}
            {t("maxPlayed", { max: MAX_PLAYED_PER_SESSION })}
            {enabledCards.includes("paracadute") && ` 🪂 ${parachuteRule({ parachuteDailyPct, parachuteMaxPct }, locale)}.`}
            {(enabledCards.includes("colpo") || enabledCards.includes("robinhood")) && ` ⚡ ${spikeRule({ spikeSigma, spikeMinPct }, locale)}.`}
            {options && enabledCards.some(isOptionCard) && ` 📈 ${optionRule(options, locale)}.`}
          </p>
        )}
      </div>
      )}
    </div>
  );
}
