"use client";

import { useState } from "react";
import { useTranslations } from "@/i18n/client";

/** Classifiche: le righe dei fattori (`tr[data-factor-row]`) sono nascoste finché non si preme «Factor Team» */
export function FactorTeamToggle({ count, children }: { count: number; children: React.ReactNode }) {
  const t = useTranslations("factorTeam");
  const [on, setOn] = useState(false);
  if (!count) return children;
  return (
    <div className={on ? "" : "factors-hidden"}>
      <button type="button" onClick={() => setOn(!on)} aria-pressed={on} className={`mb-3 border border-dashed px-3 py-1.5 font-mono text-xs ${on ? "border-ivory/60 bg-ivory/5 text-ivory" : "border-line text-muted hover:text-ink"}`}>
        {on ? t("hideRows") : t("showRows", { count })}
      </button>
      {children}
    </div>
  );
}
