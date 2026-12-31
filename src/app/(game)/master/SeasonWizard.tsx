"use client";

import { useActionState, useState } from "react";
import { createSeason, updateSeason } from "./actions";
import type { Season } from "@/lib/season";
import { DEFAULT_REWARDS, buildSeasonPlan, validateSeasonParams } from "@/lib/season-plan";
import { closedReason, closedReasonText } from "@/lib/calendar";
import { SessionsTable } from "@/components/SessionsTable";
import { CARDS, CARD_TYPES, cardText, isOptionCard } from "@/lib/cards-catalog";
import { useFormat, useLocale, useTranslations } from "@/i18n/client";
import { asTr } from "@/i18n/tr";
import { MIN_OPTION_SESSIONS } from "@/lib/options";
import type { BenchmarkKind } from "@/lib/benchmarks";
import { BenchmarkBadge } from "@/components/BenchmarkBadge";
import { FACTOR_MODES, isFactorMode, type FactorMode } from "@/lib/factor-catalog";
import { fmtUsdCap } from "@/lib/market-cap-rules";
import { DEFAULT_QUORUM_PCT, DEFAULT_VISIBLE_PCT, quorumTable } from "@/lib/arena";

export type WizardBenchmark = { id: number; name: string; kind: BenchmarkKind; avatar: string; size: number };
type Props = {
  today: string;
  extra: string[];
  suggestedStart: string;
  simulatedNow?: string | null;
  benchmarks?: WizardBenchmark[];
  /** Identikit brevi del Factor Team (scritti dal server) */
  factorList?: React.ReactNode;
  /** Modifica di una stagione non ancora partita: valori di partenza presi dalla stagione */
  initial?: Season;
  /** Modifica: ci sono già iscritti, la modalità (Classica o Arena) resta quella */
  modeLocked?: boolean;
  /** Modifica: portafogli della sessione 1 già registrati (quelli non più validi si annullano con la spunta) */
  draftCount?: number;
};

