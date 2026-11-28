import type { Performance, PortfolioWithItems, StockLine } from "@/lib/portfolio";
import type { Session } from "@/lib/season";
import type { StockInfo } from "@/lib/stocks";
import { signOf } from "@/lib/format";
import { getFormat, getTranslations } from "@/i18n/server";
import { fxPairLabel, fxPairRate, type BaseCurrency } from "@/lib/fx";
import { StockLogo } from "@/components/StockLogo";
import { ValueChart } from "@/components/charts/ValueChart";
import { ManualMark, ProvisionalBadge } from "@/components/ProvisionalBadge";
import { CardMarks, RealReturnNote } from "@/components/CardMarks";
import { ReturnLegend } from "@/components/ReturnLegend";
import { OptionRows } from "@/components/OptionRows";
import { CashRow } from "@/components/CashRow";
import { STALE_CELL, STALE_ICON, StaleSummary } from "@/components/StaleMark";
import Link from "@/components/Link";

type Props = {
  portfolio: PortfolioWithItems;
  session: Session;
  infos: Record<string, StockInfo>;
  perf: Performance | null;
  startsLater?: boolean; // già comprato, la gara inizia il prossimo giorno di Borsa
  points?: { date: string; value: number; provisional?: boolean }[];
  optionPending?: { name: string; deadline: string } | null; // opzione da decidere (Airbag o Autostop)
  currency?: "USD" | "EUR"; // valuta degli importi della stagione
  fxBase?: BaseCurrency | null; // effetto cambio: valuta base (cambi sotto i prezzi e colonna FXSTD)
};

const tone = (v: number) => (signOf(v) > 0 ? "text-gain" : signOf(v) < 0 ? "text-loss" : "text-ink");
const arrow = (v: number) => (signOf(v) > 0 ? "▲" : signOf(v) < 0 ? "▼" : "=");

/** Cambio in piccolo sotto un prezzo: «EUR/USD 1,1166» (niente per i titoli nella valuta base) */
async function FxNote({ base, currency, factor }: { base: BaseCurrency | null; currency?: string; factor: number | null }) {
  const rateText = (await getFormat()).fmtRate;
  const pair = base ? fxPairLabel(base, currency) : null;
  const rate = fxPairRate(factor, currency);
  if (!pair || rate == null) return null;
  return (
    <div className="text-[11px] font-normal text-muted">
      {pair} {rateText(rate)}
    </div>
  );
}

