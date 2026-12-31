import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { and, gte, inArray, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getGameContext } from "@/lib/game-context";
import { getSessions } from "@/lib/season";
import { getBenchmarkLegs, getBenchmarkPoints, getFactorIssues, getSeasonBenchmark } from "@/lib/benchmark-standings";
import { isFactorKey } from "@/lib/factor-catalog";
import { renderText } from "@/lib/notice-text";
import { getLivePrices } from "@/lib/live";
import { getStockInfos } from "@/lib/stocks";
import { makePriceLookup } from "@/lib/scoring";
import { getFormat, getLocale, getTranslations } from "@/i18n/server";
import { convertPriceAt, moneyCurrency, toBaseHolding } from "@/lib/fx";
import { loadFxContext } from "@/lib/engine/fx-context";
import type { BenchmarkKind } from "@/lib/benchmarks";
import { BenchmarkBadge } from "@/components/BenchmarkBadge";
import { FactorIssuesNote } from "@/components/FactorIssuesNote";
import { FactorProfileText, factorNote } from "@/components/guide/FactorProfiles";
import { StockLogo } from "@/components/StockLogo";
import { ValueChart } from "@/components/charts/ValueChart";
import { CompositionDonuts } from "@/components/charts/CompositionDonuts";

const tone = (v: number) => (v > 0 ? "text-gain" : v < 0 ? "text-loss" : "text-ink");

