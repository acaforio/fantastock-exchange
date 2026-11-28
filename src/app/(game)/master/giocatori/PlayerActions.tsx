"use client";

import { useState, useTransition } from "react";
import { deleteUser, removeCustomAvatar, resetPassword, setBlocked, setPrivileged, type PlayerActionResult } from "../actions";
import { useTranslations } from "@/i18n/client";

type Props = { userId: number; nickname: string; blocked: boolean; privileged: boolean; customAvatar: boolean };

export function PlayerActions({ userId, nickname, blocked, privileged, customAvatar }: Props) {
  const t = useTranslations("masterPlayers");
  const [result, setResult] = useState<PlayerActionResult | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<PlayerActionResult>, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    start(async () => setResult(await fn()));
  };

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap justify-end gap-2">
        <button className="btn-ghost px-3 py-1.5 text-xs" disabled={pending} onClick={() => run(() => resetPassword(userId))}>
          {t("resetPassword")}
        </button>
        {customAvatar && (
          <button
            className="btn-ghost px-3 py-1.5 text-xs"
            disabled={pending}
            onClick={() => run(() => removeCustomAvatar(userId), t("removeImageConfirm", { nick: nickname }))}
          >
            {t("removeImage")}
          </button>
        )}
        <button
          className="btn-ghost px-3 py-1.5 text-xs"
          disabled={pending}
          onClick={() =>
            run(
              () => setPrivileged(userId, !privileged),
              privileged ? t("revokeConfirm", { nick: nickname }) : t("grantConfirm", { nick: nickname }),
            )
          }
        >
          {privileged ? t("revoke") : t("grant")}
        </button>
        <button
          className="btn-ghost px-3 py-1.5 text-xs"
          disabled={pending}
          onClick={() => run(() => setBlocked(userId, !blocked), blocked ? undefined : t("blockConfirm", { nick: nickname }))}
        >
          {blocked ? t("unblock") : t("block")}
        </button>
        <button
          className="btn-danger px-3 py-1.5 text-xs"
          disabled={pending}
          onClick={() => run(() => deleteUser(userId), t("deleteConfirm", { nick: nickname }))}
        >
          {t("delete")}
        </button>
      </div>
      {result?.tempPassword && (
        <div className="rounded-lg border border-gold/50 bg-gold/10 px-3 py-2 text-sm">
          {t.rich("tempFor", { nick: nickname, b: (c) => <b>{c}</b> })}{" "}
          <code className="select-all rounded bg-bg px-2 py-0.5 font-display text-base text-gold-bright">{result.tempPassword}</code>
        </div>
      )}
      {result?.error && <span className="text-sm text-loss">{result.error}</span>}
      {result?.message && !result.tempPassword && <span className="text-sm text-gain">✓ {result.message}</span>}
    </div>
  );
}
