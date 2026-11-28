import type { SpikeView } from "@/lib/cards";
import { getFormat, getTranslations } from "@/i18n/server";

/** Scatti di una sessione: rialzo, soglia, extra, chi ha il Colpo di K. e la quota Robin Hood a testa */
export async function SpikesTable({ spikes, sessionEnd, me }: { spikes: SpikeView[]; sessionEnd?: string; me?: number }) {
  const [t, f] = await Promise.all([getTranslations("spikes"), getFormat()]);
  const { fmtDate, fmtPct } = f;
  if (!spikes.length) return <p className="text-sm text-muted">{t("none")}</p>;
  return (
    <div className="border border-line md:overflow-x-auto">
      <table className="data-table table-cards cards-3 md:min-w-[640px]">
        <thead>
          <tr className="text-left text-[10px] uppercase tracking-widest text-muted">
            <th className="pr-3">{t("colDay")}</th>
            <th className="pr-3">{t("colStock")}</th>
            <th className="pr-3 text-right">{t("colRise")}</th>
            <th className="pr-3 text-right">{t("colThreshold")}</th>
            <th className="pr-3 text-right">{t("colExtra")}</th>
            <th className="pr-3">{t("colColpo")}</th>
            <th className="text-right">{t("colRobin")}</th>
          </tr>
        </thead>
        <tbody>
          {spikes.map((s) => {
            const last = !!sessionEnd && s.date >= sessionEnd;
            const mine = me != null && s.recipients.includes(me);
            return (
              <tr key={`${s.sessionId}-${s.date}-${s.symbol}`}>
                <td data-wide className="pr-3 text-muted">{fmtDate(s.date, true)}</td>
                <td data-label={t("colStock")} className="pr-3 font-display font-semibold text-ivory">{s.symbol}</td>
                <td data-label={t("colRise")} className="num pr-3 text-right text-gain">{fmtPct(s.dailyReturn)}</td>
                <td data-label={t("colThreshold")} className="num pr-3 text-right text-muted" title={s.sigma != null ? t("sigma", { pct: fmtPct(s.sigma) }) : t("shortHistory")}>
                  {fmtPct(s.threshold)}
                </td>
                <td data-label={t("colExtra")} className="num pr-3 text-right text-gold-bright">{fmtPct(s.extra)}</td>
                <td data-label={t("colColpo")} className="pr-3 text-ink/90">{last ? <span className="text-muted">{t("lastDay")}</span> : s.holderNames.join(", ")}</td>
                <td data-label={t("colRobin")} className={`num text-right ${mine ? "font-semibold text-[#e0a458]" : "text-ink/90"}`}>
                  {s.recipients.length ? `${fmtPct(s.extra / s.recipients.length)} × ${s.recipients.length}` : "—"}
                  {mine && t("alsoYou")}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