function Field({ label, hint, children }: { label: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <span className="label">{label}</span>
      {children}
      {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
    </div>
  );
}

export function SeasonWizard({ today, extra, suggestedStart, simulatedNow = null, benchmarks = [], factorList, initial, modeLocked = false, draftCount = 0 }: Props) {
  const s = initial;
  const [state, action, pending] = useActionState(s ? updateSeason : createSeason, undefined);
  const cardInfo = asTr(useTranslations("cardInfo"));
  const t = useTranslations("wizard");
  const tc = useTranslations("common");
  const tk = useTranslations("benchmarkKind");
  const th = asTr(useTranslations("holidays"));
  const tp = asTr(useTranslations("seasonPlan"));
  const locale = useLocale();
  const fmt = useFormat();
  const { approxDuration, closeTimeRome, fmtDate } = fmt;
  const b = (c: React.ReactNode) => <b>{c}</b>;
  const hi = (c: React.ReactNode) => <b className="text-ink">{c}</b>;
  const isArena = s?.mode === "arena";
  const [f, setF] = useState({
    name: s?.name ?? t("defaultName"),
    startDate: s?.startDate ?? suggestedStart,
    seasonDays: s?.seasonDays ?? 252,
    sessionDays: s?.sessionDays ?? 21,
    rebalanceDays: s?.rebalanceDays ?? 5,
    numStocks: s?.numStocks ?? 8,
    maxChanges: s?.maxChanges ?? 3,
    initialCapital: s?.initialCapital ?? 100000,
    missingPenaltyPct: s?.missingPenaltyPct ?? 5,
    rewardSharePct: s?.rewardSharePct ?? 30,
    dailyReward: s && !isArena ? s.dailyReward : 50,
    parachuteDailyPct: s?.parachuteDailyPct ?? 1,
    parachuteMaxPct: s?.parachuteMaxPct ?? 5,
    spikeSigma: s?.spikeSigma ?? 3,
    spikeMinPct: s?.spikeMinPct ?? 10,
    optionMarkupPct: s?.optionMarkupPct ?? 20,
    optionVolFloorPct: s?.optionVolFloorPct ?? 10,
    optionNewStockVolPct: s?.optionNewStockVolPct ?? 60,
    optionRatePct: s?.optionRatePct ?? 0,
    minMarketCapM: s ? s.minMarketCap / 1e6 : 1000, // proposta: 1 miliardo di $ (fuori micro cap e penny stock)
    isTest: s?.isTest ?? false,
    fairTiming: s?.fairTiming ?? false,
    cashOn: (s?.cashMaxPct ?? 0) > 0,
    cashMaxPct: s && s.cashMaxPct > 0 ? s.cashMaxPct : 10, // proposta: azioni almeno al 90%
    cashRatePct: s && s.cashMaxPct > 0 ? s.cashRatePct : 3,
    fxEnabled: s?.fxEnabled ?? false,
    baseCurrency: (s?.fxEnabled && s.baseCurrency === "USD" ? "USD" : "EUR") as "EUR" | "USD", // proposta: euro virtuali
  });
  const fmtMoney = fmt.moneyFmt(f.fxEnabled ? f.baseCurrency : "USD");
  const [rewards, setRewards] = useState<number[]>(s && !isArena ? s.rewards : DEFAULT_REWARDS);
  const [cards, setCards] = useState<string[]>(s && !isArena ? s.enabledCards : [...CARD_TYPES]);
  const [benchIds, setBenchIds] = useState<number[]>(s?.benchmarkIds ?? []);
  const [factorTeam, setFactorTeam] = useState<FactorMode>(isFactorMode(s?.factorTeam) ? s.factorTeam : "off");
  // Take Profit Arena: gareggiano i Fondi dei Clan, solo performance (niente premi, Toro del giorno e carte)
  const [arena, setArena] = useState(isArena);
  const [arenaQuorumPct, setArenaQuorumPct] = useState(s?.arenaQuorumPct ?? DEFAULT_QUORUM_PCT);
  const [arenaVisiblePct, setArenaVisiblePct] = useState(s?.arenaVisiblePct ?? DEFAULT_VISIBLE_PCT);
  const [dropDrafts, setDropDrafts] = useState(false);
  const activeCards = arena ? [] : cards;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF((prev) => ({ ...prev, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.type === "number" ? e.target.valueAsNumber : e.target.value }));

  // Airbag e Autostop solo con almeno 4 sessioni: sotto, restano fuori da sole (senza bloccare il modulo)
  const optionsAllowed = Math.floor(f.seasonDays / f.sessionDays) >= MIN_OPTION_SESSIONS;
  const enabled = optionsAllowed ? activeCards : activeCards.filter((c) => !isOptionCard(c));
  const params = { ...f, rewards: arena ? [0] : rewards, dailyReward: arena ? 0 : f.dailyReward, enabledCards: enabled, cashMaxPct: f.cashOn ? f.cashMaxPct : 0, cashRatePct: f.cashOn ? f.cashRatePct : 0 };
  const errors = validateSeasonParams(params, today, extra, { t: tp, fmtDate });
  const plan = errors.length ? null : buildSeasonPlan(params, today, extra);
  const startClosed = f.startDate ? closedReason(f.startDate, extra) : null;

  return (
    <form action={action} className="space-y-6">
      {s && <input type="hidden" name="seasonId" value={s.id} />}
      <div className="panel space-y-6 p-6">
        {simulatedNow && (
          <div className="rounded-lg border border-loss/50 bg-loss/10 px-4 py-3 text-ink/90">
            {t.rich("timeMachine", { date: fmtDate(today), b, loss: (c) => <b className="text-loss">{c}</b> })}
          </div>
        )}
        <div>
          <h2 className="headline text-2xl">{s ? t("editTitle", { name: s.name }) : t("newTitle")}</h2>
          <p className="text-muted">{t.rich("durations", { b: hi })}</p>
          {s && (
            <p className="mt-2 rounded-md border border-gold/40 bg-gold/10 px-3 py-2 text-sm text-ink/90">
              {t("editNote")}
            </p>
          )}
        </div>

        <div className="rounded-xl border border-gold/40 bg-gold/5 p-4" aria-label={t("modeAria")}>
          <span className="label">{t("mode")}</span>
          <input type="hidden" name="mode" value={arena ? "arena" : "classic"} />
          <div className="flex flex-wrap gap-2">
            {[
              [false, t("classic"), t("classicHint")],
              [true, t("arena"), t("arenaHint")],
            ].map(([on, label, hint]) => (
              <button
                key={String(on)}
                type="button"
                aria-pressed={arena === on}
                disabled={modeLocked && arena !== on}
                onClick={() => setArena(on as boolean)}
                className={`flex-1 rounded-xl border px-4 py-3 text-left transition disabled:cursor-not-allowed disabled:opacity-40 ${arena === on ? "border-gold bg-gold/15" : "border-line hover:border-gold/50"}`}
              >
                <b className="font-display text-ivory">{label as string}</b>
                <span className="block text-xs text-muted">{hint as string}</span>
              </button>
            ))}
          </div>
          {modeLocked && <p className="mt-2 text-sm text-muted">{t("modeLocked")}</p>}
          {arena && (
            <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1fr_1.2fr]">
              <Field label={t("quorum")} hint={t("quorumHint")}>
                <input name="arenaQuorumPct" type="number" min={1} max={100} step="any" className="input" value={Number.isNaN(arenaQuorumPct) ? "" : arenaQuorumPct} onChange={(e) => setArenaQuorumPct(e.target.valueAsNumber)} required />
              </Field>
              <Field label={t("visible")} hint={t("visibleHint")}>
                <input name="arenaVisiblePct" type="number" min={0} max={100} step="any" className="input" value={Number.isNaN(arenaVisiblePct) ? "" : arenaVisiblePct} onChange={(e) => setArenaVisiblePct(e.target.valueAsNumber)} required />
              </Field>
              <div className="rounded-lg border border-line bg-bg/50 p-3 text-sm" aria-label={t("equity")}>
                <div className="font-mono font-semibold text-[11px] uppercase tracking-[0.1em] text-gold">{t("equity")}</div>
                <table className="mt-1 w-full">
                  <thead className="text-xs text-muted">
                    <tr>
                      <th className="text-left font-normal">{t("colLargest")}</th>
                      <th className="text-right font-normal">{t("colMin")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(arenaQuorumPct > 0 ? quorumTable(arenaQuorumPct) : []).map((r) => (
                      <tr key={r.from}>
                        <td className="num">{t("players", { range: r.from === r.to ? String(r.from) : `${r.from}–${r.to}` })}</td>
                        <td className="num text-right font-semibold text-ivory">{r.quorum}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={t("name")}>
            <input name="name" className="input" value={f.name} onChange={set("name")} maxLength={60} required />
          </Field>
          <Field
            label={t("start")}
            hint={startClosed ? t("startClosed", { reason: closedReasonText(startClosed, th) }) : f.startDate && fmtDate(f.startDate)}
          >
            <input name="startDate" type="date" className="input" value={f.startDate} onChange={set("startDate")} required />
          </Field>
          <Field label={t("seasonDays")} hint={approxDuration(f.seasonDays || 0)}>
            <input name="seasonDays" type="number" min={2} className="input" value={f.seasonDays || ""} onChange={set("seasonDays")} required />
          </Field>
          <Field label={t("sessionDays")} hint={approxDuration(f.sessionDays || 0)}>
            <input name="sessionDays" type="number" min={2} className="input" value={f.sessionDays || ""} onChange={set("sessionDays")} required />
          </Field>
          <Field label={t("rebalanceDays")} hint={t("rebalanceHint", { n: f.rebalanceDays || "?", approx: approxDuration(f.rebalanceDays || 0) })}>
            <input name="rebalanceDays" type="number" min={1} className="input" value={f.rebalanceDays || ""} onChange={set("rebalanceDays")} required />
          </Field>
          <Field label={t("numStocks")} hint={t("numStocksHint")}>
            <input name="numStocks" type="number" min={1} max={30} className="input" value={f.numStocks || ""} onChange={set("numStocks")} required />
          </Field>
          <Field label={t("maxChanges")} hint={t("maxChangesHint")}>
            <input name="maxChanges" type="number" min={0} className="input" value={Number.isNaN(f.maxChanges) ? "" : f.maxChanges} onChange={set("maxChanges")} required />
          </Field>
          <Field label={t("capital", { cur: f.fxEnabled && f.baseCurrency === "EUR" ? "€" : "$" })} hint={f.initialCapital ? fmtMoney(f.initialCapital) : undefined}>
            <input name="initialCapital" type="number" min={1000} step="any" className="input" value={f.initialCapital || ""} onChange={set("initialCapital")} required />
          </Field>
          <Field label={t("penalty")} hint={t("penaltyHint")}>
            <input name="missingPenaltyPct" type="number" min={0} max={100} step="any" className="input" value={Number.isNaN(f.missingPenaltyPct) ? "" : f.missingPenaltyPct} onChange={set("missingPenaltyPct")} required />
          </Field>
        </div>

        {arena ? (
          <>
            <input type="hidden" name="rewards" value={0} />
            <input type="hidden" name="rewardSharePct" value={f.rewardSharePct} />
            <input type="hidden" name="dailyReward" value={0} />
          </>
        ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <div>
            <span className="label">{t("rewards")}</span>
            <p className="mb-2 text-sm text-muted">{t("rewardsHint")}</p>
            <div className="grid grid-cols-2 gap-2">
              {rewards.map((r, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className={`w-9 font-display font-bold ${["text-gold", "text-silver", "text-bronze"][i] ?? "text-muted"}`}>{tc("ordinal", { n: i + 1 })}</span>
                  <input
                    name="rewards"
                    type="number"
                    min={0}
                    step="any"
                    className="input px-3 py-1.5"
                    value={Number.isNaN(r) ? "" : r}
                    onChange={(e) => setRewards((rs) => rs.map((x, j) => (j === i ? e.target.valueAsNumber : x)))}
                  />
                </div>
              ))}
            </div>
            <div className="mt-2 flex gap-3 text-sm">
              {rewards.length < 10 && (
                <button type="button" className="text-cyan hover:underline" onClick={() => setRewards((rs) => [...rs, 0])}>
                  {t("addPlace")}
                </button>
              )}
              {rewards.length > 1 && (
                <button type="button" className="text-loss hover:underline" onClick={() => setRewards((rs) => rs.slice(0, -1))}>
                  {t("removePlace")}
                </button>
              )}
            </div>
          </div>
          <div className="space-y-4">
            <Field label={t("share")} hint={t("shareHint")}>
              <input name="rewardSharePct" type="number" min={1} max={100} className="input" value={Number.isNaN(f.rewardSharePct) ? "" : f.rewardSharePct} onChange={set("rewardSharePct")} required />
            </Field>
            <Field label={t("bull")} hint={t("bullHint")}>
              <input name="dailyReward" type="number" min={0} step="any" className="input" value={Number.isNaN(f.dailyReward) ? "" : f.dailyReward} onChange={set("dailyReward")} required />
            </Field>
          </div>
        </div>
        )}

        {!arena && (
        <div>
          <span className="label">{t("cards")}</span>
          <p className="mb-3 text-sm text-muted">{t("cardsHint")}</p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {CARD_TYPES.map((ct) => {
              const c = { ...CARDS[ct], ...cardText(ct, cardInfo) };
              const unavailable = isOptionCard(ct) && !optionsAllowed;
              const on = enabled.includes(ct);
              return (
                <label key={ct} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${on ? "border-gold/50 bg-gold/5" : "border-line bg-bg/40 opacity-60"}`}>
                  <input
                    type="checkbox"
                    name="cards"
                    value={ct}
                    checked={on}
                    disabled={unavailable}
                    onChange={(e) => setCards((cs) => (e.target.checked ? [...cs, ct] : cs.filter((x) => x !== ct)))}
                    className="mt-1 h-4 w-4 accent-[var(--color-gold)]"
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.icon} alt="" className="h-8 w-8" />
                  <span className="min-w-0">
                    <b className="text-ivory">{c.name}</b>
                    <span className="block text-xs text-muted">{unavailable ? t("optionsNeed", { n: MIN_OPTION_SESSIONS }) : c.who}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>
        )}

        {activeCards.includes("paracadute") && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("parachuteDaily")} hint={t("parachuteDailyHint")}>
              <input name="parachuteDailyPct" type="number" min={0} max={100} step="any" className="input" value={Number.isNaN(f.parachuteDailyPct) ? "" : f.parachuteDailyPct} onChange={set("parachuteDailyPct")} required />
            </Field>
            <Field label={t("parachuteMax")} hint={t("parachuteMaxHint")}>
              <input name="parachuteMaxPct" type="number" min={0} max={100} step="any" className="input" value={Number.isNaN(f.parachuteMaxPct) ? "" : f.parachuteMaxPct} onChange={set("parachuteMaxPct")} required />
            </Field>
          </div>
        )}
        {!activeCards.includes("paracadute") && (
          <>
            <input type="hidden" name="parachuteDailyPct" value={f.parachuteDailyPct} />
            <input type="hidden" name="parachuteMaxPct" value={f.parachuteMaxPct} />
          </>
        )}

        {(activeCards.includes("colpo") || activeCards.includes("robinhood")) && (
          <div>
            <p className="mb-3 text-sm text-muted">
              {t.rich("spikesIntro", { hi, b })}
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("spikeSigma")} hint={t("spikeSigmaHint")}>
                <input name="spikeSigma" type="number" min={1} max={10} step="any" className="input" value={Number.isNaN(f.spikeSigma) ? "" : f.spikeSigma} onChange={set("spikeSigma")} required />
              </Field>
              <Field label={t("spikeMin")} hint={t("spikeMinHint")}>
                <input name="spikeMinPct" type="number" min={1} max={100} step="any" className="input" value={Number.isNaN(f.spikeMinPct) ? "" : f.spikeMinPct} onChange={set("spikeMinPct")} required />
              </Field>
            </div>
          </div>
        )}
        {!(activeCards.includes("colpo") || activeCards.includes("robinhood")) && (
          <>
            <input type="hidden" name="spikeSigma" value={f.spikeSigma} />
            <input type="hidden" name="spikeMinPct" value={f.spikeMinPct} />
          </>
        )}

        {enabled.includes("airbag") || enabled.includes("autostop") ? (
          <div className="rounded-xl border border-gold/30 bg-gold/5 p-4">
            <p className="mb-3 text-sm text-muted">
              {t.rich("optionsIntro", { hi, b })}
            </p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label={t("markup")} hint={t("markupHint")}>
                <input name="optionMarkupPct" type="number" min={0} max={200} step="any" className="input" value={Number.isNaN(f.optionMarkupPct) ? "" : f.optionMarkupPct} onChange={set("optionMarkupPct")} required />
              </Field>
              <Field label={t("volFloor")} hint={t("volFloorHint")}>
                <input name="optionVolFloorPct" type="number" min={0} max={200} step="any" className="input" value={Number.isNaN(f.optionVolFloorPct) ? "" : f.optionVolFloorPct} onChange={set("optionVolFloorPct")} required />
              </Field>
              <Field label={t("newVol")} hint={t("newVolHint")}>
                <input name="optionNewStockVolPct" type="number" min={1} max={300} step="any" className="input" value={Number.isNaN(f.optionNewStockVolPct) ? "" : f.optionNewStockVolPct} onChange={set("optionNewStockVolPct")} required />
              </Field>
              <Field label={t("rate")} hint={t("rateHint")}>
                <input name="optionRatePct" type="number" min={0} max={10} step="any" className="input" value={Number.isNaN(f.optionRatePct) ? "" : f.optionRatePct} onChange={set("optionRatePct")} required />
              </Field>
            </div>
          </div>
        ) : (
          <>
            <input type="hidden" name="optionMarkupPct" value={f.optionMarkupPct} />
            <input type="hidden" name="optionVolFloorPct" value={f.optionVolFloorPct} />
            <input type="hidden" name="optionNewStockVolPct" value={f.optionNewStockVolPct} />
            <input type="hidden" name="optionRatePct" value={f.optionRatePct} />
          </>
        )}

        <div className="rounded-xl border border-line bg-bg/50 p-4">
          <label className="flex items-start gap-3">
            <input type="checkbox" name="fxEnabled" checked={f.fxEnabled} onChange={set("fxEnabled")} className="mt-1 h-5 w-5 accent-[var(--color-gold)]" />
            <span>
              <b className="text-ivory">{t("fx")}</b>
              <span className="block text-sm text-muted">{t("fxText")}</span>
            </span>
          </label>
          {f.fxEnabled && (
            <div className="mt-4 flex flex-wrap gap-3" role="radiogroup" aria-label={t("baseAria")}>
              {(["EUR", "USD"] as const).map((c) => (
                <label key={c} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 ${f.baseCurrency === c ? "border-gold bg-gold/10" : "border-line"}`}>
                  <input type="radio" name="baseCurrency" value={c} checked={f.baseCurrency === c} onChange={() => setF((prev) => ({ ...prev, baseCurrency: c }))} className="accent-[var(--color-gold)]" />
                  <b className="text-ivory">{c === "EUR" ? t("euro") : t("dollar")}</b>
                  <span className="text-xs text-muted">{c === "EUR" ? t("proposed") : ""}</span>
                </label>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-line bg-bg/50 p-4">
          <label className="flex items-start gap-3">
            <input type="checkbox" name="cashOn" checked={f.cashOn} onChange={set("cashOn")} className="mt-1 h-5 w-5 accent-[var(--color-gold)]" />
            <span>
              <b className="text-ivory">{t("cash")}</b>
              <span className="block text-sm text-muted">
                {t("cashText", { n: Number.isNaN(f.numStocks) ? "N" : f.numStocks, min: Number.isNaN(f.cashMaxPct) ? "…" : fmt.fmtNumber(100 - f.cashMaxPct) })}
              </span>
            </span>
          </label>
          {f.cashOn && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label={t("cashMax")} hint={t("cashMaxHint")}>
                <input name="cashMaxPct" type="number" min={0.01} max={50} step="any" className="input" value={Number.isNaN(f.cashMaxPct) ? "" : f.cashMaxPct} onChange={set("cashMaxPct")} required />
              </Field>
              <Field
                label={t("cashRate")}
                hint={
                  Number.isNaN(f.cashRatePct) || Number.isNaN(f.sessionDays) || Number.isNaN(f.initialCapital)
                    ? t("cashRateHint")
                    : t("cashRateExample", {
                        capital: fmtMoney(f.initialCapital),
                        days: f.sessionDays,
                        gain: fmtMoney((f.initialCapital * 0.1 * f.cashRatePct * f.sessionDays) / 100 / 252),
                      })
                }
              >
                <input name="cashRatePct" type="number" min={0} max={20} step="any" className="input" value={Number.isNaN(f.cashRatePct) ? "" : f.cashRatePct} onChange={set("cashRatePct")} required />
              </Field>
            </div>
          )}
        </div>

        <Field
          label={t("minCap")}
          hint={t("minCapHint", {
            now: Number.isNaN(f.minMarketCapM) || f.minMarketCapM <= 0 ? t("minCapNone") : t("minCapNow", { cap: fmtUsdCap(f.minMarketCapM * 1e6, locale) }),
          })}
        >
          <input
            name="minMarketCapM"
            type="number"
            min={0}
            step="any"
            className="input max-w-xs"
            value={Number.isNaN(f.minMarketCapM) ? "" : f.minMarketCapM}
            onChange={set("minMarketCapM")}
            required
          />
        </Field>

        <div>
          <span className="label">{t("benchmarks")}</span>
          <p className="mb-3 text-sm text-muted">{t("benchmarksText", { n: Number.isNaN(f.numStocks) ? "N" : f.numStocks })}</p>
          {benchmarks.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line p-3 text-sm text-muted">{t("benchmarksNone")}</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {benchmarks.map((bm) => {
                const on = benchIds.includes(bm.id);
                return (
                  <label key={bm.id} className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition ${on ? "border-ivory/60 bg-ivory/5" : "border-line bg-bg/40 opacity-70"}`}>
                    <input
                      type="checkbox"
                      name="benchmarks"
                      value={bm.id}
                      checked={on}
                      onChange={(e) => setBenchIds((ids) => (e.target.checked ? [...ids, bm.id] : ids.filter((x) => x !== bm.id)))}
                      className="h-4 w-4 accent-[var(--color-gold)]"
                    />
                    <BenchmarkBadge value={bm.avatar} size={32} />
                    <span className="min-w-0">
                      <b className="text-ivory">{bm.name}</b>
                      <span className="block text-xs text-muted">{t("benchSize", { kind: tk(bm.kind), count: bm.size })}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {!arena && (
          <div role="radiogroup" aria-label="Factor Team">
            <span className="label">Factor Team</span>
            <p className="mb-3 text-sm text-muted">{t("factorsText")}</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {FACTOR_MODES.map((m) => (
                <label key={m} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${factorTeam === m ? "border-ivory/60 bg-ivory/5" : "border-line bg-bg/40 opacity-70"}`}>
                  <input type="radio" name="factorTeam" value={m} checked={factorTeam === m} onChange={() => setFactorTeam(m)} className="mt-1 h-4 w-4 accent-[var(--color-gold)]" />
                  <span className="min-w-0">
                    <b className="text-ivory">{t(`factorMode.${m}`)}</b>
                    <span className="block text-xs text-muted">{t(`factorModeText.${m}`)}</span>
                  </span>
                </label>
              ))}
            </div>
            {factorList && (
              <details className="mt-3 border border-line p-3">
                <summary className="cursor-pointer text-sm text-gold">{t("factorsWho")}</summary>
                <div className="mt-3">{factorList}</div>
              </details>
            )}
          </div>
        )}

        <label className="flex items-start gap-3 rounded-lg border border-line bg-bg/50 p-3">
          <input type="checkbox" name="fairTiming" checked={f.fairTiming} onChange={set("fairTiming")} className="mt-1 h-5 w-5 accent-[var(--color-gold)]" />
          <span>
            <b className="text-ivory">{t("fair")}</b>
            <span className="block text-sm text-muted">{t("fairText")}</span>
          </span>
        </label>

        <label className="flex items-center gap-3 rounded-lg border border-line bg-bg/50 p-3">
          <input type="checkbox" name="isTest" checked={f.isTest} onChange={set("isTest")} className="h-5 w-5 accent-[var(--color-gold)]" />
          <span>
            <b className="text-ivory">{t("test")}</b>
            <span className="block text-sm text-muted">{t("testText")}</span>
          </span>
        </label>

        {s && draftCount > 0 && (
          <label className="flex items-start gap-3 rounded-lg border border-loss/40 bg-loss/5 p-3">
            <input type="checkbox" name="dropDrafts" checked={dropDrafts} onChange={(e) => setDropDrafts(e.target.checked)} className="mt-1 h-5 w-5 accent-[var(--color-gold)]" />
            <span>
              <b className="text-ivory">{t("dropDrafts")}</b>
              <span className="block text-sm text-muted">{t("dropDraftsText", { count: draftCount })}</span>
            </span>
          </label>
        )}
        {state?.error && <p className="rounded-md border border-loss/40 bg-loss/10 px-3 py-2 text-loss">{state.error}</p>}
        <button className="btn-primary w-full" disabled={pending || errors.length > 0}>
          {s ? (pending ? t("saving") : t("save")) : pending ? t("opening") : t("open")}
        </button>
      </div>

      <div className="space-y-4">
        <div className="panel p-6">
          <h2 className="headline text-2xl">{t("preview")}</h2>
          {errors.length > 0 ? (
            <ul className="mt-3 space-y-1.5 text-loss">
              {errors.map((e) => (
                <li key={e}>• {e}</li>
              ))}
            </ul>
          ) : (
            plan && (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    [t("statSessions"), String(plan.numSessions)],
                    [t("statStart"), fmtDate(plan.startDate, true)],
                    [t("statEnd"), fmtDate(plan.endDate, true)],
                    [t("statRewards"), t("perSession", { amount: fmtMoney(rewards.reduce((x, y) => x + (y || 0), 0)) })],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-lg border border-line bg-bg/50 p-3">
                      <div className="font-mono font-semibold text-[10px] uppercase tracking-[0.1em] text-muted">{k}</div>
                      <div className="mt-1 font-display text-lg font-semibold text-ivory">{v}</div>
                    </div>
                  ))}
                </div>
                {plan.unusedDays > 0 && (
                  <p className="rounded-md border border-gold/40 bg-gold/10 px-3 py-2 text-sm text-gold-bright">
                    {t("unused", { n: plan.unusedDays, a: plan.numSessions * f.sessionDays, b: (plan.numSessions + 1) * f.sessionDays })}
                  </p>
                )}
                <p className="text-sm text-muted">
                  {t("firstPortfolio", { date: fmtDate(plan.sessions[0].entryDate), time: closeTimeRome(plan.sessions[0].entryDate) })}
                </p>
                {f.fairTiming && plan.sessions.length > 1 && (
                  <p className="rounded-md border border-amber/40 bg-amber/10 px-3 py-2 text-sm text-ink/90">
                    {t("fairNote", { time: closeTimeRome(plan.sessions[0].entryDate), oneDay: f.rebalanceDays === 1 ? t("fairOneDay") : "" })}
                  </p>
                )}
                <SessionsTable sessions={plan.sessions} fairTiming={f.fairTiming} />
              </div>
            )
          )}
        </div>
      </div>
    </form>
  );
}
