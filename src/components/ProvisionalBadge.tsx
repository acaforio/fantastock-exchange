import type { LiveState } from "@/lib/engine/live";
import { getFormat, getTranslations } from "@/i18n/server";

/** Etichetta dei valori provvisori, corta per stare su una riga anche sul telefono: "📸 PROVVISORIA · MAR 14/10 · 18:00" */
export async function ProvisionalBadge({ info, className = "" }: { info: LiveState; className?: string }) {
  const [t, f] = await Promise.all([getTranslations("provisional"), getFormat()]);
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-amber/50 bg-amber/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-amber ${className}`}
      title={t("badgeTitle", { time: info.label })}
    >
      {t("badge", { day: f.fmtDayRome(new Date(info.takenAt)), time: info.label })}
    </span>
  );
}

/** Segno dei prezzi corretti a mano dal Master */
export async function ManualMark() {
  const t = await getTranslations("provisional");
  return (
    <span className="ml-1 cursor-help text-gold" title={t("manual")}>
      ✎
    </span>
  );
}
