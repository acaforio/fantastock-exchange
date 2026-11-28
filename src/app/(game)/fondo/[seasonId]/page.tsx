import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getGameContext, getSeasonContext, sessionStarted } from "@/lib/game-context";
import { getSeasonById } from "@/lib/archive";
import { getSessionSeries } from "@/lib/standings";
import { getLiveInfo } from "@/lib/live";
import { getStockInfos } from "@/lib/stocks";
import { fundHref, fundName, fundRowsAt, fundSessionFromSeries, getFundComposition, getFundSeason, type FundCurrent } from "@/lib/fund";
import { getFormat, getLocale, getTranslations } from "@/i18n/server";
import { moneyCurrency } from "@/lib/fx";
import { FundSeal } from "@/components/FundPanel";
import { FundCompositionTable } from "@/components/FundCompositionTable";
import { ValueChart } from "@/components/charts/ValueChart";
import { CompositionDonuts } from "@/components/charts/CompositionDonuts";

const tone = (v: number) => (v > 0 ? "text-gain" : v < 0 ? "text-loss" : "text-ink");

/** Fondo della stagione: tutti i portafogli in gara messi insieme, senza carte (fuori gara, solo performance) */
export default async function FundPage(props: PageProps<"/fondo/[seasonId]">) {
  await requireUser();
  const [{ seasonId }, t, f, locale] = await Promise.all([props.params, getTranslations("fundPage"), getFormat(), getLocale()]);
  const { fmtDate, fmtPct } = f;
  const sp = await props.searchParams;
  const season = await getSeasonById(Number(seasonId));
  if (!season) notFound();
  // Take Profit Arena: niente Fondo di tutti (rivelerebbe i portafogli degli altri clan), ci sono i Fondi dei Clan
  if (season.mode === "arena") {
    return (
      <section className="panel p-8 text-center">
        <h1 className="headline text-3xl">{t("arenaTitle")}</h1>
        <p className="mt-2 text-muted">{t("arenaText")}</p>
        <Link href={`/classifiche?stagione=${season.id}`} className="btn-primary mt-4">
          {t("arenaLink")}
        </Link>
      </section>
    );
  }
  const currency = moneyCurrency(season);
  const fmtMoney = f.moneyFmt(currency);
  // stagione dell'indirizzo (anche diversa da quella scelta in alto): aperta = dati del giorno, conclusa = archivio
  const [ctx, shown] = await Promise.all([getSeasonContext(season), getGameContext()]);
  const isCurrent = season.status !== "finished";
  const sessions = ctx.sessions;
  const upTo = isCurrent ? ctx.upTo : (sessions.at(-1)?.endDate ?? season.startDate);
  // solo le sessioni partite: prima del 1° giorno di gara le scelte degli altri restano segrete
  const started = sessions.filter((s) => s.status !== "upcoming" && (!isCurrent || sessionStarted(s, ctx.today)));
  const chosen = started.find((s) => String(s.number) === sp.sessione) ?? started.at(-1) ?? null;
  const name = fundName(season, locale);
  const back = `/classifiche${shown.season?.id === season.id ? "" : `?stagione=${season.id}`}`;

  if (!chosen) {
    return (
      <section className="panel p-8 text-center">
        <div className="flex justify-center">
          <FundSeal size={72} />
        </div>
        <h1 className="headline mt-3 text-3xl">{name}</h1>
        <p className="mt-2 text-muted">{t("notYet")}</p>
      </section>
    );
  }

  const liveInfo = isCurrent ? await getLiveInfo(season.id) : null;
  const current = isCurrent ? ctx.racing : null;
  const [series, lines] = await Promise.all([getSessionSeries(chosen, upTo, liveInfo), getFundComposition(chosen.id, season.initialCapital)]);
  const fund = fundSessionFromSeries(series.portfolios, series.snaps, season.initialCapital, series.liveDate);
  const last = fund.points.at(-1);

  // sessione in corso (per la performance di stagione): quella scelta oppure da leggere
  let currentFund: FundCurrent | null = null;
  if (current) {
    const cur = current.id === chosen.id ? fund : await getSessionSeries(current, upTo, liveInfo).then((s) => fundSessionFromSeries(s.portfolios, s.snaps, season.initialCapital, s.liveDate));
    if (cur.members) currentFund = { sessionId: current.id, number: current.number, start: cur.start, value: cur.points.at(-1)?.value ?? cur.start, members: cur.members };
  }

  const symbols = lines.map((l) => l.symbol);
  const [summary, infos, rows] = await Promise.all([
    getFundSeason(season, sessions, currentFund),
    getStockInfos(symbols),
    fundRowsAt(season, chosen.entryDate, lines, last ?? null),
  ]);
  // liquidità remunerata dei giocatori: la parte dei capitali non investita in azioni (sotto il mezzo centesimo = niente)
  const cashLeft = fund.start - lines.reduce((s, l) => s + l.invested, 0);
  const cash = cashLeft >= 0.005 ? cashLeft : 0;
  const cashPct = fund.start > 0 ? (100 * cash) / fund.start : 0;
  const total = rows.reduce((s, r) => s + r.value, cash) || 1;

  return (
    <div className="space-y-6">
      <section className="flex flex-col items-center gap-6 border border-gold bg-tint-warn p-6 outline outline-1 outline-offset-2 outline-gold/40 sm:flex-row">
        <FundSeal size={96} />
        <div className="text-center sm:text-left">
          <p className="kicker">{t("kicker", { season: season.name })}</p>
          <h1 className="headline mt-1 text-4xl">{name}</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            {t("intro")}
          </p>
        </div>
        {summary && (
          <div className="sm:ml-auto sm:text-right">
            <div className="font-mono font-semibold text-[11px] uppercase tracking-[0.1em] text-muted">{t("sinceStart")}</div>
            <div className={`num text-3xl font-semibold ${tone(summary.cumReturn)}`}>{fmtPct(summary.cumReturn)}</div>
            <div className="num text-ink">{fmtMoney(summary.value)}</div>
            <div className="text-xs text-muted">{t("startCapital", { amount: fmtMoney(summary.startCapital) })}</div>
          </div>
        )}
      </section>

      {started.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-mono font-semibold text-[11px] uppercase tracking-[0.1em] text-muted">{t("roundLabel")}</span>
          {started.map((s) => (
            <Link
              key={s.id}
              href={fundHref(season, s.number)}
              className={`rounded-md px-2.5 py-1 font-display text-sm ${s.id === chosen.id ? "bg-gold text-bg" : "bg-panel-2 text-ink hover:bg-line"}`}
            >
              {s.number}
              {s.id === current?.id && " ●"}
            </Link>
          ))}
        </div>
      )}

      <section className="panel">
        <div className="band">
          <h2>{t("roundTitle", { n: chosen.number })}</h2>
          <div className="band-extra">
            <span className="text-sm text-muted">
            {t("members", { count: fund.members, from: fmtDate(chosen.startDate, true), to: fmtDate(chosen.endDate, true) })}
            </span>
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {[
              [t("kpiPerf"), last ? <span className={tone(last.cumReturn)}>{fmtPct(last.cumReturn)}</span> : "—"],
              [t("kpiValue"), last ? fmtMoney(last.value) : fmtMoney(fund.start)],
              [t("kpiStart"), fmtMoney(fund.start)],
            ].map(([k, v]) => (
              <div key={String(k)} className="rounded-lg border border-line bg-bg/50 p-3">
                <div className="font-mono font-semibold text-[10px] uppercase tracking-[0.1em] text-muted">{k}</div>
                <div className="num mt-1 text-xl font-semibold text-ivory">{v}</div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">
            {last ? (last.provisional ? t("provisional") : t("atClose", { date: fmtDate(last.date, true) })) : t("waiting")}
          </p>
          <div className="mt-4">
            <ValueChart points={fund.points.map((p) => ({ date: p.date, value: p.value, provisional: p.provisional }))} startValue={fund.start} startDate={chosen.entryDate} currency={currency} />
          </div>
        </div>
      </section>

      {rows.length > 0 && (
        <section className="panel">
          <div className="band">
            <h2>{t("composition")}</h2>
          </div>
          <div className="p-4 sm:p-5">
            <p className="mb-4 text-sm text-muted">
              {t("compText", { how: season.fxEnabled ? t("howFx", { cur: currency === "EUR" ? t("euro") : t("dollars") }) : t("howLocal") })}
            </p>
            <CompositionDonuts items={rows.map((r) => ({ symbol: r.symbol, weight: r.weight, sector: infos.get(r.symbol)?.sector ?? null }))} cashPct={cashPct} />
            <div className="-mx-4 border-y border-line sm:mx-0 sm:border-x md:overflow-x-auto">
              <FundCompositionTable rows={rows} infos={infos} start={fund.start} total={total} cash={cash} currency={currency} />
            </div>
          </div>
        </section>
      )}

      {summary && (
        <section className="panel">
          <div className="band">
            <h2>{t("bySession")}</h2>
          </div>
          <div className="p-4 sm:p-5">
            <p className="mb-3 text-sm text-muted">{t("bySessionText")}</p>
            <div className="border border-line md:overflow-x-auto">
              <table className="data-table table-cards cards-3">
                <thead>
                  <tr>
                    <th>{t("colRound")}</th>
                    <th className="text-right">{t("colPortfolios")}</th>
                    <th className="text-right">{t("colStartCap")}</th>
                    <th className="text-right">{t("colValue")}</th>
                    <th className="text-right">{t("colReturn")}</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.sessions.map((s) => (
                    <tr key={s.number}>
                      <td data-wide className="font-display text-ivory">
                        {s.number}
                        {!s.closed && <span className="ml-2 text-xs text-muted">{t("running")}</span>}
                      </td>
                      <td data-label={t("colPortfolios")} className="num text-right text-muted">{s.members}</td>
                      <td data-label={t("colStartCap")} className="num text-right text-muted">{fmtMoney(s.start)}</td>
                      <td data-label={t("colValue")} className="num text-right text-ink">{fmtMoney(s.end)}</td>
                      <td data-label={t("colReturn")} className={`num text-right font-semibold ${tone(s.ret)}`}>{fmtPct(s.ret)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      <p className="text-center">
        <Link href={back} className="font-display text-sm text-gold hover:underline">
          {t("back")}
        </Link>
      </p>
    </div>
  );
}
