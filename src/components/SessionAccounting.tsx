import Link from "@/components/Link";
import { signOf } from "@/lib/format";
import { getFormat, getLocale, getTranslations } from "@/i18n/server";
import { cardMarkLabel } from "@/lib/card-texts";
import type { SessionRow } from "@/lib/standings";
import { CardIcon } from "./CardIcon";

const tone = (v: number) => (signOf(v) > 0 ? "text-gain" : signOf(v) < 0 ? "text-loss" : "text-muted");

type Daily = { date: string; nickname: string; dailyReturn: number; amount: number };

/** Contabilità di una sessione: performance prima/dopo le carte, premi di posizione e Toro del giorno */
export async function SessionAccounting({
  rows,
  daily,
  closed,
  meId,
  currency = "USD",
}: {
  rows: SessionRow[];
  daily: Daily[];
  closed: boolean;
  meId: number;
  currency?: "USD" | "EUR";
}) {
  const [t, tc, f, locale] = await Promise.all([getTranslations("accounting"), getTranslations("common"), getFormat(), getLocale()]);
  const { fmtDate, fmtPct } = f;
  const fmtMoney = f.moneyFmt(currency);
  const moves = rows.flatMap((r) => r.cards.map((c) => ({ ...c, label: cardMarkLabel(c, locale), player: r.nickname })));
  const totals = rows.reduce((t, r) => ({ rank: t.rank + r.reward, daily: t.daily + r.dailyReward }), { rank: 0, daily: 0 });
  const byDate = [...new Set(daily.map((d) => d.date))].sort();

  return (
    <section className="panel">
      <div className="band">
        <h2>{t("title")}</h2>
      </div>
      <div className="p-4">
      <p className="mb-4 text-sm text-muted">
        {t("intro", { end: closed ? t("introClosed") : t("introOpen") })}
      </p>

      <div className="border border-line md:overflow-x-auto">
        <table className="data-table table-cards cards-3 md:min-w-[760px]">
          <thead>
            <tr>
              <th>{t("colPos")}</th>
              <th>{t("colPlayer")}</th>
              <th className="text-right">{t("colNoCards")}</th>
              <th className="text-right">{t("colCardEffect")}</th>
              <th className="text-right">{t("colFinal")}</th>
              <th className="text-right">{t("colPlacement")}</th>
              <th className="text-right">{t("colBull")}</th>
              <th className="text-right">{t("colTotal")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.userId} data-me={r.userId === meId ? "" : undefined}>
                <td className="num font-semibold text-ivory">{tc("ordinal", { n: r.rank })}</td>
                <td className="max-md:col-span-2">
                  <Link href={`/giocatore/${encodeURIComponent(r.nickname)}`} className="font-semibold text-ivory hover:underline">
                    {r.nickname}
                  </Link>
                  {r.cards.map((c, i) => (
                    <span key={i} className={c.blocked ? "opacity-40" : ""}>
                      {" "}
                      <CardIcon type={c.type} size={16} title={cardMarkLabel(c, locale)} />
                    </span>
                  ))}
                  {r.status === "penalty" && <span className="ml-2 text-xs text-loss">{t("penalty")}</span>}
                </td>
                <td data-label={t("colNoCards")} className={`num text-right ${tone(r.rawCumReturn)}`}>{fmtPct(r.rawCumReturn)}</td>
                <td data-label={t("colCardEffect")} className={`num text-right ${tone(r.cardEffect)}`}>{Math.abs(r.cardEffect) > 1e-9 ? fmtPct(r.cardEffect) : "—"}</td>
                <td data-label={t("colFinal")} className={`num text-right font-semibold ${tone(r.cumReturn)}`}>{fmtPct(r.cumReturn)}</td>
                <td data-label={t("colPlacement")} className="num text-right text-gold">{r.reward > 0 ? fmtMoney(r.reward) : "—"}</td>
                <td data-label={t("colBull")} className="num text-right text-gold">{r.dailyReward > 0 ? `${fmtMoney(r.dailyReward)} (${r.dailyWins}×)` : "—"}</td>
                <td data-label={t("colTotal")} className="num text-right font-semibold text-gold-bright">{r.reward + r.dailyReward > 0 ? fmtMoney(r.reward + r.dailyReward) : "—"}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="max-md:block">
            <tr className="bg-panel-2 text-xs uppercase tracking-[0.08em] text-muted max-md:grid max-md:grid-cols-3 max-md:gap-2 max-md:p-3">
              <td className="max-md:col-span-3" colSpan={5}>
                {t("distributed")}
              </td>
              <td className="num text-right text-gold max-md:text-left">{fmtMoney(totals.rank)}</td>
              <td className="num text-right text-gold max-md:text-left">{fmtMoney(totals.daily)}</td>
              <td className="num text-right text-gold-bright max-md:text-left">{fmtMoney(totals.rank + totals.daily)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div>
          <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-amber">{t("moves")}</h3>
          {moves.length === 0 ? (
            <p className="mt-2 text-sm text-muted">{t("noMoves")}</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {moves.map((m, i) => (
                <li key={i} className="flex items-center gap-2 border border-line bg-bg px-3 py-2 text-sm">
                  <CardIcon type={m.type} size={20} />
                  <span className="flex-1">
                    <b className="text-ivory">{m.player}</b> · {m.label}
                  </span>
                  <span className={`num ${m.effect != null ? tone(m.effect) : "text-muted"}`}>{m.blocked ? t("blocked") : m.effect != null ? fmtPct(m.effect) : "—"}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-muted">{t("effectNote")}</p>
        </div>
        <div>
          <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-amber">{t("bull")}</h3>
          {byDate.length === 0 ? (
            <p className="mt-2 text-sm text-muted">{t("noDays")}</p>
          ) : (
            <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
              {byDate.map((d) => {
                const w = daily.filter((x) => x.date === d);
                return (
                  <li key={d} className="border border-line bg-bg px-3 py-2 text-sm">
                    <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted">{fmtDate(d, true)}</div>
                    <div className="text-ivory">
                      {w.map((x) => x.nickname).join(", ")} <span className="num text-gain">{fmtPct(w[0].dailyReturn)}</span>
                    </div>
                    <div className="num text-xs text-gold">{fmtMoney(w[0].amount)}{w.length > 1 ? t("each") : ""}</div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
      </div>
    </section>
  );
}
