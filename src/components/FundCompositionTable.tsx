import { Fragment } from "react";
import type { FundRow } from "@/lib/fund";
import type { StockInfo } from "@/lib/stocks";
import { signOf } from "@/lib/format";
import { getFormat, getTranslations } from "@/i18n/server";
import { LOCALE_INFO } from "@/i18n/locales";
import { StockLogo } from "./StockLogo";

const tone = (v: number) => (signOf(v) > 0 ? "text-gain" : signOf(v) < 0 ? "text-loss" : "text-ink");
const arrow = (v: number) => (signOf(v) > 0 ? "▲ " : signOf(v) < 0 ? "▼ " : "");

/**
 * Composizione di un Fondo (della stagione o di un clan nell'Arena): per ogni titolo investito, pesi all'acquisto e di oggi,
 * valore, variazione dall'acquisto e contributo alla performance del Fondo (in punti: la somma è la performance).
 * Sul telefono ogni titolo è una scheda («fund-cards»): variazione e contributo a destra del nome, poi pesi e importi.
 * `total` = valore di oggi di tutto il Fondo (anche i titoli non mostrati e la liquidità), per il «Peso oggi».
 * `owners` (solo il Fondo del proprio clan): sotto ogni titolo chi lo possiede, la sua parte del peso nel Fondo e la sua quota del titolo.
 */
export type FundOwnerLine = { nickname: string; weight: number; share: number }; // weight = % del Fondo, share = quota del titolo (0–1)

export async function FundCompositionTable({
  rows,
  infos,
  start,
  total,
  cash = 0,
  currency = "USD",
  showHolders = true,
  owners,
  label,
}: {
  rows: FundRow[];
  infos: Map<string, StockInfo>;
  start: number; // capitale del Fondo a inizio sessione
  total: number;
  cash?: number; // liquidità dei giocatori (0 = niente riga)
  currency?: "USD" | "EUR";
  showHolders?: boolean; // quanti giocatori hanno il titolo (no per i clan avversari)
  owners?: Map<string, FundOwnerLine[]>;
  label?: string;
}) {
  const [t, f] = await Promise.all([getTranslations("fundTable"), getFormat()]);
  const { fmtPct } = f;
  const fmtMoney = f.moneyFmt(currency);
  const intl = LOCALE_INFO[f.locale].intl;
  const pct1 = (v: number) => `${v.toLocaleString(intl, { maximumFractionDigits: 1 })}%`;
  const pts = f.fmtPoints;
  const cashPct = start > 0 ? (100 * cash) / start : 0;
  const den = total || 1;
  return (
    <table className={`data-table table-cards cards-3 area-cards fund-cards md:min-w-[760px] ${showHolders ? "cards-holders" : ""}`} aria-label={label ?? t("aria")}>
      <thead>
        <tr>
          <th>{t("colStock")}</th>
          {showHolders && <th className="text-right">{t("colPlayers")}</th>}
          <th className="text-right">{t("colWeightStart")}</th>
          <th className="text-right">{t("colWeightNow")}</th>
          <th className="text-right">{t("colInvested")}</th>
          <th className="text-right">{t("colValue")}</th>
          <th className="text-right" title={t("colChangeTitle")}>
            {t("colChange")}
          </th>
          <th className="text-right" title={t("colContribTitle")}>
            {t("colContrib")}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const info = infos.get(r.symbol);
          const contribution = start > 0 ? (r.value - r.invested) / start : 0;
          const own = owners?.get(r.symbol) ?? [];
          return (
            <Fragment key={r.symbol}>
            <tr data-area-row>
              <td data-area="t">
                <div className="flex items-center gap-3">
                  <StockLogo symbol={r.symbol} logoUrl={info?.logoUrl ?? null} size={30} />
                  <div className="min-w-0">
                    <div className="whitespace-nowrap font-display font-semibold text-ivory">{r.symbol}</div>
                    <div className="text-xs text-muted max-md:line-clamp-2 md:truncate">{info?.name ?? r.symbol}</div>
                  </div>
                </div>
              </td>
              {showHolders && (
                <td data-area="h" data-label={t("colPlayers")} className="num text-right text-muted">
                  {r.holders}
                </td>
              )}
              <td data-area="w" data-label={t("colWeightStart")} className="num whitespace-nowrap text-right text-ink">
                {pct1(r.weight)}
              </td>
              <td data-area="o" data-label={t("colWeightNow")} className="num whitespace-nowrap text-right text-muted">
                {pct1((100 * r.value) / den)}
              </td>
              <td data-area="i" data-label={t("colInvested")} className="num whitespace-nowrap text-right text-ink">
                {fmtMoney(r.invested)}
              </td>
              <td data-area="v" data-label={t("colValue")} className="num whitespace-nowrap text-right text-ivory">
                {fmtMoney(r.value)}
              </td>
              <td data-area="r" data-head="big" data-label={t("colChange")} className={`num whitespace-nowrap text-right font-semibold ${tone(r.ret)}`}>
                {arrow(r.ret)}
                {fmtPct(r.ret)}
              </td>
              <td data-area="c" data-head="inline" data-label={t("colContrib")} className={`num whitespace-nowrap text-right ${tone(contribution)}`}>
                {pts(contribution)}
              </td>
            </tr>
            {own.length > 0 && (
              <tr data-owners>
                <td data-wide colSpan={showHolders ? 8 : 7}>
                  <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label={t("ownersAria", { symbol: r.symbol })}>
                    {own.map((o) => (
                      <li key={`${r.symbol}-${o.nickname}`} className="whitespace-nowrap">
                        <span className="text-ivory">{o.nickname}</span>{" "}
                        <span className="num text-ink">{pct1(o.weight)}</span>
                        <span className="num text-muted">{t("shareOfStock", { pct: (o.share * 100).toLocaleString(intl, { maximumFractionDigits: 0 }) })}</span>
                      </li>
                    ))}
                  </ul>
                </td>
              </tr>
            )}
            </Fragment>
          );
        })}
        {cash > 0 && (
          <tr className="border-t border-dashed border-ivory/25 bg-ivory/[0.03]" aria-label={t("cash")}>
            <td data-wide>
              <div className="flex items-center gap-3">
                <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-ivory/10">💵</span>
                <div className="font-display font-semibold text-ivory">{t("cash")}</div>
              </div>
            </td>
            {showHolders && (
              <td data-label={t("colPlayers")} className="num text-right text-muted">
                —
              </td>
            )}
            <td data-label={t("colWeightStart")} className="num text-right text-ink">
              {pct1(cashPct)}
            </td>
            <td data-label={t("colWeightNow")} className="num text-right text-muted">
              {pct1((100 * cash) / den)}
            </td>
            <td data-label={t("colInvested")} className="num whitespace-nowrap text-right text-ink">
              {fmtMoney(cash)}
            </td>
            <td data-label={t("colValue")} className="num whitespace-nowrap text-right text-ivory">
              {fmtMoney(cash)}
            </td>
            <td data-label={t("colChange")} className="num text-right text-muted" title={t("cashTitle")}>
              {fmtPct(0)}
            </td>
            <td data-label={t("colContrib")} className="num text-right text-muted">
              —
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}
