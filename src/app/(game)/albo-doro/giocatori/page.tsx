import Link from "@/components/Link";
import { requireUser } from "@/lib/auth";
import { getPlayerStats, type PlayerStatsRow } from "@/lib/player-stats-data";
import { getFormat, getTranslations } from "@/i18n/server";
import { Avatar } from "@/components/Avatar";
import { HallTabs } from "@/components/HallTabs";

const tone = (v: number | null) => (v == null ? "text-muted" : v > 0 ? "text-gain" : v < 0 ? "text-loss" : "text-ink");

// etichetta e spiegazione di ogni colonna nel dizionario: careerStats.cols.<id>.label / .title
type Col = { id: string; value: (r: PlayerStatsRow) => number | null; asc?: boolean };

// colonne ordinabili (?ordine=id); per piazzamento medio, volatilità e perdita massima vince il valore più basso/meno negativo
const COLS: Col[] = [
  { id: "titoli", value: (r) => r.championReward + r.championPerformance + r.arenaChampion },
  { id: "arena", value: (r) => r.arenaWins },
  { id: "stagioni", value: (r) => r.seasons },
  { id: "sessioni", value: (r) => r.sessions },
  { id: "vittorie", value: (r) => r.wins },
  { id: "podi", value: (r) => r.podiums },
  { id: "piazzamento", value: (r) => r.avgRankShare, asc: true },
  { id: "miglior", value: (r) => r.bestRank, asc: true },
  { id: "premi", value: (r) => Object.values(r.rewards).reduce((a, b) => a + b, 0) },
  { id: "tori", value: (r) => r.dailyWins },
  { id: "media", value: (r) => r.avgSessionReturn },
  { id: "sessmax", value: (r) => r.bestSession?.returnPct ?? null },
  { id: "sessmin", value: (r) => r.worstSession?.returnPct ?? null },
  { id: "giornomax", value: (r) => r.bestDay?.dailyReturn ?? null },
  { id: "giornomin", value: (r) => r.worstDay?.dailyReturn ?? null },
  { id: "fondo", value: (r) => (r.fundSessions ? r.beatFund / r.fundSessions : null) },
  { id: "volatilita", value: (r) => r.volatility, asc: true },
  { id: "drawdown", value: (r) => r.maxDrawdown },
];

