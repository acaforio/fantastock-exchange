"use client";

import { useActionState, useState } from "react";
import { relaunchArena } from "./actions";
import { useTranslations } from "@/i18n/client";

/** Arena non partita per il quorum: il Master sceglie una nuova data d'inizio (oppure elimina la stagione più sotto) */
export function RelaunchArenaForm({ seasonId, name, suggested }: { seasonId: number; name: string; suggested: string }) {
  const t = useTranslations("masterSeason");
  const [state, action, pending] = useActionState(relaunchArena, undefined);
  const [date, setDate] = useState(suggested);
  return (
    <section className="panel border-loss/50 bg-loss/5" aria-label={t("relaunchAria")}>
      <div className="band">
        <h2>{t("relaunchTitle", { name })}</h2>
      </div>
      <div className="p-4 sm:p-5">
        <p className="mt-1 text-ink/90">{t.rich("relaunchText", { b: (c) => <b>{c}</b> })}</p>
        <form action={action} className="mt-4 flex flex-wrap items-end gap-3">
          <input type="hidden" name="seasonId" value={seasonId} />
          <div>
            <label className="label" htmlFor={`rilancio-${seasonId}`}>
              {t("relaunchDate")}
            </label>
            <input id={`rilancio-${seasonId}`} name="startDate" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <button className="btn-primary" disabled={pending}>
            {pending ? "..." : t("relaunch")}
          </button>
        </form>
        {state?.error && <p className="mt-2 text-loss">{state.error}</p>}
        {state?.ok && <p className="mt-2 text-gain">✓ {state.message}</p>}
      </div>
    </section>
  );
}
