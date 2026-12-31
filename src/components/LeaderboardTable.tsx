import Link from "@/components/Link";
import { Avatar } from "./Avatar";
import { CardIcon } from "./CardIcon";
import { BenchmarkBadge } from "./BenchmarkBadge";
import { signOf } from "@/lib/format";
import { getFormat, getLocale, getTranslations } from "@/i18n/server";
import { cardMarkLabel } from "@/lib/card-texts";
import type { SessionRow } from "@/lib/standings";

/** Benchmark di confronto (fuori gara) da mostrare nella tabella, al loro posto per rendimento */
export type BenchmarkLine = { id: number; name: string; avatar: string; source: string; factorKey?: string | null; value: number; cumReturn: number; dailyReturn: number };

/**
 * Giocatori nell'ordine di classifica, con i benchmark inseriti prima del primo giocatore che fa peggio di loro
 * (a parità di rendimento il giocatore resta davanti). Le posizioni dei giocatori non cambiano.
 */
export function mergeBenchmarks<T extends { cumReturn: number }>(rows: T[], benchmarks: BenchmarkLine[]): ({ kind: "player"; row: T } | { kind: "benchmark"; b: BenchmarkLine })[] {
  const out: ({ kind: "player"; row: T } | { kind: "benchmark"; b: BenchmarkLine })[] = rows.map((row) => ({ kind: "player" as const, row }));
  for (const b of [...benchmarks].sort((x, y) => y.cumReturn - x.cumReturn)) {
    const i = out.findIndex((e) => e.kind === "player" && e.row.cumReturn < b.cumReturn);
    const at = i < 0 ? out.length : i;
    out.splice(at, 0, { kind: "benchmark", b });
  }
  return out;
}

export function BenchmarkName({ b }: { b: BenchmarkLine }) {
  return (
    <Link href={`/benchmark/${b.id}`} className="group flex items-center gap-2 sm:gap-3">
      <BenchmarkBadge value={b.avatar} size={34} />
      <div className="min-w-0">
        <div className="truncate font-semibold italic text-ivory/90 group-hover:underline">{b.name}</div>
        <div className="truncate text-xs text-muted">{b.source}</div>
      </div>
    </Link>
  );
}

export const BenchmarkTag = () => (
  <span className="border border-dashed border-ivory/50 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ivory/80">Benchmark</span>
);

/** Freccia del rialzo/ribasso accanto alla percentuale (il colore non basta per chi distingue male rosso e verde) */
export const Arrow = ({ v }: { v: number }) => (signOf(v) === 0 ? null : <span className="mr-1.5 text-[0.85em]">{signOf(v) > 0 ? "▲" : "▼"}</span>);

const tone = (v: number) => (signOf(v) > 0 ? "text-gain" : signOf(v) < 0 ? "text-loss" : "text-ink");

function Movement({ rank, prev, yesterday }: { rank: number; prev: number | null; yesterday: string }) {
  if (prev === null || prev === rank) return <span className="text-muted">–</span>;
  const up = rank < prev;
  return (
    <span className={up ? "text-gain" : "text-loss"} title={yesterday}>
      {up ? "▲" : "▼"}
      {Math.abs(prev - rank)}
    </span>
  );
}

