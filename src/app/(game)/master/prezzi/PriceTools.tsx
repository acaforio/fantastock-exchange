"use client";

import { useActionState, useState, useTransition } from "react";
import { checkYahoo, livePhotoAction, refreshPricesAction, saveSchedule, setManualPrice } from "./actions";
import type { MarketSchedule } from "@/lib/schedule";
import { useLocale, useTranslations } from "@/i18n/client";
import { LOCALE_INFO } from "@/i18n/locales";

/** Prezzi (fino a 4 decimali) e giorni nella lingua della pagina */
function useFormats() {
  const intl = LOCALE_INFO[useLocale()].intl;
  const dayFmt = new Intl.DateTimeFormat(intl, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  return {
    fmtPrice: (v: number | null) => (v == null ? "—" : v.toLocaleString(intl, { maximumFractionDigits: 4, useGrouping: "always" })),
    fmtDay: (d: string) => dayFmt.format(new Date(`${d}T00:00:00Z`)),
  };
}

function Feedback({ state }: { state?: { ok?: string; error?: string } }) {
  if (!state) return null;
  return state.error ? <p className="text-loss">{state.error}</p> : state.ok ? <p className="text-gain">✓ {state.ok}</p> : null;
}

/** Orari scelti dal Master (ora italiana). Campi controllati: dopo un errore restano come li hai scritti */
export function ScheduleForm({ schedule }: { schedule: MarketSchedule }) {
  const t = useTranslations("masterPrices");
  const [state, action, pending] = useActionState(saveSchedule, undefined);
  const slots = (list: string[]) => [0, 1, 2].map((i) => list[i] ?? "");
  const [checks, setChecks] = useState(slots(schedule.checkTimes));
  const [official, setOfficial] = useState(schedule.officialTime);
  const [wait, setWait] = useState(String(schedule.closeWaitHours));
  const edit = (list: string[], set: (v: string[]) => void, i: number) => (e: React.ChangeEvent<HTMLInputElement>) => set(list.map((x, j) => (j === i ? e.target.value : x)));
  return (
    <form action={action} className="mt-4 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="officialTime">
            {t("official")}
          </label>
          <input id="officialTime" name="officialTime" type="time" value={official} onChange={(e) => setOfficial(e.target.value)} className="input w-32" required />
          <p className="mt-1 text-xs text-muted">{t("officialHint")}</p>
        </div>
        <div>
          <label className="label" htmlFor="closeWaitHours">
            {t("wait")}
          </label>
          <input
            id="closeWaitHours"
            name="closeWaitHours"
            type="number"
            min={0}
            max={48}
            step="any"
            value={wait}
            onChange={(e) => setWait(e.target.value)}
            className="input w-32"
            required
          />
          <p className="mt-1 text-xs text-muted">{t("waitHint")}</p>
        </div>
      </div>
      <div>
        <span className="label">{t("checks")}</span>
        <div className="flex flex-wrap gap-2">
          {checks.map((c, i) => (
            <input key={`check-${i}`} name="checkTimes" type="time" value={c} onChange={edit(checks, setChecks, i)} className="input w-32" aria-label={t("checkAria", { n: i + 1 })} />
          ))}
        </div>
        <p className="mt-1 text-xs text-muted">{t("checksHint")}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-primary" disabled={pending}>
          {pending ? t("saving") : t("save")}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

/** Foto adesso e ricalcolo con i prezzi di Yahoo */
export function PriceButtons() {
  const t = useTranslations("masterPrices");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const run = (fn: () => Promise<{ ok?: string; error?: string }>) => start(async () => setMsg(await fn()));
  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-wrap gap-2">
        <button className="btn-ghost" disabled={pending} onClick={() => run(livePhotoAction)}>
          {t("takePhoto")}
        </button>
        <button className="btn-ghost" disabled={pending} onClick={() => run(refreshPricesAction)}>
          {pending ? t("inProgress") : t("reload")}
        </button>
      </div>
      {msg && <Feedback state={msg} />}
    </div>
  );
}

/** Confronto tra prezzi salvati e Yahoo per un giorno */
export function YahooCheck({ days }: { days: string[] }) {
  const t = useTranslations("masterPrices");
  const { fmtPrice, fmtDay } = useFormats();
  const [state, action, pending] = useActionState(checkYahoo, undefined);
  const [pendingRefresh, start] = useTransition();
  const [refreshMsg, setRefreshMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const diffs = state?.rows?.filter((r) => r.yahoo != null && (r.stored == null || Math.abs(r.yahoo / r.stored - 1) > 0.0005)).length ?? 0;
  return (
    <div className="mt-4 space-y-4">
      <form action={action} className="flex flex-wrap items-end gap-3">
        <div>
          <label className="label" htmlFor="check-date">
            {t("day")}
          </label>
          <select id="check-date" name="date" className="input" defaultValue={days.at(-1)}>
            {[...days].reverse().map((d) => (
              <option key={d} value={d}>
                {fmtDay(d)}
              </option>
            ))}
          </select>
        </div>
        <button className="btn-ghost" disabled={pending || !days.length}>
          {pending ? t("asking") : t("compare")}
        </button>
      </form>
      {state?.error && <p className="text-loss">{state.error}</p>}
      {state?.rows && (
        <>
          <div className="border border-line md:overflow-x-auto">
            <table className="data-table table-cards cards-3 md:min-w-[460px]">
              <thead>
                <tr>
                  <th>{t("stock")}</th>
                  <th className="text-right">{t("colSaved")}</th>
                  <th className="text-right">{t("colYahoo")}</th>
                  <th className="text-right">{t("colResult")}</th>
                </tr>
              </thead>
              <tbody>
                {state.rows.map((r) => {
                  const same = r.yahoo != null && r.stored != null && Math.abs(r.yahoo / r.stored - 1) <= 0.0005;
                  return (
                    <tr key={r.symbol}>
                      <td data-wide className="font-display text-ivory">{r.symbol}</td>
                      <td data-label={t("colSaved")} className="num text-right">
                        {fmtPrice(r.stored)}
                        {r.source === "manual" && <span className="ml-1 text-gold">✎</span>}
                        {r.source === "last" && <span className="ml-1 text-amber">~</span>}
                      </td>
                      <td data-label={t("colYahoo")} className="num text-right">{fmtPrice(r.yahoo)}</td>
                      <td data-label={t("colResult")} className={`text-right ${same ? "text-gain" : r.yahoo == null ? "text-muted" : "text-amber"}`}>
                        {same ? t("same") : r.yahoo == null ? t("yahooMissing") : r.stored == null ? t("wasMissing") : t("different")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-muted">{diffs ? t("diffs", { n: diffs }) : t("aligned")}</span>
            {diffs > 0 && (
              <button className="btn-primary" disabled={pendingRefresh} onClick={() => start(async () => setRefreshMsg(await refreshPricesAction()))}>
                {pendingRefresh ? t("updating") : t("update")}
              </button>
            )}
            {refreshMsg && <Feedback state={refreshMsg} />}
          </div>
          <p className="text-xs text-muted">{t("manualNote")}</p>
        </>
      )}
    </div>
  );
}

/** Prezzo inserito a mano dal Master (oppure variazione % rispetto al giorno prima) */
export function CorrectionForm({ symbols, days }: { symbols: { symbol: string; name: string }[]; days: string[] }) {
  const t = useTranslations("masterPrices");
  const { fmtDay } = useFormats();
  const [state, action, pending] = useActionState(setManualPrice, undefined);
  const [mode, setMode] = useState<"price" | "pct">("price");
  // campi controllati: dopo un errore restano come li hai scritti
  const [symbol, setSymbol] = useState(symbols[0]?.symbol ?? "");
  const [date, setDate] = useState(days.at(-1) ?? "");
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  return (
    <form action={action} className="mt-4 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="corr-symbol">
            {t("stock")}
          </label>
          <select id="corr-symbol" name="symbol" className="input" value={symbol} onChange={(e) => setSymbol(e.target.value)} required>
            {symbols.map((s) => (
              <option key={s.symbol} value={s.symbol}>
                {s.symbol} · {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="corr-date">
            {t("day")}
          </label>
          <select id="corr-date" name="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} required>
            {[...days].reverse().map((d, i) => (
              <option key={d} value={d}>
                {fmtDay(d)}
                {i === days.length - 1 ? t("purchaseDay") : ""}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <span className="label">{t("what")}</span>
          <div className="flex gap-1">
            {(["price", "pct"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-md border px-3 py-2 font-display text-xs uppercase tracking-wider ${mode === m ? "border-gold bg-gold/15 text-gold-bright" : "border-line text-muted"}`}
              >
                {m === "price" ? t("modePrice") : t("modePct")}
              </button>
            ))}
          </div>
          <input type="hidden" name="mode" value={mode} />
        </div>
        <div>
          <label className="label" htmlFor="corr-value">
            {mode === "price" ? t("valuePrice") : t("valuePct")}
          </label>
          <input
            id="corr-value"
            name="value"
            type="number"
            step="any"
            className="input w-40"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            required
            placeholder={mode === "price" ? t("placeholderPrice") : t("placeholderPct")}
          />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="corr-note">
          {t("reason")}
        </label>
        <input
          id="corr-note"
          name="note"
          className="input"
          maxLength={200}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t("reasonPlaceholder")}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-primary" disabled={pending || !symbols.length || !days.length}>
          {pending ? t("recalc") : t("saveFix")}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}
