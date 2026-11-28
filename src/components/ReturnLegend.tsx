import type { ReactNode } from "react";
import type { BaseCurrency } from "@/lib/fx";
import { getTranslations } from "@/i18n/server";

/** Legenda delle colonne 1D e SSTD (e FXSTD con l'effetto cambio) sotto le tabelle dei titoli */
export async function ReturnLegend({ withCards = true, className = "", fxBase = null }: { withCards?: boolean; className?: string; fxBase?: BaseCurrency | null }) {
  const t = await getTranslations("stockTable");
  const b = (c: ReactNode) => <b className="font-display text-ivory/80">{c}</b>;
  return (
    <p className={`text-xs text-muted ${className}`}>
      {t.rich("legend", { cards: withCards ? t("legendCards") : "", b })}
      {fxBase ? t.rich("legendFx", { cur: fxBase === "EUR" ? t("euro") : t("dollars"), b }) : t("legendNoFx")}
    </p>
  );
}
