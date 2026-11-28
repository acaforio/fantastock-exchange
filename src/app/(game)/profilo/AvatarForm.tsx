"use client";

import { useActionState } from "react";
import { updateAvatar } from "./actions";
import { AvatarPicker } from "@/components/AvatarPicker";
import { useTranslations } from "@/i18n/client";

export function AvatarForm({ current }: { current: string }) {
  const t = useTranslations("profileForm");
  const [state, action, pending] = useActionState(updateAvatar, undefined);
  return (
    <form action={action} className="space-y-4">
      <AvatarPicker initial={current.startsWith("u:") ? undefined : current} />
      <div className="flex items-center gap-4">
        <button className="btn-primary" disabled={pending}>
          {pending ? t("saving") : t("saveAvatar")}
        </button>
        {state?.error && <span className="text-loss">{state.error}</span>}
        {state?.message && <span className="text-gain">✓ {state.message}</span>}
      </div>
    </form>
  );
}
