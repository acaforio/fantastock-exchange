import type { SessionReportData } from "@/lib/session-report-data";
import type { ReportLine, ReportSession } from "@/lib/session-report";
import { signOf } from "@/lib/format";
import { getFormat, getTranslations } from "@/i18n/server";
import { StockLogo } from "@/components/StockLogo";
import { CardIcon } from "@/components/CardIcon";
import type { CardType } from "@/lib/cards-catalog";

const tone = (v: number) => (signOf(v) > 0 ? "text-gain" : signOf(v) < 0 ? "text-loss" : "text-ink");
const arrow = (v: number) => (signOf(v) > 0 ? "▲ " : signOf(v) < 0 ? "▼ " : "");
const toneMoney = (v: number) => (Math.abs(v) < 0.5 ? "text-ink" : v > 0 ? "text-gain" : "text-loss");

/**
 * Report sessione per sessione di un giocatore (pagina del giocatore, sotto il Registro dei ribilanciamenti):
 * riepilogo della stagione, poi una riga apribile per sessione (aperta l'ultima) con ogni titolo e, dentro, il giorno per giorno.
 */
export async function SessionReport({
  data,
  owner = null,
  currency = "USD",
  fxBase = null,
}: {
  data: SessionReportData;
  owner?: string | null;
  currency?: "USD" | "EUR";
  fxBase?: "EUR" | "USD" | null;
}) {
  const [t, f] = await Promise.all([getTranslations("sessionReport"), getFormat()]);
  const money = f.moneyFmt(currency);
  const pct = (v: number) => `${arrow(v)}${f.fmtPct(Math.abs(v)).replace("+", "")}`;
  const signedMoney = (v: number) => (Math.abs(v) < 0.5 ? money(0) : `${v > 0 ? "+" : "−"}${money(Math.abs(v))}`);
  const day = (d: string) => f.fmtDate(d, true);
  const sessions = data.sessions;
  const first = sessions[0];
  const last = sessions.at(-1)!;
  const growth = 1 + last.cum;
  const live = sessions.find((s) => s.provisional);

  const Pct = ({ v, strong = false }: { v: number; strong?: boolean }) => (
    <span className={`whitespace-nowrap ${tone(v)} ${strong ? "font-semibold" : ""}`}>{pct(v)}</span>
  );
  const Money = ({ v }: { v: number }) => <span className={`whitespace-nowrap ${toneMoney(v)}`}>{signedMoney(v)}</span>;

  const changes = (s: ReportSession, prevNumber: number) => {
    const items: { key: string; name: string; text: string }[] = [
      ...s.removed.map((r) => ({ key: `out-${r.symbol}`, name: r.symbol, text: t("changeOut", { w: f.fmtNumber(r.weight) }) })),
      ...s.lines
        .filter((l) => l.isNew || l.weightBefore != null)
        .map((l) => ({
          key: `chg-${l.symbol}`,
          name: l.symbol,
          text: l.isNew ? t("changeNew", { w: f.fmtNumber(l.weight) }) : t("changeWeight", { from: f.fmtNumber(l.weightBefore!), to: f.fmtNumber(l.weight) }),
        })),
      ...(s.cashPctBefore != null ? [{ key: "cash", name: t("cashRow"), text: t("changeWeight", { from: f.fmtNumber(s.cashPctBefore), to: f.fmtNumber(s.cashPct) }) }] : []),
    ];
    if (!items.length) return <p className="text-sm text-ink/85">{t("same", { n: prevNumber })}</p>;
    return (
      <div>
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-amber">{t("changesTitle", { n: prevNumber })}</p>
        <ul className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {items.map((c) => (
            <li key={c.key}>
              <b className="font-display text-ivory">{c.name}</b> <span className="text-muted">{c.text}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  };

  const stockCell = (l: ReportLine) => {
    const info = data.stocks[l.symbol];
    return (
      <td data-wide>
        <div className="flex items-center gap-3">
          <StockLogo symbol={l.symbol} logoUrl={info?.logoUrl ?? null} size={26} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 font-display font-semibold text-ivory">
              {l.symbol}
              {l.isNew && <span className="bg-gold px-1 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-bg">{t("tagNew")}</span>}
              {l.cards.map((c) => (
                <CardIcon key={`card-${l.symbol}-${c}`} type={c as CardType} size={16} />
              ))}
            </div>
            {info?.name && <div className="truncate text-xs text-muted">{info.name}</div>}
            {l.soldOn && <div className="text-xs text-loss">{t("soldOn", { date: day(l.soldOn) })}</div>}
            {l.boughtOn && <div className="text-xs text-gain">{t("boughtOn", { date: day(l.boughtOn) })}</div>}
          </div>
        </div>
      </td>
    );
  };

  const price = (v: number | null, cur: string) =>
    v == null ? (
      "—"
    ) : (
      <span className="whitespace-nowrap">
        {f.fmtPrice(v)} <span className="text-[11px] text-muted">{cur}</span>
      </span>
    );

  const sessionTable = (s: ReportSession) => {
    const endLabel = s.provisional ? t("colV1Now") : t("colV1");
    const endShort = s.provisional ? t("v1NowShort") : t("v1Short"); // etichette sul telefono: una riga stretta
    return (
      <div className="md:overflow-x-auto">
        <table className="data-table table-cards cards-3 md:min-w-[960px]">
          <thead>
            <tr>
              <th>{t("colStock")}</th>
              <th className="text-right">{t("colWeight")}</th>
              <th className="text-right">{t("colEntry")}</th>
              <th className="text-right">{t("colLast")}</th>
              <th className="text-right">{t("colLocal")}</th>
              {fxBase && <th className="text-right">{t("colFx")}</th>}
              <th className="text-right">SSTD</th>
              <th className="text-right">{t("colV0")}</th>
              <th className="text-right">{endLabel}</th>
              <th className="text-right">{t("colGain")}</th>
              <th className="text-right">{t("colContrib")}</th>
            </tr>
          </thead>
          <tbody>
            {s.lines.map((l) => {
              const cur = data.stocks[l.symbol]?.currency ?? "";
              return (
                <tr key={`line-${s.number}-${l.symbol}-${l.boughtOn ?? ""}`}>
                  {stockCell(l)}
                  <td data-label={t("colWeight")} className="num text-right">
                    {f.fmtNumber(l.weight)}%
                  </td>
                  <td data-label={t("colEntry")} className="num text-right">
                    {price(l.entryLocal, cur)}
                  </td>
                  <td data-label={t("lastShort")} className="num text-right">
                    {price(l.lastLocal, cur)}
                  </td>
                  <td data-label={t("colLocal")} className="num text-right">
                    {l.localRet != null ? <Pct v={l.localRet} /> : "—"}
                  </td>
                  {fxBase && (
                    <td data-label={t("colFx")} className="num text-right">
                      {l.fxRet != null ? <Pct v={l.fxRet} /> : <span className="text-muted">—</span>}
                    </td>
                  )}
                  <td data-label="SSTD" className="num text-right">
                    <Pct v={l.ret} strong />
                  </td>
                  <td data-label={t("v0Short")} className="num whitespace-nowrap text-right">
                    {money(l.v0)}
                  </td>
                  <td data-label={endShort} className="num whitespace-nowrap text-right">
                    {money(l.v1)}
                  </td>
                  <td data-label={t("colGain")} className="num text-right">
                    <Money v={l.gain} />
                  </td>
                  <td data-label={t("colContrib")} className={`num whitespace-nowrap text-right font-semibold ${tone(l.contribution)}`}>
                    {f.fmtPoints(l.contribution)}
                  </td>
                </tr>
              );
            })}
            {s.cashPct > 0 && (
              <tr key={`cash-${s.number}`}>
                <td data-wide>
                  <div className="flex items-center gap-3">
                    <span className="flex h-[26px] w-[26px] shrink-0 items-center justify-center bg-ivory/10 text-sm">💵</span>
                    <div className="min-w-0">
                      <div className="font-display font-semibold text-ivory">{t("cashRow")}</div>
                      <div className="text-xs text-muted">{s.interest > 0 ? t("cashNote", { n: s.days.length }) : t("cashPending")}</div>
                    </div>
                  </div>
                </td>
                <td data-label={t("colWeight")} className="num text-right">
                  {f.fmtNumber(s.cashPct)}%
                </td>
                <td />
                <td />
                <td />
                {fxBase && <td />}
                <td data-label="SSTD" className="num text-right">
                  <Pct v={s.cash > 0 ? s.interest / s.cash : 0} strong />
                </td>
                <td data-label={t("v0Short")} className="num whitespace-nowrap text-right">
                  {money(s.cash)}
                </td>
                <td data-label={endShort} className="num whitespace-nowrap text-right">
                  {money(s.cash + s.interest)}
                </td>
                <td data-label={t("colGain")} className="num text-right">
                  <Money v={s.interest} />
                </td>
                <td data-label={t("colContrib")} className={`num whitespace-nowrap text-right font-semibold ${tone(s.interest / s.startValue)}`}>
                  {f.fmtPoints(s.interest / s.startValue)}
                </td>
              </tr>
            )}
            {s.cardsEffect !== 0 && (
              <tr key={`cards-${s.number}`}>
                <td data-wide>
                  <div className="min-w-0">
                    <div className="font-display font-semibold text-ivory">{t("cardsRow")}</div>
                    <div className="text-xs text-muted">{t("cardsNote")}</div>
                  </div>
                </td>
                <td />
                <td />
                <td />
                <td />
                {fxBase && <td />}
                <td />
                <td />
                <td />
                <td data-label={t("colGain")} className="num text-right">
                  <Money v={s.cardsEffect} />
                </td>
                <td data-label={t("colContrib")} className={`num whitespace-nowrap text-right font-semibold ${tone(s.cardsEffect / s.startValue)}`}>
                  {f.fmtPoints(s.cardsEffect / s.startValue)}
                </td>
              </tr>
            )}
            <tr key={`total-${s.number}`} className="bg-panel-2">
              <td data-wide className="font-display font-semibold text-ivory">
                {t("totalRow")}
              </td>
              <td />
              <td />
              <td />
              <td />
              {fxBase && <td />}
              <td data-label="SSTD" className="num text-right">
                <Pct v={s.ret} strong />
              </td>
              <td data-label={t("v0Short")} className="num whitespace-nowrap text-right">
                {money(s.startValue)}
              </td>
              <td data-label={endShort} className="num whitespace-nowrap text-right">
                {money(s.endValue)}
              </td>
              <td data-label={t("colGain")} className="num text-right">
                <Money v={s.endValue - s.startValue} />
              </td>
              <td data-label={t("colContrib")} className={`num whitespace-nowrap text-right font-semibold ${tone(s.ret)}`}>
                {f.fmtPoints(s.ret)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  };

  const dailyTable = (s: ReportSession) => (
    <details className="border border-line">
      <summary className="cursor-pointer px-3 py-2 font-mono text-xs text-cyan">{t("dailyTitle")}</summary>
      <div className="overflow-x-auto border-t border-line">
        <table className="data-table min-w-[480px]" aria-label={t("dailyAria", { n: s.number })}>
          <thead>
            <tr>
              <th>{t("colStock")}</th>
              {s.daily.map((d) => (
                <th key={`dh-${s.number}-${d.date}`} className="text-right">
                  {day(d.date)}
                  {d.provisional ? " 📸" : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.lines.map((l) => (
              <tr key={`d-${s.number}-${l.symbol}-${l.boughtOn ?? ""}`}>
                <td className="font-display font-semibold text-ivory">{l.symbol}</td>
                {l.daily.map((d, i) => (
                  <td key={`dc-${s.number}-${l.symbol}-${i}`} className="num text-right">
                    {d ? (
                      <>
                        <Pct v={d.ret} />
                        <div className="text-[11px]">
                          <Money v={d.gain} />
                        </div>
                      </>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="bg-panel-2">
              <td className="font-display font-semibold text-ivory">{t("totalRow")}</td>
              {s.daily.map((d) => (
                <td key={`dt-${s.number}-${d.date}`} className="num text-right">
                  <Pct v={d.ret} strong />
                  <div className="whitespace-nowrap text-[11px] text-muted">{money(d.value)}</div>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="px-3 py-2 text-xs text-muted">{t("dailyNote")}</p>
    </details>
  );

  return (
    <section className="panel" aria-label={t("title")}>
      <div className="band">
        <h2>{t("title")}</h2>
      </div>
      <div className="space-y-4 p-4">
        <p className="text-sm text-ink/85">
          {t.rich("intro", { who: owner ? t("whoOwner", { owner }) : t("whoMe"), b: (c) => <b className="text-ivory/80">{c}</b> })}
        </p>

        <div className="grid grid-cols-1 gap-4 border border-line p-3 sm:grid-cols-[minmax(0,auto)_minmax(0,1fr)] sm:items-end">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-amber">{t("seasonTotal")}</p>
            <p className={`num text-3xl font-semibold ${tone(growth - 1)}`} data-report-total>
              {pct(growth - 1)}
            </p>
            <p className="num text-sm text-ivory">
              {money(first.startValue)} → {money(last.endValue)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-amber">{t("chainLabel")}</p>
            <p className="num overflow-x-auto whitespace-nowrap text-sm text-ivory">
              {sessions.map((s) => f.fmtDecimal(1 + s.ret, 4)).join(" × ")} = {f.fmtDecimal(growth, 4)}
            </p>
          </div>
        </div>

        {live && data.takenAt && <p className="text-xs text-muted">{t("provisional", { n: live.number, when: f.fmtDateTimeRome(data.takenAt) })}</p>}

        <div className="space-y-3">
          {sessions.map((s, k) => (
            <details key={`s-${s.number}`} className="border border-line" open={s === last} data-report-session={s.number}>
              <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-x-4 gap-y-1 bg-panel-2 px-3 py-2">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-gold">
                  {t("sessionHeader", { n: s.number, from: day(s.startDate), to: day(s.endDate) })}
                  {s.provisional ? ` · ${t("racing")}` : ""}
                </span>
                <span className="num text-sm">
                  <Pct v={s.ret} strong /> <span className="text-muted">· {t("cumShort", { pct: pct(s.cum) })}</span>
                </span>
              </summary>
              <div className="space-y-3 p-3">
                <div className="grid grid-cols-2 gap-px border border-line bg-line md:grid-cols-4">
                  <div className="bg-panel px-3 py-2">
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-amber">{t("kpiStart")}</p>
                    <p className="num whitespace-nowrap text-ivory">{money(s.startValue)}</p>
                    <p className="text-[11px] text-muted">{t("closeOf", { date: day(s.entryDate) })}</p>
                  </div>
                  <div className="bg-panel px-3 py-2">
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-amber">{s.provisional ? t("kpiNow") : t("kpiEnd")}</p>
                    <p className="num whitespace-nowrap text-ivory">{money(s.endValue)}</p>
                    <p className="text-[11px] text-muted">{s.provisional ? t("provisionalShort") : day(s.days.at(-1)!)}</p>
                  </div>
                  <div className="bg-panel px-3 py-2">
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-amber">{t("kpiReturn")}</p>
                    <p className="num">
                      <Pct v={s.ret} strong />
                    </p>
                    <p className="num text-[11px]">
                      <Money v={s.endValue - s.startValue} />
                    </p>
                  </div>
                  <div className="bg-panel px-3 py-2">
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-amber">{t("seasonTotal")}</p>
                    <p className="num">
                      <Pct v={s.cum} strong />
                    </p>
                    <p className="text-[11px] text-muted">{t("afterN", { n: s.number })}</p>
                  </div>
                </div>

                {s.status === "penalty" ? (
                  <p className="text-sm text-ink/85">{t("penalty", { pct: f.fmtNumber(data.penaltyPct) })}</p>
                ) : s.copied ? (
                  <p className="text-sm text-ink/85">{t("copied", { n: s.number - 1 })}</p>
                ) : k === 0 ? (
                  <p className="text-sm text-ink/85">{t("firstPortfolio", { date: day(s.entryDate) })}</p>
                ) : (
                  changes(s, sessions[k - 1]?.number ?? s.number - 1)
                )}

                {s.lines.length > 0 && sessionTable(s)}
                {s.lines.length > 0 && dailyTable(s)}
              </div>
            </details>
          ))}
        </div>

        <p className="text-xs text-muted">
          {t.rich("footer", {
            fx: fxBase ? t("footerFx", { cur: fxBase === "EUR" ? t("euro") : t("dollars") }) : "",
            b: (c) => <b className="text-ivory/80">{c}</b>,
          })}
        </p>
      </div>
    </section>
  );
}
