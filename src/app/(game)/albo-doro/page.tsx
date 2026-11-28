import Link from "@/components/Link";
import { requireUser } from "@/lib/auth";
import { getHallOfFame } from "@/lib/archive";
import { getGameContext } from "@/lib/game-context";
import type { SeasonRow } from "@/lib/standings";
import type { Format } from "@/lib/format";
import { getFormat, getLocale, getTranslations } from "@/i18n/server";

type HallT = Awaited<ReturnType<typeof getTranslations<"hall">>>;
import { moneyCurrency } from "@/lib/fx";
import { Avatar } from "@/components/Avatar";
import { FundSeal } from "@/components/FundPanel";
import { fundHref, fundName } from "@/lib/fund";
import { fundBeats } from "@/lib/fund-math";
import { HallTabs } from "@/components/HallTabs";
import { ClanBadge } from "@/components/ClanBadge";
import { arenaPlayers, getArenaStandings, topThree, type ClanStanding } from "@/lib/clan-fund";

const MEDALS = ["🥇", "🥈", "🥉"];
const tone = (v: number) => (v > 0 ? "text-gain" : v < 0 ? "text-loss" : "text-ink");

export default async function HallOfFamePage() {
  const user = await requireUser();
  const [records, ctx, t, tc, f, locale] = await Promise.all([
    getHallOfFame(),
    getGameContext(),
    getTranslations("hall"),
    getTranslations("common"),
    getFormat(),
    getLocale(),
  ]);
  const { fmtDate, fmtMoney, fmtPct } = f;
  const running = ctx.season && ctx.season.status !== "finished" ? ctx.season : null;
  // Take Profit Arena concluse: il clan vincitore con i suoi Top 3 Contributors e il vincitore della classifica individuale
  const arenas = new Map(
    await Promise.all(
      records
        .filter((r) => r.season.mode === "arena")
        .map(async (r) => [r.season.id, await getArenaStandings(r.season, r.sessions, r.endDate ?? r.season.startDate, null)] as const),
    ),
  );

  return (
    <div className="space-y-6">
      <section className="panel p-8 text-center">
        <p className="kicker">{t("kicker")}</p>
        <h1 className="headline mt-1 text-4xl">{t("title")}</h1>
        <p className="mx-auto mt-2 max-w-2xl text-muted">
          {t.rich("intro", { gold: (c) => <b className="text-gold-bright">{c}</b>, iv: (c) => <b className="text-ivory">{c}</b> })}
        </p>
        <div className="mt-4">
          <HallTabs current="stagioni" />
        </div>
      </section>

      {running && (
        <Link href="/classifiche?vista=reward" className="panel flex flex-wrap items-center justify-between gap-3 px-6 py-4 transition hover:border-gold/60">
          <span className="text-ink/90">
            <span className="font-mono font-semibold text-[11px] uppercase tracking-[0.1em] text-gain">{t("runningKicker")}</span>
            <br />
            {t.rich("runningText", { name: running.name, b: (c) => <b className="font-display text-lg text-ivory">{c}</b> })}
          </span>
          <span className="font-display text-sm text-gold">{t("liveStandings")}</span>
        </Link>
      )}

      {records.length === 0 ? (
        <section className="panel p-8 text-center">
          <div className="text-5xl" aria-hidden>
            🏆
          </div>
          <p className="mt-3 text-lg text-ivory">{t("empty")}</p>
          <p className="text-muted">{t("emptySub")}</p>
        </section>
      ) : (
        records.map(({ season, sessions, endDate, byReward, byPerformance, fund }) => (
          <section key={season.id} className="panel p-6" aria-label={t("seasonAria", { name: season.name })}>
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div>
                <p className="kicker">
                  {fmtDate(season.startDate, true)}
                  {endDate && ` → ${fmtDate(endDate, true)}`} · {t("meta", { sessions: sessions.length, players: byReward.length })}
                  {season.isTest && t("test")}
                </p>
                <h2 className="headline mt-1 text-2xl">{season.name}</h2>
              </div>
              <div className="flex flex-wrap gap-4">
                <Link href={`/classifiche?vista=${season.mode === "arena" ? "arena" : "reward"}&stagione=${season.id}`} className="font-display text-sm text-gold hover:underline">
                  {t("fullStandings")}
                </Link>
                <Link href={`/guida/stagione/${season.id}`} className="font-display text-sm text-gold hover:underline">
                  {t("rules")}
                </Link>
              </div>
            </div>
            {season.mode === "arena" ? (
              <ArenaHall standings={arenas.get(season.id) ?? []} meId={user.id} t={t} f={f} />
            ) : byReward.length === 0 ? (
              <p className="mt-4 text-muted">{t("noResults")}</p>
            ) : (
              <div className="mt-5 grid gap-4 md:grid-cols-2">
                <Champion
                  title={t("championReward")}
                  you={tc("you")}
                  rows={byReward}
                  meId={user.id}
                  value={(r) => <span className="text-gold-bright">{fmtMoney(r.rewards, 0, moneyCurrency(season))}</span>}
                  gold
                />
                <Champion
                  title={t("championPerf")}
                  you={tc("you")}
                  rows={byPerformance}
                  meId={user.id}
                  value={(r) => <span className={tone(r.cumReturn)}>{fmtPct(r.cumReturn)}</span>}
                />
              </div>
            )}
            {fund && season.mode !== "arena" && (
              <Link
                href={fundHref(season)}
                aria-label={t("fundAria", { name: season.name })}
                className="group mt-4 flex flex-wrap items-center gap-4 border border-gold bg-tint-warn px-4 py-3 transition hover:border-gold-bright"
              >
                <FundSeal size={48} />
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-gold">{t("fundKicker")}</div>
                  <div className="font-display text-ivory">
                    <span className={`num text-xl font-semibold ${tone(fund.cumReturn)}`}>{fmtPct(fund.cumReturn)}</span>
                    <span className="text-muted">
                      {t("fundFrom", { value: fmtMoney(fund.value, 0, moneyCurrency(season)), start: fmtMoney(fund.startCapital, 0, moneyCurrency(season)) })}
                    </span>
                  </div>
                  <div className="text-sm text-ink/90">
                    {t.rich("fundBeat", {
                      name: fundName(season, locale),
                      beats: fundBeats(fund.cumReturn, byPerformance.map((r) => r.cumReturn)),
                      of: byPerformance.length,
                      b: (c) => <b className="text-gold-bright">{c}</b>,
                    })}
                  </div>
                </div>
                <span className="font-display text-sm text-gold group-hover:underline">{t("details")}</span>
              </Link>
            )}
          </section>
        ))
      )}
    </div>
  );
}

