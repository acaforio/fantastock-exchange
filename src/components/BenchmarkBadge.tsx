"use client";

import { parseAvatar } from "@/lib/avatars";
import { useTranslations } from "@/i18n/client";

/**
 * Icona dei benchmark: l'avatar senza cornice né sfondo (come gli avatar dei giocatori), un po' spento,
 * con il sigillo del grafico in basso a destra che lo distingue a colpo d'occhio.
 */
export function BenchmarkBadge({ value, size = 40, className = "" }: { value: string; size?: number; className?: string }) {
  const t = useTranslations("common");
  const { src, full } = parseAvatar(value);
  const img = full ? size : Math.round(size * 0.78);
  const seal = Math.max(14, Math.round(size * 0.42));
  return (
    <span className={`relative inline-flex shrink-0 ${className}`} style={{ width: size, height: size }} title={t("benchmarkBadge")}>
      <span className="inline-flex h-full w-full items-center justify-center overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element -- piccoli SVG statici */}
        <img src={src} alt="" width={img} height={img} draggable={false} className={`opacity-90 grayscale-[35%] ${full ? "h-full w-full object-cover" : ""}`} />
      </span>
      <span
        className="absolute -bottom-1 -right-1 inline-flex items-center justify-center rounded-full bg-bg"
        style={{ width: seal, height: seal }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- icona statica */}
        <img src="/guide/chart.svg" alt="" width={seal - 4} height={seal - 4} draggable={false} />
      </span>
    </span>
  );
}
