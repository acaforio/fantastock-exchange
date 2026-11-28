import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { and, gte, inArray, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getGameContext } from "@/lib/game-context";
import { getSessions } from "@/lib/season";
import { getBenchmarkPoints, getSeasonBenchmark } from "@/lib/benchmark-standings";
import { getLivePrices } from "@/lib/live";
import { getStockInfos } from "@/lib/stocks";
import { makePriceLookup } from "@/lib/scoring";
import { getFormat, getTranslations } from "@/i18n/server";
import { convertPriceAt, moneyCurrency, toBaseHolding } from "@/lib/fx";
import { loadFxContext } from "@/lib/engine/fx-context";
import type { BenchmarkKind } from "@/lib/benchmarks";
import { BenchmarkBadge } from "@/components/BenchmarkBadge";
import { StockLogo } from "@/components/StockLogo";
import { ValueChart } from "@/components/charts/ValueChart";
import { CompositionDonuts } from "@/components/charts/CompositionDonuts";

const tone = (v: number) => (v > 0 ? "text-gain" : v < 0 ? "text-loss" : "text-ink");

/** Benchmark di una stagione: composizione (sempre visibile), andamento e storico per sessione */
export default async function BenchmarkPage(props: PageProps<"/benchmark/[id]">) {
  await requireUser();
  const [{ id }, t, tk, f] = await Promise.all([props.params, getTranslations("benchmarkPage"), getTranslations("benchmarkKind"), getFormat()]);
  const { fmtDate, fmtPct } = f;
  const fmtPrice = (v: number | null) => (v == null ? "—" : f.fmtPrice(v));
  const found = Number.isInteger(Number(id)) ? await getSeasonBenchmark(Number(id)) : null;
  if (!found) notFound();
  const { benchmark: b, season } = found;
  const currency = moneyCurrency(season);
  const fmtMoney = f.moneyFmt(currency);
  // stagione aperta (anche se in alto ne è scelta un'altra) = dati del giorno; conclusa = archivio
  const ctx = await getGameContext();
  const current = season.status !== "finished";
  const shown = ctx.season?.id === season.id;
  const sessions = shown ? ctx.sessions : await getSessions(season.id);
  const upTo = current ? ctx.upTo : (sessions.at(-1)?.endDate ?? b.entryDate);
  const points = await getBenchmarkPoints(season, b.id, upTo, current);
  const last = points.at(-1);
  const symbols = b.items.map((i) => i.symbol);
  const db = await getDb();
  const [infos, priceRows, livePrices, fx] = await Promise.all([
    getStockInfos(symbols),
    last && symbols.length
      ? db.select().from(schema.prices).where(and(inArray(schema.prices.symbol, symbols), gte(schema.prices.date, b.entryDate), lte(schema.prices.date, last.date)))
      : Promise.resolve([]),
    last?.provisional ? getLivePrices(symbols) : Promise.resolve([]),
    // effetto cambio: valori nella valuta base (null senza)
    last ? loadFxContext(db, season, symbols, b.entryDate, last.date, last.provisional ? { date: last.date } : null) : Promise.resolve(null),
  ]);
  const priceAt = convertPriceAt(makePriceLookup([...priceRows, ...livePrices.map((p) => ({ symbol: p.symbol, date: p.date, close: p.price }))]), fx);
  const value = last?.value ?? b.startValue;
  const lines = b.items.map(toBaseHolding).map((h) => {
    const price = last ? (priceAt(h.symbol, last.date) ?? h.entryPrice) : h.entryPrice;
    const v = h.shares != null && price != null ? h.shares * price : (b.startValue * h.weight) / 100;
    return { ...h, price, value: v, ret: h.entryPrice && price ? price / h.entryPrice - 1 : 0 };
  });
  const total = lines.reduce((s, l) => s + l.value, 0) || 1;

  // storico per sessione: dalla chiusura del giorno d'ingresso alla fine (o all'ultimo giorno disponibile)
  const valueOn = (date: string) => (date === b.entryDate ? b.startValue : points.filter((p) => p.date <= date).at(-1)?.value);
  const history = sessions
    .filter((s) => s.entryDate >= b.entryDate && s.entryDate <= (last?.date ?? b.entryDate))
    .map((s) => {
      const start = valueOn(s.entryDate) ?? b.startValue;
      const endPoint = points.filter((p) => p.date >= s.startDate && p.date <= s.endDate).at(-1);
      return { number: s.number, closed: s.status === "closed", start, end: endPoint?.value ?? start, ret: endPoint ? endPoint.value / start - 1 : 0, date: endPoint?.date ?? null };
    });

  return (
    <div className="space-y-6">
      <section className="panel flex flex-col items-center gap-6 p-6 sm:flex-row">
        <BenchmarkBadge value={b.avatar} size={104} />
        <div className="text-center sm:text-left">
          <p className="kicker">
            {t("kicker", { kind: ["manual", "index", "13f"].includes(b.kind) ? tk(b.kind as BenchmarkKind) : b.kind, season: season.name })}
          </p>
          <h1 className="headline mt-1 text-4xl italic">{b.name}</h1>
          <p className="font-display font-light text-ivory/80">{b.source}</p>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            {t("intro", { date: fmtDate(b.entryDate) })}
          </p>
        </div>
        <div className="sm:ml-auto sm:text-right">
          <div className="font-mono font-semibold text-[11px] uppercase tracking-[0.1em] text-muted">{t("sinceStart")}</div>
          <div className={`num text-3xl font-semibold ${tone(value / season.initialCapital - 1)}`}>{fmtPct(value / season.initialCapital - 1)}</div>
          <div className="num text-ink">{fmtMoney(value)}</div>
          <div className="text-xs text-muted">{last ? (last.provisional ? t("provisional") : t("atClose", { date: fmtDate(last.date, true) })) : t("waiting")}</div>
        </div>
      </section>

      <section className="panel">
        <div className="band">
          <h2>{t("trend")}</h2>
        </div>
        <div className="p-4 sm:p-5">
          <ValueChart points={points.map((p) => ({ date: p.date, value: p.value, provisional: p.provisional }))} startValue={b.startValue} startDate={b.entryDate} currency={currency} />
        </div>
      </section>

      <section className="panel">
        <div className="band">
          <h2>{t("composition")}</h2>
        </div>
        <div className="p-4 sm:p-5">
          <p className="mb-4 text-sm text-muted">{t("compText")}</p>
          <div className="border border-line md:overflow-x-auto">
            <table className="data-table table-cards cards-3 md:min-w-[620px]">
              <thead>
                <tr>
                  <th>{t("colStock")}</th>
                  <th className="text-right">{t("colWeightStart")}</th>
                  <th className="text-right">{t("colWeightNow")}</th>
                  <th className="text-right">{t("colEntry")}</th>
                  <th className="text-right">{t("colLast")}</th>
                  <th className="text-right">{t("colChange")}</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => {
                  const info = infos.get(l.symbol);
                  return (
                    <tr key={l.symbol}>
                      <td data-wide>
                        <div className="flex items-center gap-3">
                          <StockLogo symbol={l.symbol} logoUrl={info?.logoUrl ?? null} size={30} />
                          <div className="min-w-0">
                            <div className="font-display font-semibold text-ivory">{l.symbol}</div>
                            <div className="truncate text-xs text-muted">{info?.name ?? l.symbol}</div>
                          </div>
                        </div>
                      </td>
                      <td data-label={t("colWeightStart")} className="num text-right text-ink">{f.fmtNumber(l.weight)}%</td>
                      <td data-label={t("colWeightNow")} className="num text-right text-muted">{f.fmtDecimal((100 * l.value) / total, 1).replace(/[.,]0$/, "")}%</td>
                      <td data-label={t("colEntry")} className="num text-right text-muted">{fmtPrice(l.entryPrice)}</td>
                      <td data-label={t("colLast")} className="num text-right text-ink">{fmtPrice(l.price)}</td>
                      <td data-label={t("colChange")} className={`num text-right font-semibold ${tone(l.ret)}`}>{fmtPct(l.ret)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {b.items.length > 1 && (
            <div className="mt-5">
              <CompositionDonuts items={b.items.map((i) => ({ symbol: i.symbol, weight: i.weight, sector: infos.get(i.symbol)?.sector ?? null }))} />
            </div>
          )}
        </div>
      </section>

      {history.length > 0 && (
        <section className="panel">
          <div className="band">
            <h2>{t("bySession")}</h2>
          </div>
          <div className="p-4 sm:p-5">
            <div className="border border-line md:overflow-x-auto">
              <table className="data-table table-cards cards-3">
                <thead>
                  <tr>
                    <th>{t("colRound")}</th>
                    <th className="text-right">{t("colStartValue")}</th>
                    <th className="text-right">{t("colValue")}</th>
                    <th className="text-right">{t("colReturn")}</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((h) => (
                    <tr key={h.number}>
                      <td data-wide className="font-display text-ivory">
                        {h.number}
                        {!h.closed && <span className="ml-2 text-xs text-muted">{t("running")}</span>}
                      </td>
                      <td data-label={t("colStartValue")} className="num text-right text-muted">{fmtMoney(h.start)}</td>
                      <td data-label={t("colValue")} className="num text-right text-ink">{fmtMoney(h.end)}</td>
                      <td data-label={t("colReturn")} className={`num text-right font-semibold ${tone(h.ret)}`}>{fmtPct(h.ret)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
      <p className="text-center">
        <Link href={`/classifiche${shown ? "" : `?stagione=${season.id}`}`} className="font-display text-sm text-gold hover:underline">
          {t("back")}
        </Link>
      </p>
    </div>
  );
}
