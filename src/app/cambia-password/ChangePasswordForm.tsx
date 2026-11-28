"use client";

import { useActionState } from "react";
import { changePassword } from "@/app/(auth)/actions";
import { useTranslations } from "@/i18n/client";

export function ChangePasswordForm({ forced }: { forced: boolean }) {
  const [state, action, pending] = useActionState(changePassword, undefined);
  const t = useTranslations("auth");
  return (
    <form action={action} className="panel w-full max-w-sm space-y-5 p-6 sm:p-8">
      <h1 className="headline text-center text-3xl">{t("newPasswordTitle")}</h1>
      {forced && (
        <p className="rounded-lg border border-gold/40 bg-gold/10 px-3 py-2 text-gold-bright">
          {t("forcedChange")}
        </p>
      )}
      <div>
        <label className="label" htmlFor="current">{forced ? t("temporaryPassword") : t("currentPassword")}</label>
        <input id="current" name="current" type="password" className="input" required autoComplete="current-password" />
      </div>
      <div>
        <label className="label" htmlFor="password">{t("newPassword")}</label>
        <input id="password" name="password" type="password" className="input" required minLength={6} autoComplete="new-password" />
      </div>
      <div>
        <label className="label" htmlFor="password2">{t("repeatNewPassword")}</label>
        <input id="password2" name="password2" type="password" className="input" required minLength={6} autoComplete="new-password" />
      </div>
      {state?.error && <p className="rounded-md border border-loss/40 bg-loss/10 px-3 py-2 text-loss">{state.error}</p>}
      <button className="btn-primary w-full" disabled={pending}>
        {pending ? t("saving") : t("savePassword")}
      </button>
    </form>
  );
}
