"use client";

import Link from "@/components/Link";
import { useState, useTransition } from "react";
import { recoverPassword, recoveryQuestion } from "../actions";
import { useTranslations } from "@/i18n/client";

/** Password dimenticata: 1) nickname → 2) domanda segreta, risposta e password nuova (pagina pubblica) */
export default function ForgotPasswordPage() {
  const t = useTranslations("auth");
  const [pending, start] = useTransition();
  // campi controllati: React svuota i moduli dopo ogni invio, anche quando l'esito è un errore
  const [nickname, setNickname] = useState("");
  const [answer, setAnswer] = useState("");
  const [step, setStep] = useState<{ nickname: string; question: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  function askQuestion(fd: FormData) {
    setError(null);
    start(async () => {
      const r = await recoveryQuestion(undefined, fd);
      if (r?.question && r.nickname) {
        setAnswer("");
        setStep({ nickname: r.nickname, question: r.question });
      } else setError(r?.error ?? null);
    });
  }

  function savePassword(fd: FormData) {
    setError(null);
    start(async () => {
      // con la risposta giusta l'azione fa entrare e porta alla Dashboard; qui arrivano solo gli errori
      const r = await recoverPassword(undefined, fd);
      if (r && !r.question) setStep(null);
      setError(r?.error ?? null);
    });
  }

  const errorBox = error && <p className="rounded-md border border-loss/40 bg-loss/10 px-3 py-2 text-loss">{error}</p>;

  if (step) {
    return (
      <form action={savePassword} className="panel w-full max-w-md space-y-5 p-6 sm:p-8" aria-label={t("recoveryTitle")}>
        <div className="text-center">
          <p className="kicker">{t("recoveryKicker")}</p>
          <h1 className="headline mt-1 break-words text-3xl">{step.nickname}</h1>
        </div>
        <input type="hidden" name="nickname" value={step.nickname} />
        <div>
          <span className="label">{t("recoveryQuestionLabel")}</span>
          <p className="break-words border border-line bg-panel-2/40 px-3 py-2 text-ivory" data-secret-question>
            {step.question}
          </p>
        </div>
        <div>
          <label className="label" htmlFor="answer">{t("recoveryAnswer")}</label>
          <input
            id="answer"
            name="answer"
            className="input"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            autoComplete="off"
            maxLength={80}
            required
            autoFocus
          />
          <p className="mt-1 text-sm text-muted">{t("recoveryAnswerHelp")}</p>
        </div>
        <div>
          <label className="label" htmlFor="password">{t("newPassword")}</label>
          <input id="password" name="password" type="password" className="input" autoComplete="new-password" required minLength={6} />
        </div>
        <div>
          <label className="label" htmlFor="password2">{t("repeatNewPassword")}</label>
          <input id="password2" name="password2" type="password" className="input" autoComplete="new-password" required minLength={6} />
        </div>
        {errorBox}
        <button className="btn-primary w-full" disabled={pending}>
          {pending ? t("recoveryPending") : t("recoverySubmit")}
        </button>
        <p className="text-center text-sm">
          <button
            type="button"
            className="text-cyan hover:underline"
            onClick={() => {
              setStep(null);
              setError(null);
            }}
          >
            {t("recoveryOther")}
          </button>
        </p>
      </form>
    );
  }

  return (
    <form action={askQuestion} className="panel w-full max-w-md space-y-5 p-6 sm:p-8" aria-label={t("recoveryKicker")}>
      <div className="text-center">
        <p className="kicker">{t("recoveryKicker")}</p>
        <h1 className="headline mt-1 text-3xl">{t("recoveryTitle")}</h1>
      </div>
      <p className="text-muted">{t("recoveryIntro")}</p>
      <div>
        <label className="label" htmlFor="nickname">{t("nickname")}</label>
        <input
          id="nickname"
          name="nickname"
          className="input"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          autoComplete="username"
          required
          autoFocus
        />
      </div>
      {errorBox}
      <button className="btn-primary w-full" disabled={pending}>
        {pending ? t("recoveryChecking") : t("recoveryNext")}
      </button>
      <p className="text-sm text-muted">{t("recoveryNoQuestion")}</p>
      <p className="text-center text-sm">
        <Link href="/login" className="text-cyan hover:underline">
          {t("backToLogin")}
        </Link>
      </p>
    </form>
  );
}
