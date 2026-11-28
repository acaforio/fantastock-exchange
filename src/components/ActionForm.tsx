"use client";

import { useActionState, type ReactNode } from "react";
import { useTranslations } from "@/i18n/client";

type Result = { ok?: boolean; error?: string; message?: string } | undefined;

/**
 * Modulo con un'azione del server e il suo esito sotto (errore in rosso, conferma in verde).
 * `confirm` = testo da riscrivere per confermare (es. il nome del clan da sciogliere).
 */
export function ActionForm({
  action,
  hidden = {},
  label,
  pendingLabel = "...",
  className = "btn-primary",
  confirm,
  children,
}: {
  action: (prev: Result, formData: FormData) => Promise<Result>;
  hidden?: Record<string, string | number>;
  label: string;
  pendingLabel?: string;
  className?: string;
  confirm?: string;
  children?: ReactNode;
}) {
  const t = useTranslations("common");
  const [state, run, pending] = useActionState(action, undefined);
  const confirmId = `conferma-${[...Object.values(hidden), label].join("-").replace(/[^a-zA-Z0-9-]/g, "")}`;
  return (
    <form action={run} className="space-y-2">
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {children}
      {confirm && (
        <div>
          <label className="label" htmlFor={confirmId}>
            {t("confirmType", { text: confirm })}
          </label>
          <input id={confirmId} name="confirm" className="input" autoComplete="off" />
        </div>
      )}
      <button className={className} disabled={pending}>
        {pending ? pendingLabel : label}
      </button>
      {state?.error && <p className="text-sm text-loss">{state.error}</p>}
      {state?.ok && state.message && <p className="text-sm text-gain">✓ {state.message}</p>}
    </form>
  );
}