export async function LivePortfolio({ portfolio, session, infos, perf: data, startsLater = false, points = [], optionPending = null, currency = "USD", fxBase = null }: Props) {
  const [t, ts, tp, f] = await Promise.all([getTranslations("portfolio"), getTranslations("stockTable"), getTranslations("provisional"), getFormat()]);
  const { fmtDate, fmtPct } = f;
  const fmtMoney = f.moneyFmt(currency);
  const price = (v: number, cur?: string) => `${f.fmtPrice(v)} ${cur ?? ""}`;
  // prima del 1° giorno `data` porta solo le carte già giocate: i valori di gara non ci sono ancora
  const perf = data && !data.beforeStart ? data : null;
  const start = portfolio.startValue ?? 0;
  const penalty = portfolio.status === "penalty";
  // titoli con le carte (dopo il primo giorno), altrimenti la composizione comprata
  const lines: StockLine[] =
    data?.stocks ??
    portfolio.items.map((i) => ({
      symbol: i.symbol,
      weight: i.weight,
      entryPrice: i.entryPrice,
      lastPrice: i.entryPrice,
      realReturn: 0,
      returnPct: 0,
      dayReturn: null,
      value: (start * i.weight) / 100,
      entryFx: i.entryFx ?? null,
      fx: i.entryFx ?? null,
      fxReturn: null,
      manual: false,
      cards: [],
      boughtOn: null,
      soldOn: null,
    }));
  return (
    <section className="panel">
      <div className="band">
        <span className="text-gain">
          {startsLater ? t("bought", { n: session.number, date: fmtDate(session.startDate, true) }) : t("inRace", { n: session.number })}
        </span>
        <span className="font-sans text-xs font-medium normal-case tracking-normal text-muted">
          {perf?.provisional
            ? tp("note")
            : perf
              ? t("updatedAt", { date: fmtDate(perf.date) })
              : startsLater
                ? t("boughtAt", { date: fmtDate(session.entryDate) })
                : t("valuesLater")}
        </span>
      </div>
      {/* nome del portafoglio e i tre numeri chiave (Valore, Sessione, Ultimo giorno) */}
      <div className="grid gap-px border-b border-line bg-line md:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]">
        <div className="bg-panel p-4">
          <h2 className="headline text-2xl">{penalty ? t("penaltyTitle") : portfolio.name}</h2>
          <div className="mt-1 text-sm text-muted">
            {fmtDate(session.startDate, true)} → {fmtDate(session.endDate, true)}
            {portfolio.origin === "copied" && <span className="text-gold">{t("copied")}</span>}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-px md:contents">
          <Kpi code="Valore" label={t("kpiValue")} value={fmtMoney(perf?.value ?? start)} className="col-span-2 md:col-span-1" />
          <Kpi code="Sessione" label={t("kpiRound")} value={perf ? fmtPct(perf.cumReturn) : "—"} sign={perf ? perf.cumReturn : null} />
          <Kpi code="Ultimo giorno" label={t("kpiLastDay")} value={perf ? fmtPct(perf.dailyReturn) : "—"} sign={perf ? perf.dailyReturn : null} />
        </div>
      </div>
      <div className="p-4">
      {perf?.provisional && <ProvisionalBadge info={perf.provisional} />}
      {optionPending && !data?.option && (
        <p className="mt-3 rounded-lg border border-gold/50 bg-gold/10 px-3 py-2 text-sm">
          {t.rich("optionPending", {
            name: optionPending.name,
            deadline: optionPending.deadline,
            b: (c) => <b className="text-gold-bright">{c}</b>,
            link: (c) => (
              <Link href="/carte" className="font-semibold text-gold-bright underline">
                {c}
              </Link>
            ),
          })}
        </p>
      )}
      {data?.virus && (
        <p className="mt-3 rounded-lg border border-loss/40 bg-loss/10 px-3 py-2 text-sm text-ink/90">
          {t("virus", { by: data.virus.by ? t("virusBy", { nick: data.virus.by }) : "", date: fmtDate(data.virus.from, true) })}
        </p>
      )}
      {points.length > 0 && (
        <div>
          <ValueChart points={points} startValue={start} startDate={session.entryDate} currency={currency} />
        </div>
      )}

      {lines.length > 0 && (
        <div className="-mx-4 mt-4 border-y border-line md:mx-0 md:overflow-x-auto md:border-x">
          {/* sul telefono ogni titolo diventa una scheda (data-area = posto nella scheda, data-label = etichetta del valore) */}
          <table className={`data-table table-cards cards-3 area-cards stock-cards md:min-w-[760px] ${fxBase ? "cards-fx" : ""}`}>
            <thead>
              <tr>
                <th>{ts("colStock")}</th>
                <th className="text-right">{ts("colWeight")}</th>
                <th className="text-right">{ts("colEntry")}</th>
                <th className="text-right">{perf?.provisional ? ts("colPhoto") : ts("colLastClose")}</th>
                <th className="text-right" title={ts("d1Title")}>
                  1D
                </th>
                <th className="text-right" title={ts("sstdTitle")}>
                  SSTD
                </th>
                {fxBase && (
                  <th className="text-right" title={ts("fxTitle")}>
                    FXSTD
                  </th>
                )}
                <th className="text-right">{ts("colValue")}{fxBase ? ` (${fxBase === "EUR" ? "€" : "$"})` : ""}</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => {
                const info = infos[l.symbol];
                const sold = !!l.soldOn;
                // dato fermo della foto provvisoria: numeri in grigio con ⏸ (diventano validi con la prima foto dopo l'apertura)
                const stale = !!perf && !!l.stale;
                const look = (v: number) => (stale ? STALE_CELL : tone(v));
                const mark = (v: number) => (stale ? STALE_ICON : arrow(v));
                return (
                  <tr key={`${l.symbol}-${l.boughtOn ?? "inizio"}`} data-area-row className={sold ? "opacity-60" : ""}>
                    <td data-area="t">
                      <div className="flex items-center gap-3">
                        <StockLogo symbol={l.symbol} logoUrl={info?.logoUrl ?? null} size={30} />
                        <div className="min-w-0">
                          <div className={`whitespace-nowrap font-display font-semibold text-ivory ${sold ? "line-through" : ""}`}>
                            {l.symbol}
                            <CardMarks line={l} />
                          </div>
                          <div className="text-xs text-muted max-md:line-clamp-2">
                            {info?.name}
                            {l.boughtOn && ts("boughtOn", { date: fmtDate(l.boughtOn, true) })}
                            {l.soldOn && ts("soldOn", { date: fmtDate(l.soldOn, true) })}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td data-area="w" data-label={ts("colWeight")} className="num whitespace-nowrap text-right">{f.fmtNumber(l.weight)}%</td>
                    <td data-area="e" data-label={ts("colEntry")} className="num text-right">
                      <div className="whitespace-nowrap">{l.entryPrice ? price(l.entryPrice, info?.currency) : "—"}</div>
                      <FxNote base={fxBase} currency={info?.currency} factor={l.entryFx} />
                    </td>
                    <td data-area="p" data-label={perf?.provisional ? ts("colPhoto") : ts("colLastClose")} className="num text-right">
                      <div className="whitespace-nowrap">
                        {perf && l.lastPrice ? price(l.lastPrice, info?.currency) : "—"}
                        {l.manual && <ManualMark />}
                      </div>
                      {perf && <FxNote base={fxBase} currency={info?.currency} factor={l.fx} />}
                    </td>
                    <td data-area="d" data-label="1D" className={`num whitespace-nowrap text-right ${perf && l.dayReturn != null ? look(l.dayReturn) : ""}`}>
                      {perf && l.dayReturn != null ? `${mark(l.dayReturn)} ${fmtPct(l.dayReturn)}` : "—"}
                    </td>
                    <td data-area="s" data-head="inline" data-label="SSTD" className={`num whitespace-nowrap text-right font-semibold ${perf ? look(l.returnPct) : ""}`}>
                      {perf ? `${mark(l.returnPct)} ${fmtPct(l.returnPct)}` : "—"}
                      {perf && <RealReturnNote line={l} />}
                    </td>
                    {fxBase && (
                      <td data-area="f" data-label="FXSTD" className={`num whitespace-nowrap text-right ${perf && l.fxReturn != null ? look(l.fxReturn) : "text-muted"}`}>
                        {perf && l.fxReturn != null && fxPairLabel(fxBase, info?.currency) ? `${stale ? `${STALE_ICON} ` : ""}${fmtPct(l.fxReturn)}` : "—"}
                      </td>
                    )}
                    <td data-area="v" data-head="big" data-label={ts("colValue")} className="num whitespace-nowrap text-right text-ivory">{fmtMoney(l.value)}</td>
                  </tr>
                );
              })}
            </tbody>
            {data?.cash && (
              <CashRow
                cash={data.cash}
                columns={fxBase ? ["weight", "skip", "skip", "day", "sstd", "skip", "value"] : ["weight", "skip", "skip", "day", "sstd", "value"]}
                showValues={!!perf}
                currency={currency}
              />
            )}
            {data?.option && (
              <OptionRows
                option={data.option}
                columns={fxBase ? ["weight", "skip", "skip", "day", "sstd", "skip", "value"] : ["weight", "skip", "skip", "day", "sstd", "value"]}
                total={{ cumReturn: perf?.cumReturn ?? 0, value: perf?.value ?? start + data.option.amount }}
                currency={currency}
                expiry={session.endDate}
                showValues={!!perf}
              />
            )}
          </table>
        </div>
      )}
      {perf && <StaleSummary count={lines.filter((l) => l.stale).length} total={lines.filter((l) => !l.soldOn).length} className="mt-3" />}
      {lines.length > 0 && <ReturnLegend className="mt-2" fxBase={fxBase} />}
      </div>
    </section>
  );
}

/** Riquadro con un numero chiave: rialzo/ribasso con la freccia (non solo il colore) */
function Kpi({ code, label, value, sign = null, className = "" }: { code: string; label: string; value: string; sign?: number | null; className?: string }) {
  return (
    <div data-kpi={code} className={`min-w-0 bg-panel px-3 py-3 sm:px-4 ${className}`}>
      <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-amber">{label}</div>
      <div className={`mt-1.5 flex items-baseline gap-1.5 ${sign == null ? "text-ivory" : tone(sign)}`}>
        {sign != null && signOf(sign) !== 0 && <span className="text-base sm:text-2xl">{arrow(sign)}</span>}
        <span data-kpi-value className="num truncate text-2xl font-medium leading-none sm:text-[28px]">
          {value}
        </span>
      </div>
    </div>
  );
}
