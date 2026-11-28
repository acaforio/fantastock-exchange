import type { CashLine } from "@/lib/portfolio";
import type { OptionColumn } from "./OptionRows";
import { getFormat, getTranslations } from "@/i18n/server";

/**
 * Liquidità remunerata: riga sotto le azioni con le stesse colonne della tabella.
 * 1D sempre 0 (valore costante); SSTD = interesse della sessione, accreditato con la chiusura ufficiale dell'ultimo giorno.
 */
export async function CashRow({
  cash,
  columns,
  showValues = true,
  currency = "USD",
}: {
  cash: CashLine;
  columns: OptionColumn[];
  showValues?: boolean;
  currency?: "USD" | "EUR";
}) {
  const [t, f] = await Promise.all([getTranslations("stockTable"), getFormat()]);
  const { fmtPct } = f;
  const fmtMoney = f.moneyFmt(currency);
  const COL_LABEL: Partial<Record<OptionColumn, string>> = { weight: t("colWeight"), day: "1D", sstd: "SSTD", value: t("colValue") };
  const sstd = cash.amount > 0 ? cash.interest / cash.amount : 0;
  const cell = (c: OptionColumn, i: number) => {
    switch (c) {
      case "weight":
        return (
          <td key={`c-${i}`} data-label={COL_LABEL[c]} className="num px-3 py-2 text-right">
            {f.fmtNumber(cash.weight)}%
          </td>
        );
      case "day":
        return (
          <td key={`c-${i}`} data-label={COL_LABEL[c]} className="num px-3 py-2 text-right text-muted">
            {showValues ? fmtPct(0) : "—"}
          </td>
        );
      case "sstd":
        return (
          <td key={`c-${i}`} data-label={COL_LABEL[c]} className="num px-3 py-2 text-right">
            <div className={`font-semibold ${cash.credited ? "text-gain" : "text-muted"}`}>{cash.credited ? fmtPct(sstd) : fmtPct(0)}</div>
            <div className="text-[11px] font-normal text-muted">
              {cash.credited ? t("cashCredited") : t("cashAtEnd", { amount: fmtMoney(cash.interest) })}
            </div>
          </td>
        );
      case "value":
        return (
          <td key={`c-${i}`} data-label={COL_LABEL[c]} className="num px-3 py-2 text-right">
            {fmtMoney(cash.amount + (cash.credited ? cash.interest : 0))}
          </td>
        );
      default:
        return <td key={`c-${i}`} data-label={COL_LABEL[c]} className="px-3 py-2" />;
    }
  };
  return (
    <tbody>
      <tr className="border-t border-dashed border-ivory/25 bg-ivory/[0.03]" aria-label={t("cashName")}>
        <td data-wide className="px-3 py-2">
          <div className="flex items-center gap-3">
            <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center bg-ivory/10 text-base">💵</span>
            <div>
              <div className="font-display font-semibold text-ivory">{t("cashName")}</div>
              <div className="text-xs text-muted">{t("cashRateDays", { rate: f.fmtNumber(cash.ratePct), days: cash.sessionDays })}</div>
            </div>
          </div>
        </td>
        {columns.map(cell)}
      </tr>
    </tbody>
  );
}
