import Link from "@/components/Link";
import type { Session } from "@/lib/season";
import type { LiveState } from "@/lib/engine/live";
import type { arenaPlayers } from "@/lib/clan-fund";
import { signOf } from "@/lib/format";
import { getFormat, getTranslations } from "@/i18n/server";
import { Avatar } from "@/components/Avatar";
import { ClanBadge } from "@/components/ClanBadge";
import { RaceChart } from "@/components/charts/RaceChart";
import { ProvisionalBadge } from "@/components/ProvisionalBadge";

type Player = ReturnType<typeof arenaPlayers>[number];

const tone = (v: number) => (signOf(v) > 0 ? "text-gain" : signOf(v) < 0 ? "text-loss" : "text-ink");
const arrow = (v: number) => (signOf(v) > 0 ? "▲ " : signOf(v) < 0 ? "▼ " : "");

/** Nome con avatar e, sotto, il clan (una riga ciascuno, si accorciano con «…») */
function Who({ p }: { p: Player }) {
  return (
    <>
      <Link href={`/giocatore/${encodeURIComponent(p.nickname)}`} className="flex min-w-0 items-center gap-2 font-display text-ivory hover:underline">
        <Avatar value={p.avatar} size={26} />
        <span className="min-w-0 truncate">{p.nickname}</span>
      </Link>
      <span className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-muted">
        <ClanBadge logo={p.clan.logo} size={18} title={p.clan.name} />
        <span className="truncate">{p.clan.name}</span>
      </span>
    </>
  );
}

/**
 * Classifiche dell'Arena → Giocatori, sotto la classifica di stagione: la gara della sessione in corso (o dell'ultima),
 * i rendimenti sessione per sessione e il grafico giorno per giorno di ogni portafoglio (0% all'acquisto della 1ª sessione,
 * con la foto provvisoria in coda). Solo risultati: mai i titoli degli altri clan.
 */
