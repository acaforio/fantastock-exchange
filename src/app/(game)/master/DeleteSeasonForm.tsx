"use client";

import { useActionState } from "react";
import { deleteSeason } from "./actions";
import { useTranslations } from "@/i18n/client";

export function DeleteSeasonForm({ seasonId, name }: { seasonId: number; name: string }) {
  const t = useTranslations("masterSeason");
  const [state, action, pending] = useActionState(deleteSeason, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="seasonId" value={seasonId} />
      <div className="min-w-64 flex-1">
        <label className="label" htmlFor={`confirm-${seasonId}`}>
          {t("confirmType", { text: name })}
        </label>
        <input id={`confirm-${seasonId}`} name="confirm" className="input" autoComplete="off" />
      </div>
      <button className="btn-danger" disabled={pending}>
        {pending ? t("deleting") : t("delete")}
      </button>
      {state?.error && <p className="w-full text-loss">{state.error}</p>}
      {state?.ok && <p className="w-full text-gain">✓ {state.message}</p>}
    </form>
  );
}
