"use client";

import { useState, useTransition } from "react";
import { BENCHMARK_MAX_STOCKS, PRESET_13F, normalizeWeights } from "@/lib/benchmarks";
import type { Candidate, Preview13F } from "@/lib/benchmark-import";
import { apply13F, preview13FAction } from "./actions";
import { IconPicker } from "./BenchmarkEditors";
import { StockPicker } from "./StockPicker";
import { useLocale, useTranslations } from "@/i18n/client";
import { LOCALE_INFO } from "@/i18n/locales";

type Row = Candidate & { excluded: boolean; byMaster: boolean };

export type Existing13F = { id: number; name: string; avatar: string; description: string; cik: string; symbols: string[] };

const fmtDay = (d: string) => d.split("-").reverse().join("/");

/**
 * Investitore 13F: "Scarica l'ultimo 13F" (nuovo) o "Verifica e aggiorna" (esistente). Unico punto in cui il sito contatta la SEC.
 * Anteprima con le prime azioni; i titoli non riconosciuti si associano a mano (il sito se lo ricorda) o si escludono.
 */
export function Import13F({ existing, emailReady, onDone }: { existing?: Existing13F; emailReady: boolean; onDone: () => void }) {
  const t = useTranslations("masterBench");
  const intl = LOCALE_INFO[useLocale()].intl;
  const fmtPct = (v: number) => `${v.toLocaleString(intl, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
  const b = (c: React.ReactNode) => <b>{c}</b>;
  const preset = PRESET_13F.find((p) => p.cik === existing?.cik);
  const [cik, setCik] = useState(existing?.cik ?? PRESET_13F[0].cik);
  const [name, setName] = useState(existing?.name ?? PRESET_13F[0].label);
  const [avatar, setAvatar] = useState(existing?.avatar ?? PRESET_13F[0].avatar);
  const [preview, setPreview] = useState<Preview13F | null>(null);
  const [unchanged, setUnchanged] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [loading, startLoad] = useTransition();
  const [saving, startSave] = useTransition();

  const choosePreset = (value: string) => {
    const p = PRESET_13F.find((x) => x.cik === value);
    setCik(value);
    if (p && !existing) {
      setName(p.label);
      setAvatar(p.avatar);
    }
  };

  function load() {
    setMsg(null);
    startLoad(async () => {
      const res = await preview13FAction(cik, existing?.id);
      if (res.error || !res.preview) {
        setPreview(null);
        return setMsg({ error: res.error ?? t("emptyReply") });
      }
      setPreview(res.preview);
      setUnchanged(!!res.unchanged);
      setRows(res.preview.candidates.map((c) => ({ ...c, excluded: false, byMaster: c.fromMaster })));
    });
  }

  const usable = rows.filter((r) => r.status !== "notStock" && !r.excluded);
  const selected = usable.slice(0, BENCHMARK_MAX_STOCKS);
  const pending = selected.filter((r) => !r.symbol);
  const weights = normalizeWeights(selected.map((r) => r.aumPct));
  const symbols = selected.flatMap((r) => (r.symbol ? [r.symbol] : []));
  const before = existing?.symbols ?? [];
  const entered = symbols.filter((s) => !before.includes(s));
  const exited = before.filter((s) => !symbols.includes(s));

  const update = (cusip: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.cusip === cusip ? { ...r, ...patch } : r)));

  function apply() {
    if (!preview) return;
    startSave(async () => {
      const res = await apply13F({
        id: existing?.id,
        name,
        avatar,
        description: preview.filerName,
        cik: preview.cik,
        filerName: preview.filerName,
        reportPeriod: preview.filing.reportDate,
        filedAt: preview.filing.filingDate,
        accession: preview.filing.accession,
        rows: selected.map((r) => ({ cusip: r.cusip, issuer: r.issuer, symbol: r.symbol!, aumPct: r.aumPct, byMaster: r.byMaster })),
      });
      setMsg(res);
      if (res.ok) onDone();
    });
  }

  if (!emailReady) {
    return (
      <div className="rounded-xl border border-amber/50 bg-amber/10 p-4 text-sm">
        {t.rich("noEmail", { amber: (c) => <b className="text-amber">{c}</b>, c: (x) => <code>{x}</code> })}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {!existing && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="f13-preset">
              {t("investor")}
            </label>
            <select id="f13-preset" className="input" value={PRESET_13F.some((p) => p.cik === cik) ? cik : ""} onChange={(e) => choosePreset(e.target.value)}>
              {PRESET_13F.map((p) => (
                <option key={p.cik} value={p.cik}>
                  {p.label} · {p.filer}
                </option>
              ))}
              <option value="">{t("other")}</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="f13-cik">
              {t("cik")}
            </label>
            <input id="f13-cik" className="input font-mono" inputMode="numeric" value={cik} onChange={(e) => setCik(e.target.value.replace(/\D/g, "").slice(0, 10))} />
            <p className="mt-1 text-xs text-muted">
              {t.rich("cikHelp", {
                link: (c) => (
                  <a className="text-cyan hover:underline" href="https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&type=13F-HR" target="_blank" rel="noreferrer">
                    {c}
                  </a>
                ),
              })}
            </p>
          </div>
        </div>
      )}
      {existing && (
        <p className="text-sm text-muted">
          {existing.name} · CIK <span className="font-mono">{existing.cik}</span>
          {preset ? ` · ${preset.filer}` : ""}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-primary" disabled={loading || !cik} onClick={load}>
          {loading ? t("reading") : existing ? t("checkSec") : t("download")}
        </button>
        <button type="button" className="btn-ghost" onClick={onDone}>
          {t("close")}
        </button>
        {msg?.error && <span className="text-loss">{msg.error}</span>}
        {msg?.ok && <span className="text-gain">✓ {msg.ok}</span>}
      </div>

      {preview && (
        <div className="space-y-4">
          <div className="rounded-xl border border-line bg-bg/50 p-4 text-sm">
            <div className="font-display text-ivory">
              {t.rich("filed", { filer: preview.filerName, period: fmtDay(preview.filing.reportDate), date: fmtDay(preview.filing.filingDate), b })}
            </div>
            <div className="mt-1 text-muted">
              {t("holdings", { n: preview.holdingsCount, moved: preview.movedFrom ? t("moved", { name: preview.movedFrom.name, cik: preview.cik }) : "" })}
            </div>
            {unchanged && <div className="mt-2 font-semibold text-gain">{t("unchanged")}</div>}
          </div>

          {!existing && (
            <div className="space-y-4">
              <div className="max-w-md">
                <label className="label" htmlFor="f13-name">
                  {t("benchName")}
                </label>
                <input id="f13-name" className="input" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <IconPicker value={avatar} onChange={setAvatar} />
            </div>
          )}

          <div className="border border-line md:overflow-x-auto">
            <table className="data-table table-cards cards-3 md:min-w-[640px]">
              <thead>
                <tr>
                  <th className="pr-2">#</th>
                  <th className="pr-2">{t("colCompany")}</th>
                  <th className="pr-2 text-right">{t("colAum")}</th>
                  <th className="pr-2">{t("colSymbol")}</th>
                  <th className="pr-2 text-right">{t("colWeight")}</th>
                  <th  />
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const k = selected.indexOf(r);
                  const inside = k >= 0;
                  return (
                    <tr key={r.cusip} className={`border-t border-line/60 align-top ${inside ? "" : "opacity-55"}`}>
                      <td data-wide className="pr-2 text-muted">{i + 1}</td>
                      <td data-label={t("colCompany")} className="pr-2">
                        <div className="text-ivory">{r.issuer}</div>
                        <div className="font-mono text-[11px] text-muted">
                          {r.cusip} · {r.titleOfClass}
                        </div>
                      </td>
                      <td data-label={t("colAum")} className="pr-2 text-right font-display">{fmtPct(r.aumPct)}</td>
                      <td data-label={t("colSymbol")} className="pr-2">
                        {r.status === "notStock" ? (
                          <span className="text-muted">
                            {t("discarded", { symbol: r.symbol ?? "", type: r.quoteType === "ETF" ? "ETF" : (r.quoteType ?? t("notStock")) })}
                          </span>
                        ) : r.symbol ? (
                          <span className="font-display font-semibold text-gold-bright">
                            {r.symbol}
                            {r.byMaster && <span className="ml-1 text-[11px] font-normal text-cyan">{t("byMaster")}</span>}
                            {r.name && <span className="block text-[11px] font-normal text-muted">{r.name}</span>}
                          </span>
                        ) : r.excluded ? (
                          <span className="text-muted">{t("excluded")}</span>
                        ) : (
                          <div className="w-64 space-y-2">
                            <span className="font-semibold text-amber">{t("toMatch")}</span>
                            {r.suggestion && (
                              <span className="block text-xs text-muted">
                                {t.rich("suggestion", { symbol: r.suggestion.symbol, name: r.suggestion.name, b: (c) => <b className="text-ivory">{c}</b> })}
                              </span>
                            )}
                            <StockPicker
                              id={`f13-pick-${r.cusip}`}
                              label={t("searchStock")}
                              initialQuery={r.suggestion?.symbol ?? r.issuer}
                              exclude={symbols}
                              onPick={(p) => update(r.cusip, { symbol: p.symbol, name: p.name, status: "ok", byMaster: true })}
                            />
                          </div>
                        )}
                      </td>
                      <td data-label={t("colWeight")} className="pr-2 text-right font-display text-ivory">{inside && r.symbol ? `${weights[k].toLocaleString(intl)}%` : inside ? "—" : ""}</td>
                      <td className="text-right">
                        {r.status !== "notStock" &&
                          (r.excluded ? (
                            <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => update(r.cusip, { excluded: false })}>
                              {t("putBack")}
                            </button>
                          ) : (
                            <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => update(r.cusip, { excluded: true })}>
                              {t("exclude")}
                            </button>
                          ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {existing && (entered.length > 0 || exited.length > 0) && (
            <p className="text-sm text-muted">
              {t("changes")} {entered.length ? <span className="text-gain">{t("entering", { list: entered.join(", ") })}</span> : t("noNew")}
              {exited.length ? (
                <>
                  {" · "}
                  <span className="text-loss">{t("leaving", { list: exited.join(", ") })}</span>
                </>
              ) : null}
              .
            </p>
          )}
          <p className="text-sm text-muted">{t("selectionNote", { n: BENCHMARK_MAX_STOCKS })}</p>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn-primary" disabled={saving || pending.length > 0 || selected.length === 0} onClick={apply}>
              {saving ? t("saving") : existing ? t("apply") : t("create13f")}
            </button>
            {pending.length > 0 && <span className="text-sm text-amber">{t("pending", { n: pending.length })}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
