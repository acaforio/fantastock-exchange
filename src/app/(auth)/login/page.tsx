"use client";

import Link from "@/components/Link";
import { useActionState } from "react";
import { login } from "../actions";
import { useTranslations } from "@/i18n/client";

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, undefined);
  const t = useTranslations("auth");
  return (
    <form action={action} className="panel w-full max-w-sm space-y-5 p-6 sm:p-8">
      <div className="text-center">
        <p className="kicker">{t("loginKicker")}</p>
        <h1 className="headline mt-1 text-3xl">{t("loginTitle")}</h1>
      </div>
      <div>
        <label className="label" htmlFor="nickname">{t("nickname")}</label>
        <input id="nickname" name="nickname" defaultValue={state?.values?.nickname} className="input" autoComplete="username" required autoFocus />
      </div>
      <div>
        <label className="label" htmlFor="password">{t("password")}</label>
        <input id="password" name="password" type="password" className="input" autoComplete="current-password" required />
      </div>
      {state?.error && <p className="rounded-md border border-loss/40 bg-loss/10 px-3 py-2 text-loss">{state.error}</p>}
      <button className="btn-primary w-full" disabled={pending}>
        {pending ? t("loginPending") : t("loginSubmit")}
      </button>
      <p className="text-center text-muted">
        {t("newPlayer")}{" "}
        <Link href="/registrati" className="font-semibold text-gold hover:underline">
          {t("openAccount")}
        </Link>
      </p>
      <p className="text-center text-sm">
        <Link href="/password-dimenticata" className="text-cyan hover:underline">
          {t("forgotPassword")}
        </Link>
      </p>
    </form>
  );
}
