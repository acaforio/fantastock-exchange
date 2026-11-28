"use client";

import { fairRebalanceOpenDay, type PlannedSession } from "@/lib/season-plan";
import { useFormat, useTranslations } from "@/i18n/client";

type Props = {
  sessions: PlannedSession[];
  highlight?: number | null; // sessione in corso
  rebalancing?: number | null; // sessione con ribilanciamento aperto
  fairTiming?: boolean; // «Prezzi senza vantaggio»: il ribilanciamento si apre la sera prima
};

export function SessionsTable({ sessions, highlight, rebalancing, fairTiming }: Props) {
  const t = useTranslations("sessionsTable");
  const { closeTimeRome, fmtDate } = useFormat();
  return (
    <div className="border border-line md:overflow-x-auto">
      <table className="data-table table-cards md:min-w-[640px]">
        <thead>
          <tr>
            <th>{t("colSession")}</th>
            <th>{t("colRebalance")}</th>
            <th>{t("colDeadline")}</th>
            <th>{t("colRace")}</th>
          </tr>
        </thead>
        <tbody>
          {sessions.map((s) => {
            const live = s.number === highlight;
            const reb = s.number === rebalancing;
            return (
              <tr key={s.number} className={`${live ? "bg-gain/10" : reb ? "bg-gold/10" : ""}`}>
                <td data-wide className="font-display font-semibold text-ivory">
                  #{s.number}
                  {live && <span className="ml-2 rounded bg-gain/20 px-1.5 py-0.5 text-[10px] uppercase text-gain">{t("live")}</span>}
                  {reb && <span className="ml-2 rounded bg-gold/20 px-1.5 py-0.5 text-[10px] uppercase text-gold-bright">{t("choosing")}</span>}
                </td>
                <td data-label={t("colRebalance")} className="text-ink/85">
                  {(() => {
                    if (s.number === 1) return t("fromStart");
                    const day = fairTiming ? fairRebalanceOpenDay(s, sessions) : null;
                    return day ? t("fromEvening", { time: closeTimeRome(day), date: fmtDate(day, true) }) : t("fromDay", { date: fmtDate(s.rebalanceStartDate, true) });
                  })()}
                </td>
                <td data-label={t("colDeadline")} className="text-ink/85">
                  {fmtDate(s.entryDate, true)} <span className="text-muted">{t("at", { time: closeTimeRome(s.entryDate) })}</span>
                </td>
                <td data-label={t("colRace")} className="text-ink/85">
                  {fmtDate(s.startDate, true)} → {fmtDate(s.endDate)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
