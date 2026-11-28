/**
 * Dato fermo nella foto provvisoria (scelta dell'utente del 18/11/2026: grigio + ⏸).
 * Dal 21/11 (telefono) niente nota sotto ogni prezzo: il significato del ⏸ è spiegato una volta sola sotto la tabella.
 * - `StaleSummary`: legenda sotto la tabella con quanti titoli sono fermi;
 * - `STALE_CELL`: classe per 1D/SSTD/FXSTD fermi (grigio, niente verde/rosso).
 */
import { getTranslations } from "@/i18n/server";

export const STALE_CELL = "text-muted";
export const STALE_ICON = "⏸";

export async function StaleSummary({ count, total, className = "" }: { count: number; total: number; className?: string }) {
  if (count === 0) return null;
  const t = await getTranslations("stockTable");
  return (
    <p className={`text-xs text-muted ${className}`} aria-label={t("staleAria")}>
      {t.rich("staleText", { icon: STALE_ICON, count, total, b: (c) => <b className="text-ink">{c}</b> })}
    </p>
  );
}
