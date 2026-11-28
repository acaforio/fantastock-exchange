"use client";

import { cardGuide, type CardGuideParams } from "@/lib/card-guide";
import { useFormat, useTranslations } from "@/i18n/client";
import { asTr } from "@/i18n/tr";
import type { CardType } from "@/lib/cards-catalog";

/** «Come si usa» ed esempio di una carta, con i numeri della stagione (pagina Carte, avviso in dashboard, Guida) */
export function CardHowTo({ type, params, className = "" }: { type: CardType; params: CardGuideParams; className?: string }) {
  // frasi nell'area «cardGuide» del dizionario (mandata dalle pagine che mostrano le carte)
  const t = useTranslations("cardGuide");
  const g = cardGuide(type, params, asTr(t), useFormat());
  return (
    <div className={`space-y-2 text-sm ${className}`}>
      <ol className="list-decimal space-y-1 pl-5 text-ink/90">
        {g.how.map((h) => (
          <li key={h}>{h}</li>
        ))}
      </ol>
      <div className="rounded-lg border border-dashed border-gold/50 bg-gold/5 px-3 py-2">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-gold">{t("example")}</span>
        <span className="text-ink/90">{g.example}</span>
      </div>
    </div>
  );
}

/** Variante richiudibile: «Come funziona · esempio» */
export function CardHowToDetails({ type, params, open = false }: { type: CardType; params: CardGuideParams; open?: boolean }) {
  const t = useTranslations("cardGuide");
  return (
    <details className="group mt-2 rounded-lg border border-line bg-bg/40 px-3 py-2" open={open}>
      <summary className="cursor-pointer list-none text-xs font-semibold text-gold marker:hidden">
        <span className="mr-1 inline-block transition group-open:rotate-90">▸</span> {t("label")}
      </summary>
      <CardHowTo type={type} params={params} className="mt-2" />
    </details>
  );
}
