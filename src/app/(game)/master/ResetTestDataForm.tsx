"use client";

import { useActionState } from "react";
import { resetTestData } from "./actions";
import { useTranslations } from "@/i18n/client";

export function ResetTestDataForm() {
  const t = useTranslations("masterSeason");
  const [state, action, pending] = useActionState(resetTestData, undefined);
  return (
    <form action={action} className="mt-3 flex flex-wrap items-end gap-3">
      <div className="min-w-56 flex-1">
        <label className="label" htmlFor="reset-confirm">
          {t("confirmType", { text: t("resetWord") })}
        </label>
        <input id="reset-confirm" name="confirm" className="input" autoComplete="off" />
      </div>
      <button className="btn-danger" disabled={pending}>
        {pending ? t("resetting") : t("reset")}
      </button>
      {state?.error && <p className="w-full text-loss">{state.error}</p>}
    </form>
  );
}