export async function ArenaPlayersDetail({
  players,
  sessions,
  userId,
  finished,
  live,
  currency,
}: {
  players: Player[];
  sessions: Session[];
  userId: number;
  finished: boolean;
  live: LiveState | null;
  currency: "USD" | "EUR";
}) {
  const [t, f] = await Promise.all([getTranslations("arenaRankings"), getFormat()]);
  const { fmtPct } = f;
  const fmtMoney = f.moneyFmt(currency);
  const numbers = [...new Set(players.flatMap((p) => p.sessions.map((s) => s.number)))].sort((a, b) => a - b);
  const current = numbers.at(-1);
  if (current == null) return null;
  const currentSession = sessions.find((s) => s.number === current);
  const provisional = players.some((p) => p.sessions.find((s) => s.number === current)?.provisional);
  const closed = currentSession?.status === "closed";

  // gara della sessione: chi è in penalità in questa sessione va in fondo, poi il rendimento
  const race = players
    .map((p) => ({ p, s: p.sessions.find((x) => x.number === current) ?? null }))
    .filter((r) => r.s)
    .sort((a, b) => Number(a.s!.status === "penalty") - Number(b.s!.status === "penalty") || b.s!.ret - a.s!.ret);

  // grafico: tu e i primi 4 degli altri all'apertura (come nelle stagioni classiche)
  const chartPlayers = players.filter((p) => p.points.length > 1).map((p) => ({ userId: p.userId, nickname: p.nickname, points: p.points }));
  const lastDate = players.flatMap((p) => p.points.map((x) => x.date)).sort().at(-1) ?? "";
  const markers = sessions.filter((s) => s.number > 1 && s.startDate <= lastDate).map((s) => ({ date: s.startDate, label: `S${s.number}`, number: s.number }));
  const initial = [
    ...(chartPlayers.some((p) => p.userId === userId) ? [userId] : []),
    ...players.filter((p) => p.userId !== userId).slice(0, 4).map((p) => p.userId),
  ];

  return (
    <>
      <section className="panel" aria-label={t("raceAria")}>
        <div className="band">
          <h2>{closed || finished ? t("raceResult", { n: current }) : t("raceLive", { n: current })}</h2>
          {provisional && live && !finished && <ProvisionalBadge info={live} />}
        </div>
        <div className="md:overflow-x-auto">
          <table className="data-table table-cards cards-rank md:min-w-[560px]" aria-label={t("raceTableAria", { n: current })}>
            <thead>
              <tr>
                <th className="text-right">#</th>
                <th>{t("colPlayer")}</th>
                <th className="text-right">{t("colRound")}</th>
                <th className="text-right" title={t("d1Title")}>
                  1D
                </th>
                <th className="text-right">{t("colValue")}</th>
              </tr>
            </thead>
            <tbody>
              {race.map(({ p, s }, i) => (
                <tr key={`ses-${p.userId}`} data-me={p.userId === userId ? "" : undefined}>
                  <td data-rank className="num text-right text-muted max-md:pt-1">
                    {i + 1}
                  </td>
                  <td data-wide>
                    <Who p={p} />
                  </td>
                  <td data-label={t("colRound")} className={`num whitespace-nowrap text-right font-semibold ${tone(s!.ret)}`}>
                    {arrow(s!.ret)}
                    {fmtPct(s!.ret)}
                    {s!.status === "penalty" && <span className="block font-sans text-xs font-normal text-loss">{t("penalty")}</span>}
                  </td>
                  <td data-label="1D" className={`num whitespace-nowrap text-right ${p.dailyReturn != null ? tone(p.dailyReturn) : "text-muted"}`}>
                    {p.dailyReturn != null ? `${arrow(p.dailyReturn)}${fmtPct(p.dailyReturn)}` : "—"}
                  </td>
                  <td data-label={t("colValue")} className="num whitespace-nowrap text-right text-ivory">
                    {p.value != null ? fmtMoney(p.value) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="px-4 py-3 text-xs text-muted">
          {t("raceNote", { n: current, live: closed || finished ? "" : t("raceNoteLive") })}
        </p>
      </section>

      {numbers.length > 0 && (
        <section className="panel" aria-label={t("bySession")}>
          <div className="band">
            <h2>{t("bySession")}</h2>
          </div>
          <div className="md:overflow-x-auto">
            <table
              className={`data-table table-cards ${numbers.length + 1 >= 4 ? "cards-4" : "cards-3"} md:min-w-[560px]`}
              aria-label={t("bySessionTableAria")}
            >
              <thead>
                <tr>
                  <th>{t("colPlayer")}</th>
                  {numbers.map((n) => (
                    <th key={`h-${n}`} className="text-right">
                      {t("colSess", { n })}
                    </th>
                  ))}
                  <th className="text-right">{t("colSeason")}</th>
                </tr>
              </thead>
              <tbody>
                {players.map((p) => (
                  <tr key={`all-${p.userId}`} data-me={p.userId === userId ? "" : undefined}>
                    <td data-wide>
                      <Who p={p} />
                    </td>
                    {numbers.map((n) => {
                      const s = p.sessions.find((x) => x.number === n);
                      return (
                        <td
                          key={`c-${p.userId}-${n}`}
                          data-label={t("colSess", { n })}
                          className={`num whitespace-nowrap text-right ${s ? (s.status === "penalty" ? "text-loss" : tone(s.ret)) : "text-muted"}`}
                          title={s?.status === "penalty" ? t("penaltyTitle") : s?.provisional ? t("provisionalTitle") : undefined}
                        >
                          {s ? `${fmtPct(s.ret)}${s.status === "penalty" ? " ⚠" : ""}` : "—"}
                        </td>
                      );
                    })}
                    <td data-label={t("colSeason")} className={`num whitespace-nowrap text-right font-semibold ${tone(p.ownReturn)}`}>
                      {fmtPct(p.ownReturn)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="px-4 py-3 text-xs text-muted">
            {t("bySessionNote")}
          </p>
        </section>
      )}

      {chartPlayers.length > 0 && (
        <section className="panel" aria-label={t("chartAria")}>
          <div className="band">
            <h2>{t("chartTitle")}</h2>
          </div>
          <div className="p-4">
            <p className="mb-3 text-xs text-muted">
              {t("chartNote")}
            </p>
            <RaceChart players={chartPlayers} meId={userId} initialSelected={initial} markers={markers} />
          </div>
        </section>
      )}
    </>
  );
}