function Champion({
  title,
  you,
  rows,
  meId,
  value,
  gold = false,
}: {
  title: string;
  you: string;
  rows: SeasonRow[];
  meId: number;
  value: (r: SeasonRow) => React.ReactNode;
  gold?: boolean;
}) {
  const [first, ...rest] = rows;
  return (
    <div className={`rounded-xl border p-4 ${gold ? "border-gold/50 bg-gold/10" : "border-line bg-bg/50"}`}>
      <div className="font-mono font-semibold text-[11px] uppercase tracking-[0.1em] text-gold">{title}</div>
      <Link href={`/giocatore/${encodeURIComponent(first.nickname)}`} data-champion className="group mt-3 flex items-center gap-4">
        <Avatar value={first.avatar} size={64} />
        <div className="min-w-0">
          <div className={`truncate font-display text-xl font-semibold group-hover:underline ${first.userId === meId ? "text-gold-bright" : "text-ivory"}`}>
            {first.nickname}
            {first.userId === meId && ` (${you})`}
          </div>
          <div className="num text-2xl font-semibold">{value(first)}</div>
        </div>
      </Link>
      {rest.length > 0 && (
        <ol className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
          {rest.slice(0, 2).map((r, i) => (
            <li key={r.userId} className="flex items-center justify-between gap-3">
              <Link href={`/giocatore/${encodeURIComponent(r.nickname)}`} className="flex min-w-0 items-center gap-2 hover:underline">
                <span aria-hidden>{MEDALS[i + 1]}</span>
                <Avatar value={r.avatar} size={24} />
                <span className={`truncate ${r.userId === meId ? "text-gold-bright" : "text-ink"}`}>{r.nickname}</span>
              </Link>
              <span className="num">{value(r)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/**
 * Albo d'oro di una Take Profit Arena: solo il clan vincitore (niente 2° e 3°) con i suoi Top 3 Contributors,
 * e il vincitore della classifica individuale (anche lui da solo)
 */
function ArenaHall({ standings, meId, t, f }: { standings: ClanStanding[]; meId: number; t: HallT; f: Format }) {
  const { fmtPct } = f;
  const winner = standings[0];
  if (!winner) return <p className="mt-4 text-muted">{t("noClans")}</p>;
  const first = arenaPlayers(standings)[0];
  const best = first && !first.penalty ? first : null;
  return (
    <>
      <div className="mt-5 grid gap-4 md:grid-cols-2" aria-label={t("winnerClanAria")}>
        <div className="flex items-center gap-4 rounded-xl border border-gold/60 bg-gold/10 p-4">
          <ClanBadge logo={winner.clan.logo} size={84} title={winner.clan.name} />
          <div className="min-w-0">
            <div className="font-mono font-semibold text-[11px] uppercase tracking-[0.1em] text-gold">{t("winnerClanKicker")}</div>
            <Link href={`/clan/${winner.clan.id}`} className="font-display text-2xl font-semibold text-ivory hover:underline">
              {winner.clan.name}
            </Link>
            {winner.clan.motto && <div className="italic text-ink/90">«{winner.clan.motto}»</div>}
            <div className={`num text-lg font-semibold ${tone(winner.cumReturn)}`}>{fmtPct(winner.cumReturn)}</div>
            <div className="text-xs text-muted">{winner.roster.map((m) => m.nickname).join(", ")}</div>
          </div>
        </div>
        <div className="rounded-xl border border-line bg-bg/50 p-4" aria-label={t("top3")}>
          <div className="font-mono font-semibold text-[11px] uppercase tracking-[0.1em] text-gold">{t("top3")}</div>
          <ul className="mt-2 space-y-2">
            {topThree(winner).map((top, i) => {
              const m = winner.roster.find((x) => x.userId === top.userId)!;
              return (
                <li key={`top-${top.userId}`} className={`flex items-center gap-3 ${m.userId === meId ? "text-gold-bright" : ""}`}>
                  <span className="text-xl">{MEDALS[i]}</span>
                  <Avatar value={m.avatar} size={32} />
                  <Link href={`/giocatore/${encodeURIComponent(m.nickname)}`} className="min-w-0 flex-1 truncate font-display text-ivory hover:underline">
                    {m.nickname}
                  </Link>
                  <span className={`num text-sm font-semibold ${tone(top.contribution)}`}>{f.fmtPoints(top.contribution)}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      {best && (
        <div
          className={`mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-ivory/40 bg-bg/50 p-4 ${best.userId === meId ? "border-gold/70" : ""}`}
          aria-label={t("individualAria")}
        >
          <Avatar value={best.avatar} size={56} />
          <div className="min-w-0 flex-1">
            <div className="font-mono font-semibold text-[11px] uppercase tracking-[0.1em] text-gold">{t("individualKicker")}</div>
            <Link href={`/giocatore/${encodeURIComponent(best.nickname)}`} className="font-display text-xl font-semibold text-ivory hover:underline">
              {best.nickname}
            </Link>
            <div className="flex items-center gap-2 text-sm text-muted">
              <ClanBadge logo={best.clan.logo} size={22} title={best.clan.name} />
              {best.clan.name}
            </div>
          </div>
          <div className={`num text-lg font-semibold ${tone(best.ownReturn)}`}>{fmtPct(best.ownReturn)}</div>
        </div>
      )}
    </>
  );
}
