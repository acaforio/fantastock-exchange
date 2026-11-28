"use client";

// «Prezzi senza vantaggio»: l'orologio delle Borse in cima all'editor del portafoglio.
// Fino a quando si possono cambiare i titoli di ogni Borsa (ora italiana), con il conto alla rovescia dal vivo.
// Il controllo vero resta sul server (savePortfolio, lookupStock): qui si mostra soltanto.

import { useState } from "react";
import { countdownText, useTicker } from "@/components/MarketClock";
import type { ScheduleGroup } from "@/lib/fair-timing";
import { useTranslations } from "@/i18n/client";

/** Nome principale di un gruppo e le altre Borse che chiudono insieme */
export function groupNames(g: ScheduleGroup, europe: string): { primary: string; others: string[] } {
  if (g.wallStreet || g.europe) {
    const head = g.wallStreet ? g.exchanges[0].label : europe;
    return { primary: head, others: g.exchanges.slice(g.wallStreet ? 1 : 0).map((e) => e.label) };
  }
  return { primary: g.exchanges.map((e) => e.label).join(" · "), others: [] };
}

type Props = {
  schedule: ScheduleGroup[];
  serverNow: string;
  /** Borse dei titoli in portafoglio (bozza nel browser e versione registrata) */
  mine: string[];
  /** Borse con modifiche non ancora registrate */
  dirty: string[];
  opensAt: string | null; // «dom 15/11 alle 22:00»
  deadline: string; // «lun 16/11 alle 22:00»
};

export function ExchangeClock({ schedule, serverNow, mine, dirty, opensAt, deadline }: Props) {
  const now = useTicker(serverNow);
  const [all, setAll] = useState(false);
  const t = useTranslations("exchangeClock");
  const tc = useTranslations("clock");
  const names = (g: ScheduleGroup) => groupNames(g, t("europe"));
  const isMine = (g: ScheduleGroup) => g.exchanges.some((e) => mine.includes(e.mic));
  const shown = all ? schedule : schedule.filter((g) => g.main || isMine(g));
  // la prossima chiusura tra le Borse mostrate (principali e le tue; tutte se l'elenco è aperto)
  const next = shown.find((g) => Date.parse(g.at) > now);
  // modifiche non registrate su una Borsa che chiude entro 15 minuti
  const urgent = schedule.find((g) => {
    const left = Date.parse(g.at) - now;
    return left > 0 && left <= 15 * 60_000 && g.exchanges.some((e) => dirty.includes(e.mic));
  });

  return (
    <div className="mt-4 border border-amber/50 bg-tint-warn p-4" aria-label={t("aria")}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-amber">{t("title")}</h3>
        <span className="font-mono text-[11px] text-muted">
          {opensAt ? t("openSince", { at: opensAt }) : ""}
          {t("wsDeadline", { at: deadline })}
        </span>
      </div>
      <p className="mt-1 text-sm text-ink/85">
        {t.rich("intro", { b: (c) => <b>{c}</b> })}
      </p>

      {next && (
        <p className="mt-3 border border-amber/60 bg-bg px-3 py-2 text-base">
          {t.rich("next", {
            label: next.wallStreet ? t("labelDeadline") : t("labelNext"),
            name: names(next).primary,
            countdown: countdownText(Date.parse(next.at) - now, tc("dayShort")),
            when: next.when,
            b: (c) => <b className="text-ivory">{c}</b>,
            c: (c) => <b className="font-mono tabular-nums text-amber">{c}</b>,
            m: (c) => <span className="text-sm text-muted">{c}</span>,
          })}
        </p>
      )}

      {urgent && (
        <p className="mt-2 border border-loss/50 bg-loss/10 px-3 py-2 text-sm text-ink" role="alert">
          {t.rich("urgent", { when: urgent.when, name: names(urgent).primary, b: (c) => <b>{c}</b> })}
        </p>
      )}

      <ul className="mt-3 divide-y divide-line border border-line bg-bg">
        {shown.map((g) => {
          const left = Date.parse(g.at) - now;
          const closed = left <= 0;
          const { primary, others } = names(g);
          const notes = g.exchanges.filter((e) => e.note);
          return (
            <li key={g.at} className={`flex flex-col gap-x-4 gap-y-1 px-3 py-2 text-sm sm:flex-row sm:items-start sm:justify-between ${closed ? "text-muted" : ""} ${g === next ? "bg-amber/10" : ""}`}>
              <div className="min-w-0 flex-1">
                <span className={closed ? "" : "font-semibold text-ivory"}>
                  {closed ? "🔒" : "🕒"} {primary}
                </span>
                {isMine(g) && <span className="ml-2 whitespace-nowrap bg-gold/15 px-1.5 font-mono text-[10px] font-semibold uppercase text-gold-bright">{t("mine")}</span>}
                {others.length > 0 && <div className="text-xs text-muted">{t("together", { list: others.join(" · ") })}</div>}
                {notes.map((e) => (
                  <div key={e.mic} className="text-xs text-muted">
                    {e.label}: {e.note}
                  </div>
                ))}
              </div>
              {/* telefono: orario e conto alla rovescia sotto il nome, su una riga */}
              <div className="shrink-0 sm:text-right">
                {closed ? (
                  <span className="text-xs">{tc("subClosed", { when: g.when })}</span>
                ) : (
                  <div className="flex items-baseline justify-between gap-3 sm:block">
                    <div className="text-xs text-ink/85">
                      {g.wallStreet ? tc("subDeadline", { when: g.when }) : tc("subUntil", { when: g.when })}
                    </div>
                    <div className={`font-mono text-sm tabular-nums ${g === next ? "text-amber" : "text-ink/80"}`}>{countdownText(left, tc("dayShort"))}</div>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {schedule.length > shown.length || all ? (
        <button type="button" className="mt-2 text-xs text-gold hover:underline" onClick={() => setAll((v) => !v)}>
          {all ? t("showMain") : t("showAll", { count: schedule.reduce((n, g) => n + g.exchanges.length, 0) })}
        </button>
      ) : null}
    </div>
  );
}