/** Benchmark di una stagione: composizione (sempre visibile), andamento e storico per sessione */
export default async function BenchmarkPage(props: PageProps<"/benchmark/[id]">) {
  await requireUser();
  const [{ id }, { sessione }, t, tk, tf, f, locale] = await Promise.all([
    props.params,
    props.searchParams,
    getTranslations("benchmarkPage"),
    getTranslations("benchmarkKind"),
    getTranslations("factorTeam"),
    getFormat(),
    getLocale(),
  ]);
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
  const factor = isFactorKey(b.factorKey) ? b.factorKey : null;
  const [points, legs, issues] = await Promise.all([getBenchmarkPoints(season, b.id, upTo, current), getBenchmarkLegs(b.id), factor ? getFactorIssues(season, sessions) : []]);
  const last = points.at(-1);
  // una tappa per sessione comprata: si mostra quella scelta (?sessione=N) o l'ultima. Senza tappe (stagioni di prima) l'unico acquisto
  const numberOf = (sessionId: number) => sessions.find((s) => s.id === sessionId)?.number ?? 0;
  const asked = legs.findIndex((l) => String(numberOf(l.sessionId)) === sessione);
  const at = asked >= 0 ? asked : legs.length - 1;
  const leg = legs[at] ?? null;
  const next = legs[at + 1] ?? null; // la tappa dopo: quella mostrata è finita alla sua chiusura d'acquisto
  const held = leg ?? b;
  const lastDate = next?.entryDate ?? (last && last.date > held.entryDate ? last.date : null);
  const symbols = held.items.map((i) => i.symbol);
  const moved = legs.flatMap((l) => (l.moves ? [...l.moves.sells, ...l.moves.buys].map((m) => m.symbol) : []));
  const db = await getDb();
  const [infos, priceRows, livePrices, fx] = await Promise.all([
    getStockInfos([...new Set([...symbols, ...moved])]),
    lastDate && symbols.length
      ? db.select().from(schema.prices).where(and(inArray(schema.prices.symbol, symbols), gte(schema.prices.date, held.entryDate), lte(schema.prices.date, lastDate)))
      : Promise.resolve([]),
    last?.provisional && !next ? getLivePrices(symbols) : Promise.resolve([]),
    // effetto cambio: valori nella valuta base (null senza)
    lastDate ? loadFxContext(db, season, symbols, held.entryDate, lastDate, last?.provisional && !next ? { date: lastDate } : null) : Promise.resolve(null),
  ]);
  const priceAt = convertPriceAt(makePriceLookup([...priceRows, ...livePrices.map((p) => ({ symbol: p.symbol, date: p.date, close: p.price }))]), fx);
  const value = last?.value ?? b.startValue;
  const priced = held.items.map(toBaseHolding).map((h) => {
    const price = lastDate ? (priceAt(h.symbol, lastDate) ?? h.entryPrice) : h.entryPrice;
    const v = h.shares != null && price != null ? h.shares * price : (held.startValue * h.weight) / 100;
    return { ...h, price, value: v, ret: h.entryPrice && price ? price / h.entryPrice - 1 : 0 };
  });
  const total = priced.reduce((s, l) => s + l.value, 0) || 1;
  // sessione passata con uno split arrivato dopo: i prezzi salvati non sono più confrontabili, meglio nessun numero che uno sbagliato
  const comparable = !next || Math.abs(total - next.startValue) <= next.startValue * 0.001;
  const lines = priced.map((l) => ({ ...l, now: comparable ? (100 * l.value) / total : null, price: comparable ? l.price : null, ret: comparable ? l.ret : null }));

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
            {t("kicker", { kind: factor ? "Factor Team" : ["manual", "index", "13f"].includes(b.kind) ? tk(b.kind as BenchmarkKind) : b.kind, season: season.name })}
          </p>
          <h1 className="headline mt-1 text-4xl italic">{b.name}</h1>
          {!factor && <p className="font-display font-light text-ivory/80">{b.source}</p>}
          <p className="mt-2 max-w-2xl text-sm text-muted">
            {factor ? tf(season.factorTeam === "rebalance" ? "introRebalance" : "introHold") : t("intro", { date: fmtDate(b.entryDate) })}
          </p>
        </div>
        <div className="sm:ml-auto sm:text-right">
          <div className="font-mono font-semibold text-[11px] uppercase tracking-[0.1em] text-muted">{issues.some((i) => i.id === b.id) ? tf("sinceEntry") : t("sinceStart")}</div>
          <div className={`num text-3xl font-semibold ${tone(value / season.initialCapital - 1)}`}>{fmtPct(value / season.initialCapital - 1)}</div>
          <div className="num text-ink">{fmtMoney(value)}</div>
          <div className="text-xs text-muted">{last ? (last.provisional ? t("provisional") : t("atClose", { date: fmtDate(last.date, true) })) : t("waiting")}</div>
        </div>
      </section>

      <FactorIssuesNote issues={issues.filter((i) => i.id === b.id)} seasonId={season.id} capital={fmtMoney(season.initialCapital)} />

      {factor && (
        <section className="panel" aria-label={tf("profile")}>
          <div className="band">
            <h2>{tf("profile")}</h2>
          </div>
          <div className="p-4 sm:p-5">
            <FactorProfileText factor={factor} locale={locale} />
            <p className="mt-4 text-sm text-muted">{factorNote(locale)}</p>
          </div>
        </section>
      )}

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
          {legs.length > 1 && (
            <nav className="mb-4 flex flex-wrap items-center gap-1.5" aria-label={t("roundsAria")}>
              <span className="mr-1 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-amber">{t("colRound")}</span>
              {legs.map((l) => (
                <Link
                  key={l.id}
                  href={`/benchmark/${b.id}?sessione=${numberOf(l.sessionId)}`}
                  scroll={false}
                  aria-current={l.id === leg?.id ? "page" : undefined}
                  className={`grid min-h-8 min-w-8 place-items-center border px-2 font-mono text-sm ${l.id === leg?.id ? "border-gold bg-gold text-bg" : "border-line bg-panel text-ink hover:border-gold"}`}
                >
                  {numberOf(l.sessionId)}
                </Link>
              ))}
            </nav>
          )}
          <p className="mb-4 text-sm text-muted">
            {leg ? t("compTextRound", { n: numberOf(leg.sessionId), date: fmtDate(leg.entryDate) }) : t("compText")}
            {!comparable && ` ${t("splitNote")}`}
          </p>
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
                      <td data-label={t("colWeightStart")} className="num text-right text-ink">{f.fmtDecimal(l.weight, 2).replace(/[.,]?0+$/, "")}%</td>
                      <td data-label={t("colWeightNow")} className="num text-right text-muted">{l.now == null ? "—" : `${f.fmtDecimal(l.now, 1).replace(/[.,]0$/, "")}%`}</td>
                      <td data-label={t("colEntry")} className="num text-right text-muted">{fmtPrice(l.entryPrice)}</td>
                      <td data-label={t("colLast")} className="num text-right text-ink">{fmtPrice(l.price)}</td>
                      <td data-label={t("colChange")} className={`num text-right font-semibold ${tone(l.ret ?? 0)}`}>{l.ret == null ? "—" : fmtPct(l.ret)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {held.items.length > 1 && (
            <div className="mt-5">
              <CompositionDonuts items={held.items.map((i) => ({ symbol: i.symbol, weight: i.weight, sector: infos.get(i.symbol)?.sector ?? null }))} />
            </div>
          )}
        </div>
      </section>

      {factor && legs.length > 0 && (
        <section className="panel" aria-label={tf("log")}>
          <div className="band">
            <h2>{tf("log")}</h2>
          </div>
          <div className="divide-y divide-row">
            {[...legs].reverse().map((l, i) => (
              <details key={l.id} open={i === 0} className="group" data-factor-log={numberOf(l.sessionId)}>
                <summary className="flex cursor-pointer list-none flex-wrap items-baseline gap-x-3 px-4 py-3 hover:bg-panel-2 sm:px-5">
                  <span className="font-mono text-gold" aria-hidden>
                    <span className="group-open:hidden">＋</span>
                    <span className="hidden group-open:inline">−</span>
                  </span>
                  <span className="font-display font-semibold text-ivory">{tf("logRound", { n: numberOf(l.sessionId) })}</span>
                  <span className="text-sm text-muted">{fmtDate(l.entryDate, true)}</span>
                </summary>
                <div className="px-4 pb-4 text-sm sm:px-5">
                  {l.origin !== "plan" || !l.moves || l.moves.buys.length + l.moves.sells.length === 0 ? (
                    <p className="text-muted">{tf(l.origin === "reset" ? "logReset" : l.origin === "drift" ? "logHold" : "logSame")}</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {[...l.moves.sells.map((m) => ({ ...m, out: true })), ...l.moves.buys.map((m) => ({ ...m, out: false }))].map((m) => (
                        <li key={`${m.out ? "u" : "e"}-${m.symbol}`} className="flex flex-wrap gap-x-2">
                          <span className={`w-14 shrink-0 font-semibold ${m.out ? "text-loss" : "text-gain"}`}>{tf(m.out ? "exits" : "enters")}</span>
                          <span className="text-ivory">
                            {infos.get(m.symbol)?.name ?? m.symbol} <span className="text-muted">{m.symbol}</span>
                          </span>
                          <span className="text-muted">{renderText(locale, m.reason)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </details>
            ))}
          </div>
        </section>
      )}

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
