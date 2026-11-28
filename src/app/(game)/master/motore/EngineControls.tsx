"use client";

import { useState, useTransition } from "react";
import { runEngineAction } from "./actions";
import { useTranslations } from "@/i18n/client";

export function EngineControls() {
  const t = useTranslations("masterEngine");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <button
        className="btn-primary"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await runEngineAction();
            setMsg({ ok: r.ok, text: r.message });
          })
        }
      >
        {pending ? t("running") : t("run")}
      </button>
      {msg && <span className={msg.ok ? "text-gain" : "text-loss"}>{msg.text}</span>}
    </div>
  );
}
