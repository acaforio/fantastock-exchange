"use client";

import { useActionState } from "react";
import { addClosedDay } from "../actions";
import { useTranslations } from "@/i18n/client";

export function AddClosedDayForm() {
  const t = useTranslations("masterCalendar");
  const [state, action, pending] = useActionState(addClosedDay, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <div>
        <label className="label" htmlFor="day">{t("date")}</label>
        <input id="day" name="day" type="date" className="input" required />
      </div>
      <button className="btn-ghost" disabled={pending}>
        {t("add")}
      </button>
      {state?.error && <p className="w-full text-loss">{state.error}</p>}
      {state?.message && <p className="w-full text-gain">✓ {state.message}</p>}
    </form>
  );
}
