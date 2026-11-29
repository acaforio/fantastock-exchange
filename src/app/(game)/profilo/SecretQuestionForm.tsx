"use client";

import { useActionState, useState } from "react";
import { setSecretQuestion } from "./actions";
import { useTranslations } from "@/i18n/client";

/** Crea o cambia la domanda segreta (serve la password attuale) */
export function SecretQuestionForm({ hasQuestion }: { hasQuestion: boolean }) {
  const t = useTranslations("profileForm");
  const [state, action, pending] = useActionState(setSecretQuestion, undefined);
  // campi controllati: dopo un errore restano scritti
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  return (
    <form action={action} className="space-y-4" aria-label={hasQuestion ? t("secretChange") : t("secretCreate")}>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div>
          <label className="label" htmlFor="secretQuestion">{t("secretQuestion")}</label>
          <input
            id="secretQuestion"
            name="secretQuestion"
            className="input"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={120}
            minLength={8}
            required
            autoComplete="off"
            placeholder={t("secretPlaceholder")}
          />
        </div>
        <div>
          <label className="label" htmlFor="secretAnswer">{t("secretAnswer")}</label>
          <input
            id="secretAnswer"
            name="secretAnswer"
            className="input"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            maxLength={80}
            minLength={3}
            required
            autoComplete="off"
          />
        </div>
      </div>
      <p className="text-sm text-muted">{t("secretHelp")}</p>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div>
          <label className="label" htmlFor="secretCurrent">{t("currentPassword")}</label>
          <input id="secretCurrent" name="current" type="password" className="input" autoComplete="current-password" required />
        </div>
        <button className="btn-primary" disabled={pending}>
          {pending ? t("saving") : hasQuestion ? t("secretChange") : t("secretCreate")}
        </button>
      </div>
      {state?.error && <p className="rounded-md border border-loss/40 bg-loss/10 px-3 py-2 text-loss">{state.error}</p>}
      {state?.ok && <p className="rounded-md border border-gain/40 bg-gain/10 px-3 py-2 text-gain">{state.message}</p>}
    </form>
  );
}
