import type { OptionLine } from "@/lib/portfolio";
import { getFormat, getLocale, getTranslations } from "@/i18n/server";
import { cardName } from "@/lib/card-texts";
import { CardIcon } from "./CardIcon";

const tone = (v: number) => (v > 1e-9 ? "text-gain" : v < -1e-9 ? "text-loss" : "text-ink");

/** Colonne della tabella dopo quella del titolo: peso, colonne vuote, 1D, SSTD, valore */
export type OptionColumn = "weight" | "skip" | "day" | "sstd" | "value";

/**
 * Opzione comprata (Airbag o Autostop): riga separata sotto le azioni (non ha un peso: non fa parte del 100%)
 * e riga «Totale con l'opzione». 1D = effetto dell'opzione nel giorno; SSTD = costo, «se finisse oggi» e netto.
 */
export async function OptionRows({
  option,
  columns,
  total,
  expiry,
  showValues = true,
  currency = "USD",
}: {
  option: OptionLine;
  columns: OptionColumn[];
  total: { cumReturn: number; value: number };
  expiry: string; // ultimo giorno della sessione
  showValues?: boolean; // prima del 1° giorno: solo la descrizione
  currency?: "USD" | "EUR"; // valuta degli importi della stagione
}) {
  const [t, f, locale] = await Promise.all([getTranslations("stockTable"), getFormat(), getLocale()]);
  const { fmtDate, fmtPct } = f;
  const fmtMoney = f.moneyFmt(currency);
  const plain = (v: number) => `${f.fmtDecimal(v * 100, 2)}%`;
  // etichette delle colonne quando la tabella diventa una scheda sul telefono
  const COL_LABEL: Partial<Record<OptionColumn, string>> = { weight: t("colWeight"), day: "1D", sstd: "SSTD", value: t("colValue") };
  const isPut = option.type === "airbag";
  const title = isPut
    ? t("optionPut", { strike: fmtMoney(option.strike), date: fmtDate(expiry, true) })
    : t("optionCall", { nick: option.refNickname ?? "?", date: fmtDate(expiry, true) });
  const cell = (c: OptionColumn, i: number) => {
    switch (c) {
      case "weight":
        return (
          <td key={`o-${i}`} data-label={COL_LABEL[c]} className="num px-3 py-2 text-right text-muted">
            —
          </td>
        );
      case "day":
        return (
          <td key={`o-${i}`} data-label={COL_LABEL[c]} className={`num px-3 py-2 text-right ${showValues && option.dayChange != null ? tone(option.dayChange) : ""}`}>
            {showValues && option.dayChange != null ? fmtPct(option.dayChange) : "—"}
          </td>
        );
      case "sstd":
        return (
          <td key={`o-${i}`} data-label={COL_LABEL[c]} className="num px-3 py-2 text-right">
            <div className={`font-semibold ${tone(option.net)}`}>{t("optionNet", { pct: fmtPct(option.net) })}</div>
            <div className="text-[11px] font-normal text-muted">
              {t("optionCost", { pct: plain(option.premiumPct) })}
              {showValues && t(option.final ? "optionPayoffFinal" : "optionPayoffNow", { pct: plain(option.payoff) })}
            </div>
          </td>
        );
      case "value":
        return (
          <td key={`o-${i}`} data-label={COL_LABEL[c]} className={`num px-3 py-2 text-right ${tone(option.amount)}`}>
            {fmtMoney(option.amount)}
          </td>
        );
      default:
        return <td key={`o-${i}`} data-label={COL_LABEL[c]} className="px-3 py-2" />;
    }
  };
  const totalCell = (c: OptionColumn, i: number) => {
    switch (c) {
      case "weight":
        return (
          <td key={`t-${i}`} data-label={COL_LABEL[c]} className="num px-3 py-2 text-right">
            100%
          </td>
        );
      case "sstd":
        return (
          <td key={`t-${i}`} data-label={COL_LABEL[c]} className={`num px-3 py-2 text-right font-semibold ${showValues ? tone(total.cumReturn) : ""}`}>
            {showValues ? fmtPct(total.cumReturn) : "—"}
          </td>
        );
      case "value":
        return (
          <td key={`t-${i}`} data-label={COL_LABEL[c]} className="num px-3 py-2 text-right font-semibold">
            {fmtMoney(total.value)}
          </td>
        );
      default:
        return <td key={`t-${i}`} data-label={COL_LABEL[c]} className="px-3 py-2" />;
    }
  };
  return (
    <tbody aria-label={t("optionAria")} className="border-t-2 border-gold/30">
      <tr className="bg-gold/5">
        <td data-wide className="px-3 py-2">
          <div className="flex items-center gap-3">
            <CardIcon type={option.type} size={30} />
            <div>
              <div className="font-display font-semibold text-ivory">{cardName(option.type, locale)}</div>
              <div className="text-xs text-muted">
                {title}
                {option.final && (option.payoff > 0 ? t("optionCashed", { amount: fmtMoney(option.payoff * option.notional) }) : t("optionExpired"))}
              </div>
            </div>
          </div>
        </td>
        {columns.map(cell)}
      </tr>
      <tr className="border-t border-line">
        <td className="px-3 py-2 font-display text-xs font-semibold uppercase tracking-wider text-gold">{t("optionTotal")}</td>
        {columns.map(totalCell)}
      </tr>
    </tbody>
  );
}
