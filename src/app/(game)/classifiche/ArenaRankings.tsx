import Link from "@/components/Link";
import type { Season, Session } from "@/lib/season";
import type { LiveState } from "@/lib/engine/live";
import { arenaPlayers, getArenaStandings, topThree } from "@/lib/clan-fund";
import { getSeasonClans, clanOfUser } from "@/lib/clans";
import { getFormat, getTranslations } from "@/i18n/server";
import { moneyCurrency } from "@/lib/fx";
import { ArenaBoard } from "@/components/ArenaBoard";
import { ClanBadge } from "@/components/ClanBadge";
import { Avatar } from "@/components/Avatar";
import { RaceChart } from "@/components/charts/RaceChart";
import { ProvisionalBadge } from "@/components/ProvisionalBadge";
import { ArenaPlayersDetail } from "./ArenaPlayersDetail";

const tone = (v: number) => (v > 0 ? "text-gain" : v < 0 ? "text-loss" : "text-ink");

/**
 * Classifiche di una Take Profit Arena: i Fondi dei Clan (vince solo il primo) e la classifica individuale dei giocatori
 * col loro clan (solo performance, un solo vincitore: niente 2° né 3° posto). Entrambe seguono la foto dei prezzi live.
 */
export async function ArenaRankings({
  season,
  sessions,
  upTo,
  live,
  userId,
  view,
  extraQuery,
}: {
  season: Season;
  sessions: Session[];
  upTo: string;
  live: LiveState | null;
  userId: number;
  view: string | undefined;
  extraQuery: string;
}) {
  const [standings, clans, t, tp, f] = await Promise.all([
    getArenaStandings(season, sessions, upTo, live),
    getSeasonClans(season.id),
    getTranslations("arenaRankings"),
    getTranslations("provisional"),
    getFormat(),
  ]);
  const { fmtPct } = f;
  const pts = f.fmtPoints;
  const finished = season.status === "finished";
  const myClan = clanOfUser(clans, userId);
  const tab = view === "giocatori" ? "giocatori" : "arena";
  const winner = finished ? standings[0] : null;
  const players = arenaPlayers(standings);
  const leader = players[0] && !players[0].penalty ? players[0] : null;
  const provisional = !finished && !!live && standings.some((s) => s.provisional);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="kicker">{t("kicker", { season: season.name })}</p>
          <h1 className="headline mt-1 text-3xl sm:text-[32px]">{t("title")}</h1>
        </div>
        <nav className="flex flex-wrap gap-1" aria-label={t("viewsAria")}>
          {[
            ["arena", t("viewArena")],
            ["giocatori", t("viewPlayers")],
          ].map(([id, label]) => (
            <Link
              key={id}
              href={`/classifiche?vista=${id}${extraQuery}`}
              aria-current={tab === id ? "page" : undefined}
              className={`flex min-h-9 items-center border px-3 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] ${tab === id ? "border-gold bg-gold text-bg" : "border-line bg-panel text-ink hover:border-gold"}`}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>

      {!standings.length ? (
        <section className="panel p-8 text-center text-muted">{t("empty")}</section>
      ) : tab === "arena" ? (
        <>
          {winner && (
            <section className="border border-gold bg-tint-warn p-6 text-center" aria-label={t("winnerAria")}>
              <p className="kicker">{t("winnerKicker")}</p>
              <div className="mt-3 flex justify-center">
                <ClanBadge logo={winner.clan.logo} size={120} title={winner.clan.name} />
              </div>
              <h2 className="headline mt-2 text-3xl">{winner.clan.name}</h2>
              {winner.clan.motto && <p className="italic text-gold-bright">«{winner.clan.motto}»</p>}
              <p className={`num mt-1 text-2xl font-semibold ${tone(winner.cumReturn)}`}>{fmtPct(winner.cumReturn)}</p>
              <div className="mx-auto mt-5 max-w-xl" aria-label="Top 3 Contributors">
                <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-amber">{t("top3")}</div>
                <ul className="mt-2 space-y-2">
                  {topThree(winner).map((top, i) => {
                    const m = winner.roster.find((x) => x.userId === top.userId)!;
                    return (
                      <li key={`top-${top.userId}`} className="flex items-center gap-3 border border-line bg-bg px-4 py-2 text-left">
                        <span className="text-2xl">{["🥇", "🥈", "🥉"][i]}</span>
                        <Avatar value={m.avatar} size={36} />
                        <Link href={`/giocatore/${encodeURIComponent(m.nickname)}`} className="min-w-0 flex-1 font-display font-semibold text-ivory hover:underline">
                          {m.nickname}
                        </Link>
                        <span className={`num font-semibold ${tone(top.contribution)}`}>{pts(top.contribution)}</span>
                        <span className={`num w-20 text-right text-sm ${tone(m.ownReturn)}`}>{fmtPct(m.ownReturn)}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </section>
          )}
          <section className="panel">
            <div className="band">
              <h2>{finished ? t("finalFunds") : t("fundRace")}</h2>
              {provisional && live && <ProvisionalBadge info={live} />}
            </div>
            <div className="p-4">
              <ArenaBoard standings={standings} myClanId={myClan?.id ?? null} finished={finished} currency={moneyCurrency(season)} />
              <p className="mt-3 text-xs text-muted">{t("onlyFirst")}</p>
            </div>
          </section>
          {standings[0].points.length > 1 && (
            <section className="panel">
              <div className="band">
                <h2>{t("raceDaily")}</h2>
              </div>
              <div className="p-4">
              <RaceChart
                players={standings.map((s) => ({ userId: s.clan.id, nickname: s.clan.name, points: s.points }))}
                meId={myClan?.id ?? null}
                initialSelected={standings.map((s) => s.clan.id)}
              />
              </div>
            </section>
          )}
        </>
      ) : (
        <>
          {leader && (
            <section
              className={finished ? "border border-gold bg-tint-warn p-6 text-center" : "panel p-5"}
              aria-label={finished ? t("winnerPlayerAria") : t("leaderAria")}
            >
              <p className="kicker">{finished ? t("winnerPlayerKicker") : t("leaderKicker")}</p>
              <div className={`mt-3 flex flex-wrap items-center gap-4 ${finished ? "justify-center" : ""}`}>
                <Avatar value={leader.avatar} size={finished ? 96 : 64} />
                <div className={finished ? "" : "min-w-0 flex-1"}>
                  <Link href={`/giocatore/${encodeURIComponent(leader.nickname)}`} className="headline text-3xl hover:underline">
                    {leader.nickname}
                  </Link>
                  <p className="mt-1 flex items-center gap-2 text-ink/90">
                    <ClanBadge logo={leader.clan.logo} size={26} title={leader.clan.name} />
                    {leader.clan.name}
                  </p>
                  <p className={`num mt-1 text-2xl font-semibold ${tone(leader.ownReturn)}`}>{fmtPct(leader.ownReturn)}</p>
                </div>
              </div>
            </section>
          )}
          <section className="panel">
            <div className="band">
              <h2>{finished ? t("finalPlayers") : t("playersTitle")}</h2>
              {provisional && live && <ProvisionalBadge info={live} />}
            </div>
            <div className="md:overflow-x-auto">
              <table className="data-table table-cards cards-rank md:min-w-[640px]" aria-label={t("tableAria")}>
                <thead>
                  <tr>
                    <th className="text-right">#</th>
                    <th>{t("colPlayer")}</th>
                    <th>{t("colClan")}</th>
                    <th className="text-right">{t("colReturn")}</th>
                    <th className="text-right" title={t("colGapTitle")}>
                      {t("colGap")}
                    </th>
                    <th className="text-right" title={t("colContribTitle")}>
                      {t("colContrib")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {players.map((p) => (
                    <tr key={`g-${p.userId}`} data-me={p.userId === userId ? "" : undefined}>
                      <td data-rank className="num text-right text-muted max-md:pt-1">{p === leader ? (finished ? "🏆" : "👑") : p.pos}</td>
                      <td data-wide>
                        <Link href={`/giocatore/${encodeURIComponent(p.nickname)}`} className="flex min-w-0 items-center gap-2 font-display text-ivory hover:underline">
                          <Avatar value={p.avatar} size={28} />
                          <span className="min-w-0 truncate">{p.nickname}</span>
                          {p.penalty && <span className="shrink-0 text-xs text-loss">{t("penalty")}</span>}
                        </Link>
                        {/* sul telefono il clan sta sotto il nome (la colonna Clan è nascosta) */}
                        <span className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-muted md:hidden">
                          <ClanBadge logo={p.clan.logo} size={18} title={p.clan.name} />
                          <span className="truncate">{p.clan.name}</span>
                        </span>
                      </td>
                      <td className="max-md:hidden">
                        <span className="flex items-center gap-2 text-ink/90">
                          <ClanBadge logo={p.clan.logo} size={26} title={p.clan.name} />
                          {p.clan.name}
                        </span>
                      </td>
                      <td data-label={t("colReturn")} className={`num whitespace-nowrap text-right ${tone(p.ownReturn)}`}>{fmtPct(p.ownReturn)}</td>
                      <td data-label={t("colGap")} className="num whitespace-nowrap text-right text-muted">{p === leader ? "—" : pts(p.gap)}</td>
                      <td data-label={t("colContrib")} className={`num whitespace-nowrap text-right ${tone(p.contribution)}`}>{pts(p.contribution)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="px-4 py-3 text-xs text-muted">
              {t("note")}
              {provisional ? ` ${tp("note")}` : ""}
            </p>
          </section>
          <ArenaPlayersDetail players={players} sessions={sessions} userId={userId} finished={finished} live={live} currency={moneyCurrency(season)} />
        </>
      )}
    </div>
  );
}
