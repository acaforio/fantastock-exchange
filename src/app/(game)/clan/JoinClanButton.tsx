"use client";

import { useActionState, useState } from "react";
import { joinClan } from "./actions";
import { useTranslations } from "@/i18n/client";

/** «Entra»: prima chiede conferma («Sì» / «No, ci penso...»), poi iscrive al clan e porta alla sua pagina */
export function JoinClanButton({ clanId, name, className = "btn-primary px-4 py-2 text-sm" }: { clanId: number; name: string; className?: string }) {
  const t = useTranslations("clanForm");
  const [asking, setAsking] = useState(false);
  const [state, action, pending] = useActionState(joinClan, undefined);
  return (
    <>
      <button type="button" className={className} onClick={() => setAsking(true)}>
        {t("join")}
      </button>
      {state?.error && <p className="mt-1 text-sm text-loss">{state.error}</p>}
      {asking && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-bg/80 px-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby={`entra-${clanId}`}>
          <form action={action} className="panel w-full max-w-md space-y-4 p-6 text-center">
            <input type="hidden" name="clanId" value={clanId} />
            <h2 id={`entra-${clanId}`} className="headline text-2xl">
              {t("joinQuestion", { name })}
            </h2>
            <p className="text-sm text-muted">{t("joinNote")}</p>
            <div className="flex justify-center gap-3">
              <button className="btn-primary px-6" disabled={pending}>
                {pending ? "..." : t("yes")}
              </button>
              <button type="button" className="btn-ghost" onClick={() => setAsking(false)} disabled={pending}>
                {t("notYet")}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
