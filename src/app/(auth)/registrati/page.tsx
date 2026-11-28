"use client";

import Link from "@/components/Link";
import { useActionState } from "react";
import { register } from "../actions";
import { AvatarPicker } from "@/components/AvatarPicker";
import { useTranslations } from "@/i18n/client";

export default function RegisterPage() {
  const [state, action, pending] = useActionState(register, undefined);
  const t = useTranslations("auth");

  return (
    <form action={action} className="panel w-full max-w-3xl space-y-6 p-6 sm:p-8">
      <div className="text-center">
        <p className="kicker">{t("registerKicker")}</p>
        <h1 className="headline mt-1 text-3xl">{t("registerTitle")}</h1>
      </div>

      <div className="grid gap-5 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="nickname">{t("nickname")}</label>
          <input id="nickname" name="nickname" defaultValue={state?.values?.nickname} className="input" maxLength={20} required autoFocus placeholder={t("nicknamePlaceholder")} />
        </div>
        <div>
          <label className="label" htmlFor="password">{t("password")}</label>
          <input id="password" name="password" type="password" className="input" autoComplete="new-password" required minLength={6} />
        </div>
        <div>
          <label className="label" htmlFor="password2">{t("repeatPassword")}</label>
          <input id="password2" name="password2" type="password" className="input" autoComplete="new-password" required minLength={6} />
        </div>
      </div>

      <div>
        <span className="label">{t("chooseCharacter")}</span>
        <AvatarPicker />
        <p className="mt-2 text-sm text-muted">{t("uploadLater")}</p>
      </div>

      {state?.error && <p className="rounded-md border border-loss/40 bg-loss/10 px-3 py-2 text-loss">{state.error}</p>}

      <button className="btn-primary w-full" disabled={pending}>
        {pending ? t("registerPending") : t("registerSubmit")}
      </button>
      <p className="text-center text-muted">
        {t("haveAccount")}{" "}
        <Link href="/login" className="font-semibold text-gold hover:underline">
          {t("signIn")}
        </Link>
      </p>
    </form>
  );
}
