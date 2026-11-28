"use client";

import { useActionState, useState } from "react";
import { joinSeason, leaveSeason } from "@/app/(game)/stagioni/actions";
import { useTranslations } from "@/i18n/client";

/**
 * «Partecipa» / «Ritirati» per una stagione con iscrizione.
 * «Partecipa» chiede prima conferma («Sicuro di partecipare?» → «Sì» / «Ancora no...»): con «Sì» iscrive e porta al portafoglio.
 */
export function SeasonEntryButton({ seasonId, enrolled, name, canLeave = true }: { seasonId: number; enrolled: boolean; name?: string; canLeave?: boolean }) {
  const [joined, join, joining] = useActionState(joinSeason, undefined);
  const [left, leave, leaving] = useActionState(leaveSeason, undefined);
  const [asking, setAsking] = useState(false);
  const t = useTranslations("seasonEntry");
  if (enrolled && !canLeave) return null;
  if (enrolled) {
    return (
      <form action={leave} className="flex flex-wrap items-center gap-3">
        <input type="hidden" name="seasonId" value={seasonId} />
        <button className="btn-ghost px-3 py-1.5 text-xs" disabled={leaving}>
          {leaving ? "..." : t("leave")}
        </button>
        {left?.error && <span className="text-sm text-loss">{left.error}</span>}
      </form>
    );
  }
  return (
    <>
      <button type="button" className="btn-primary px-4 py-2 text-sm" onClick={() => setAsking(true)}>
        {t("join")}
      </button>
      {joined?.error && <span className="text-sm text-loss">{joined.error}</span>}
      {asking && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-bg/80 px-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby={`partecipa-${seasonId}`}>
          <form action={join} className="panel w-full max-w-md space-y-4 p-6 text-center">
            <input type="hidden" name="seasonId" value={seasonId} />
            <h2 id={`partecipa-${seasonId}`} className="headline text-2xl">
              {name ? t("confirmTitleNamed", { name }) : t("confirmTitle")}
            </h2>
            <p className="text-sm text-muted">
              {t("confirmText")}
            </p>
            <div className="flex justify-center gap-3">
              <button className="btn-primary px-6" disabled={joining}>
                {joining ? "..." : t("yes")}
              </button>
              <button type="button" className="btn-ghost" onClick={() => setAsking(false)} disabled={joining}>
                {t("notYet")}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
