"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RADIO_MAX_CHARS } from "@/lib/radio-rules";
import { sendRadio } from "./radio-actions";
import { useTranslations } from "@/i18n/client";

/** Risposta al volo dal riquadro della Radio (Portafoglio dell'Arena): invia e ricarica il riquadro */
export function RadioQuickReply({ seasonId, clanId }: { seasonId: number; clanId: number }) {
  const t = useTranslations("radio");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className="flex flex-wrap items-start gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const u = await sendRadio(seasonId, clanId, text, Number.MAX_SAFE_INTEGER, new Date().toISOString());
          if (u.error) setError(u.error);
          else {
            setText("");
            router.refresh();
          }
        });
      }}
    >
      <label htmlFor={`radio-peek-${seasonId}`} className="sr-only">
        {t("replyLabel")}
      </label>
      <input
        id={`radio-peek-${seasonId}`}
        className="input min-w-0 flex-1"
        value={text}
        maxLength={RADIO_MAX_CHARS}
        placeholder={t("replyPlaceholder")}
        onChange={(e) => setText(e.target.value)}
      />
      <button className="btn-primary px-4 py-2 text-sm" disabled={pending || !text.trim()}>
        {pending ? "..." : t("sendShort")}
      </button>
      {error && <p className="w-full text-sm text-loss">{error}</p>}
    </form>
  );
}