/** Classifica di sessione stile tabellone */
export async function LeaderboardTable({
  rows,
  meId,
  closed,
  benchmarks = [],
  currency = "USD",
}: {
  rows: SessionRow[];
  meId: number;
  closed: boolean;
  benchmarks?: BenchmarkLine[];
  currency?: "USD" | "EUR";
}) {
  const [t, tc, f, locale] = await Promise.all([getTranslations("leaderboard"), getTranslations("common"), getFormat(), getLocale()]);
  const { fmtPct } = f;
  const fmtMoney = f.moneyFmt(currency);
  return (
    <div className="panel overflow-x-auto">
      <table className="data-table sm:min-w-[720px]">
        <thead>
          <tr>
            <th className="w-10 !px-2 sm:w-14 sm:!px-3">{t("colPos")}</th>
            <th className="w-8 !px-0 sm:w-10" aria-label={t("colMove")} />
            <th className="!px-2 sm:!px-3">{t("colPlayer")}</th>
            <th className="hidden text-right sm:table-cell">{t("colValue")}</th>
            <th className="!px-2 text-right sm:!px-3">{t("colRound")}</th>
            {!closed && <th className="hidden text-right sm:table-cell">{t("colLastDay")}</th>}
            <th className="hidden text-right md:table-cell">{closed ? t("colReward") : t("colAtStake")}</th>
          </tr>
        </thead>
        <tbody>
          {mergeBenchmarks(rows, benchmarks).map((entry) => {
            if (entry.kind === "benchmark") {
              const b = entry.b;
              return (
                <tr key={`b-${b.id}`} data-factor-row={b.factorKey ?? undefined} className="bg-ivory/[0.03] outline-1 -outline-offset-1 outline-dashed outline-ivory/25" aria-label={t("benchAria", { name: b.name })}>
                  <td className="px-2 py-2 text-center font-display text-muted sm:px-3">·</td>
                  <td className="px-0 py-2 sm:px-1" />
                  <td className="max-w-0 px-2 py-2 sm:max-w-none sm:px-3">
                    <BenchmarkName b={b} />
                  </td>
                  <td className="num hidden px-3 py-2 text-right text-ink/80 sm:table-cell">{fmtMoney(b.value)}</td>
                  <td className={`num whitespace-nowrap px-2 py-2 text-right font-semibold italic sm:px-3 ${tone(b.cumReturn)}`}>{fmtPct(b.cumReturn)}</td>
                  {!closed && <td className={`num hidden px-3 py-2 text-right italic sm:table-cell ${tone(b.dailyReturn)}`}>{fmtPct(b.dailyReturn)}</td>}
                  <td className="hidden px-3 py-2 text-right md:table-cell">
                    <BenchmarkTag />
                  </td>
                </tr>
              );
            }
            const r = entry.row;
            const me = r.userId === meId;
            const medal = r.status === "live" ? ["🥇", "🥈", "🥉"][r.rank - 1] : undefined;
            return (
              <tr key={r.userId} data-me={me ? "" : undefined} className={me ? "" : "hover:bg-panel-2/60"}>
                <td className="num px-2 py-2.5 text-lg font-semibold text-ivory sm:px-3">{medal ?? tc("ordinal", { n: r.rank })}</td>
                <td className="px-0 py-2.5 font-display text-xs sm:px-1">
                  <Movement rank={r.rank} prev={r.prevRank} yesterday={r.prevRank === null ? "" : t("yesterday", { rank: tc("ordinal", { n: r.prevRank }) })} />
                </td>
                <td className="max-w-0 px-2 py-2.5 sm:max-w-none sm:px-3">
                  <Link href={`/giocatore/${encodeURIComponent(r.nickname)}`} className="group flex items-center gap-2 sm:gap-3">
                    <Avatar value={r.avatar} size={36} />
                    <div className="min-w-0">
                      <div className={`truncate font-semibold group-hover:underline ${me ? "text-gold-bright" : "text-ivory"}`}>
                        {r.nickname}
                        {me && ` (${tc("you")})`}
                        {r.cards.map((c, i) => (
                          <span key={i} className={c.blocked ? "opacity-40" : ""}>
                            {" "}
                            <CardIcon type={c.type} title={`${cardMarkLabel(c, locale)}${c.effect != null ? ` (${fmtPct(c.effect)})` : ""}`} />
                          </span>
                        ))}
                      </div>
                      <div className="truncate text-xs text-muted">
                        {r.status === "penalty" ? t("penalty") : r.name}
                        {r.origin === "copied" && t("copied")}
                      </div>
                    </div>
                  </Link>
                </td>
                <td className="num hidden px-3 py-2.5 text-right text-ink sm:table-cell">{fmtMoney(r.value)}</td>
                <td className={`num whitespace-nowrap px-2 py-2.5 text-right text-base font-semibold sm:px-3 ${tone(r.cumReturn)}`}>
                  <Arrow v={r.cumReturn} />
                  {fmtPct(r.cumReturn)}
                </td>
                {!closed && (
                  <td className={`num hidden whitespace-nowrap px-3 py-2.5 text-right sm:table-cell ${tone(r.dailyReturn)}`}>
                    <Arrow v={r.dailyReturn} />
                    {fmtPct(r.dailyReturn)}
                  </td>
                )}
                <td className="num hidden px-3 py-2.5 text-right text-gold md:table-cell">{r.reward > 0 ? fmtMoney(r.reward) : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
