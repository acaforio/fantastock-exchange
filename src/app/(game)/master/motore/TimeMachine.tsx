"use client";

import { useActionState, useState, useTransition } from "react";
import { addBots, advanceDays, removeBots, resetClock, setSimulatedDate } from "./actions";
import { useFormat, useTranslations } from "@/i18n/client";

export function TimeMachine({ simulated }: { simulated: boolean }) {
  const t = useTranslations("masterEngine");
  const { fmtDateTimeRome } = useFormat();
  const [state, action, setting] = useActionState(setSimulatedDate, undefined);
  const [pending, start] = useTransition();
  const [log, setLog] = useState<string[]>([]);

  const advance = (n: number) =>
    start(async () => {
      const { now, report } = await advanceDays(n);
      const when = fmtDateTimeRome(now);
      setLog((l) => [`${when}: ${report.ok ? "" : "✕ "}${report.message}`, ...l].slice(0, 8));
    });

  return (
    <div className="mt-4 space-y-4">
      <form action={action} className="flex flex-wrap items-end gap-3">
        <div>
          <label className="label" htmlFor="tm-date">{t("goTo")}</label>
          <input id="tm-date" name="date" type="date" className="input" required />
        </div>
        <div>
          <label className="label" htmlFor="tm-time">{t("nyTime")}</label>
          <input id="tm-time" name="time" type="time" defaultValue="12:00" className="input" />
        </div>
        <button className="btn-ghost" disabled={setting}>
          {t("set")}
        </button>
        {state?.error && <span className="text-loss">{state.error}</span>}
      </form>

      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={pending} onClick={() => advance(1)}>
          {pending ? t("advancing") : t("plus1")}
        </button>
        <button className="btn-ghost" disabled={pending} onClick={() => advance(5)}>
          {t("plus5")}
        </button>
        <button className="btn-ghost" disabled={pending} onClick={() => advance(21)}>
          {t("plus21")}
        </button>
        {simulated && (
          <button className="btn-danger" disabled={pending} onClick={() => start(() => resetClock())}>
            {t("present")}
          </button>
        )}
      </div>
      <p className="text-sm text-muted">{t("advanceNote")}</p>

      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <button
          className="btn-ghost"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await addBots(5);
              setLog((l) => [r.error ?? r.message ?? "", ...l].slice(0, 8));
            })
          }
        >
          {t("addBots")}
        </button>
        <button
          className="btn-ghost"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await removeBots();
              setLog((l) => [r.message, ...l].slice(0, 8));
            })
          }
        >
          {t("removeBots")}
        </button>
        <span className="w-full text-sm text-muted">{t("botsNote")}</span>
      </div>

      {log.length > 0 && (
        <ul aria-label={t("logAria")} className="space-y-1 rounded-xl border border-line bg-bg/50 p-3 font-mono text-xs text-ink/85">
          {log.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
