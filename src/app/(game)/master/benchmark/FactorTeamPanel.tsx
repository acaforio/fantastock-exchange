"use client";

import { useActionState, useState } from "react";
import Link from "@/components/Link";
import { BenchmarkBadge } from "@/components/BenchmarkBadge";
import { FACTORS, factorGuideHref } from "@/lib/factor-catalog";
import { useFormat, useTranslations } from "@/i18n/client";
import { refreshFactorTeam, type FactorRefresh } from "./factor-actions";

/** «Factor Team» nella pagina Benchmark del Master: aggiorna i dati e mostra le 10 composizioni */
export function FactorTeamPanel({ seasons }: { seasons: { id: number; name: string }[] }) {
  const t = useTranslations("masterFactors");
  const f = useFormat();
  const [state, action, pending] = useActionState<FactorRefresh, FormData>(refreshFactorTeam, {});
  // campi controllati: React svuota quelli liberi dopo l'invio
  const [target, setTarget] = useState(seasons.length ? `s:${seasons[0].id}` : "n");
  const [n, setN] = useState("8");
  return (
    <section className="panel" aria-label="Factor Team">
      <div className="band">
        <h2>Factor Team</h2>
      </div>
      <div className="space-y-4 p-4 sm:p-5">
        <p className="max-w-3xl text-muted">{t("intro")}</p>
        <form action={action} className="flex flex-wrap items-end gap-3">
          <label className="block w-full sm:w-72">
            <span className="label">{t("target")}</span>
            <select name="target" className="input" value={target} onChange={(e) => setTarget(e.target.value)}>
              {seasons.map((s) => (
                <option key={s.id} value={`s:${s.id}`}>
                  {s.name}
                </option>
              ))}
              <option value="n">{t("tryOut")}</option>
            </select>
          </label>
          {target === "n" && (
            <label className="block w-32">
              <span className="label">{t("numStocks")}</span>
              <input name="numStocks" type="number" min={1} max={30} step="any" className="input" value={n} onChange={(e) => setN(e.target.value)} />
            </label>
          )}
          <button className="btn-primary" disabled={pending}>
            {pending ? t("working") : t("refresh")}
          </button>
        </form>
        {pending && <p className="text-sm text-muted">{t("wait")}</p>}
        {state.error && (
          <p role="alert" className="text-loss">
            {state.error}
          </p>
        )}
        {state.rows && (
          <>
            <p role="status" className={state.saved ? "text-gain" : "text-ivory"}>
              {state.note} {t("coverage", { pct: Math.round((state.coverage ?? 0) * 100) })}
            </p>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {state.rows.map((r) => (
                <article key={r.key} className="border border-line p-4" data-factor={r.key}>
                  <h3 className="flex items-center gap-3 font-display text-ivory">
                    <BenchmarkBadge value={FACTORS[r.key].avatar} size={36} />
                    <Link href={factorGuideHref(r.key)} target="_blank" className="text-cyan hover:underline">
                      {FACTORS[r.key].name}
                    </Link>
                  </h3>
                  <ul className="mt-3 space-y-2 text-sm">
                    {r.items.map((i) => {
                      const why = r.buys.find((b) => b.symbol === i.symbol)?.reason;
                      return (
                        <li key={i.symbol} data-factor-stock={i.symbol}>
                          <span className="flex justify-between gap-3">
                            <span className="min-w-0 truncate text-ivory">
                              {i.name} <span className="text-muted">{i.symbol}</span>
                            </span>
                            <span className="num whitespace-nowrap">{f.fmtPrice(i.weight)}%</span>
                          </span>
                          {why && <span className="block text-muted">{why}</span>}
                        </li>
                      );
                    })}
                  </ul>
                  {r.sells.length > 0 && (
                    <ul className="mt-3 space-y-1 border-t border-line pt-3 text-sm text-muted">
                      {r.sells.map((s) => (
                        <li key={s.symbol}>{t("exits", { symbol: s.symbol, reason: s.reason })}</li>
                      ))}
                    </ul>
                  )}
                </article>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
