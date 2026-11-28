"use client";

import { useActionState, useState } from "react";
import { enrollClan } from "./actions";
import { QUORUM_MIN, rosterCheck } from "@/lib/arena";
import { useTranslations } from "@/i18n/client";

/** Il Leader sceglie la rosa per l'Arena (di base tutti i membri) e vede subito se il clan rispetta il quorum */
export function RosterForm({
  seasonId,
  members,
  initial,
  others,
  quorumPct,
  enrolled,
}: {
  seasonId: number;
  members: { userId: number; nickname: string }[];
  initial: number[];
  others: number[]; // rose degli altri clan iscritti
  quorumPct: number;
  enrolled: boolean;
}) {
  const t = useTranslations("clanForm");
  const [state, action, pending] = useActionState(enrollClan, undefined);
  const [picked, setPicked] = useState<number[]>(initial);
  const check = rosterCheck(picked.length, others, quorumPct);
  const ok = picked.length >= QUORUM_MIN && check.ok;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="seasonId" value={seasonId} />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {members.map((m) => (
          <label key={`rosa-${m.userId}`} className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 ${picked.includes(m.userId) ? "border-gold/60 bg-gold/10" : "border-line opacity-70"}`}>
            <input
              type="checkbox"
              name="roster"
              value={m.userId}
              checked={picked.includes(m.userId)}
              onChange={(e) => setPicked((p) => (e.target.checked ? [...p, m.userId] : p.filter((x) => x !== m.userId)))}
              className="h-4 w-4 accent-[var(--color-gold)]"
            />
            <span className="font-display text-ivory">{m.nickname}</span>
          </label>
        ))}
      </div>
      <p className={`rounded-lg border px-3 py-2 text-sm ${ok ? "border-gain/40 bg-gain/10 text-ink/90" : "border-loss/50 bg-loss/10 text-ink/90"}`} aria-label={t("quorumAria")}>
        {t.rich("quorumText", {
          status: ok ? t("quorumOk") : t("quorumKo"),
          largest: check.largest > picked.length ? t("largestOther", { n: check.largest }) : t("largestMine"),
          need: check.need,
          picked: picked.length,
          missing: !ok && check.missing > 0 ? t("missing", { n: check.missing }) : "",
          b: (c) => <b>{c}</b>,
        })}
      </p>
      <button className="btn-primary" disabled={pending || !ok}>
        {pending ? "..." : enrolled ? t("updateRoster") : t("enroll")}
      </button>
      {state?.error && <p className="text-loss">{state.error}</p>}
      {state?.ok && <p className="text-gain">✓ {state.message}</p>}
    </form>
  );
}