/** Albo d'oro → Players: statistiche di carriera (solo sessioni chiuse delle stagioni vere) */
export default async function PlayersPage(props: PageProps<"/albo-doro/giocatori">) {
  const user = await requireUser();
  const [sp, all, t, tc, f] = await Promise.all([props.searchParams, getPlayerStats(), getTranslations("careerStats"), getTranslations("common"), getFormat()]);
  const { fmtDate, fmtMoney, fmtPct } = f;
  const pctOrDash = (v: number | null, d = 2) => (v == null ? "—" : fmtPct(v, d));
  const label = (id: string) => t(`cols.${id}.label` as "cols.titoli.label");
  const tip = (id: string) => t(`cols.${id}.title` as "cols.titoli.title");
  const ht = await getTranslations("hall");
  const col = COLS.find((c) => c.id === sp.ordine) ?? COLS[0];
  // prima chi ha giocato; a parità di colonna, più sessioni giocate
  const rows = [...all].sort((a, b) => {
    if (!!a.sessions !== !!b.sessions) return a.sessions ? -1 : 1;
    const va = col.value(a);
    const vb = col.value(b);
    if (va == null || vb == null) return va == null ? (vb == null ? 0 : 1) : -1;
    return (col.asc ? va - vb : vb - va) || b.wins - a.wins || b.podiums - a.podiums || (b.avgSessionReturn ?? -1) - (a.avgSessionReturn ?? -1);
  });

  return (
    <div className="space-y-6">
      <section className="panel p-8 text-center">
        <p className="kicker">{ht("kicker")}</p>
        <h1 className="headline mt-1 text-4xl">{t("title")}</h1>
        <p className="mx-auto mt-2 max-w-2xl text-muted">{t("intro")}</p>
        <div className="mt-4">
          <HallTabs current="players" />
        </div>
      </section>

      <section className="panel">
        {/* tabella larga e ordinabile: sul telefono scorre dentro il riquadro (tante colonne da confrontare) */}
        <div className="overflow-x-auto">
          <table className="data-table min-w-[1100px]" aria-label={t("tableAria")}>
            <thead>
              <tr>
                <th className="px-3 py-2 text-left">{t("colPlayer")}</th>
                {COLS.map((c) => (
                  <th key={c.id} className="px-2 py-2 text-right" title={tip(c.id)}>
                    <Link href={`/albo-doro/giocatori?ordine=${c.id}`} className={c.id === col.id ? "text-gold-bright" : "hover:text-ivory"}>
                      {label(c.id)}
                      {c.id === col.id ? " ▾" : ""}
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={`p-${r.userId}`} className={r.userId === user.id ? "bg-gold/10" : ""}>
                  <td className="px-3 py-2">
                    <Link href={`/giocatore/${encodeURIComponent(r.nickname)}`} className="flex items-center gap-2 font-display font-semibold text-ivory hover:underline">
                      <Avatar value={r.avatar} size={30} />
                      {r.nickname}
                    </Link>
                  </td>
                  <td className="num px-2 text-right">
                    {r.championReward || r.championPerformance || r.arenaChampion
                      ? `${"🏆".repeat(r.championReward)}${"📈".repeat(r.championPerformance)}${"👑".repeat(r.arenaChampion)}`
                      : "—"}
                  </td>
                  <td className="num px-2 text-right">{r.arenaWins || "—"}</td>
                  <td className="num px-2 text-right">{r.seasons}</td>
                  <td className="num px-2 text-right">{r.sessions}</td>
                  <td className="num px-2 text-right">{r.wins}</td>
                  <td className="num px-2 text-right">{r.podiums}</td>
                  <td className="num px-2 text-right">{r.avgRankShare == null ? "—" : `${Math.round(r.avgRankShare * 100)}%`}</td>
                  <td className="num px-2 text-right">{r.bestRank == null ? "—" : tc("ordinal", { n: r.bestRank })}</td>
                  <td className="num px-2 text-right whitespace-nowrap">
                    {Object.keys(r.rewards).length ? Object.entries(r.rewards).map(([cur, v]) => fmtMoney(v, 0, cur as "USD" | "EUR")).join(" · ") : "—"}
                  </td>
                  <td className="num px-2 text-right">{r.dailyWins}</td>
                  <td className={`num px-2 text-right ${tone(r.avgSessionReturn)}`}>{pctOrDash(r.avgSessionReturn)}</td>
                  <td className={`num px-2 text-right ${tone(r.bestSession?.returnPct ?? null)}`}>{pctOrDash(r.bestSession?.returnPct ?? null)}</td>
                  <td className={`num px-2 text-right ${tone(r.worstSession?.returnPct ?? null)}`}>{pctOrDash(r.worstSession?.returnPct ?? null)}</td>
                  <td className={`num px-2 text-right ${tone(r.bestDay?.dailyReturn ?? null)}`} title={r.bestDay ? fmtDate(r.bestDay.date, true) : undefined}>
                    {pctOrDash(r.bestDay?.dailyReturn ?? null)}
                  </td>
                  <td className={`num px-2 text-right ${tone(r.worstDay?.dailyReturn ?? null)}`} title={r.worstDay ? fmtDate(r.worstDay.date, true) : undefined}>
                    {pctOrDash(r.worstDay?.dailyReturn ?? null)}
                  </td>
                  <td className="num px-2 text-right">{r.fundSessions ? `${r.beatFund}/${r.fundSessions}` : "—"}</td>
                  <td className="num px-2 text-right">{r.volatility == null ? "—" : fmtPct(r.volatility).replace("+", "")}</td>
                  <td className={`num px-2 pr-3 text-right ${tone(r.maxDrawdown)}`}>{pctOrDash(r.maxDrawdown)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel p-5 text-sm text-muted">
        {t.rich("howTo", {
          place: label("piazzamento"),
          fund: label("fondo"),
          vol: label("volatilita"),
          dd: label("drawdown"),
          iv: (c) => <b className="text-ivory">{c}</b>,
          b: (c) => <b>{c}</b>,
        })}
      </section>
    </div>
  );
}
