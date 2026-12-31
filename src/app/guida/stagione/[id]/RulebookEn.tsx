// IL REGOLAMENTO DI UNA STAGIONE IN INGLESE: stesse sezioni e stessi numeri della versione italiana (page.tsx).
// Quando cambia una regola, si aggiornano tutte e due.
import { FactorShortList } from "@/components/guide/FactorProfiles";
import Link from "@/components/Link";
import { CARD_TYPES, MAX_PLAYED_PER_SESSION, type CardType } from "@/lib/cards-catalog";
import { quorumTable } from "@/lib/arena";
import { paidPlaces } from "@/lib/scoring";
import { makeFormat } from "@/lib/format";
import { moneyCurrency } from "@/lib/fx";
import { fmtUsdCap } from "@/lib/market-cap-rules";
import type { Season, Session } from "@/lib/season";
import { SessionsTable } from "@/components/SessionsTable";
import { SeasonEntryButton } from "@/components/SeasonEntryButton";
import { ClanBadge } from "@/components/ClanBadge";
import { FundIcon } from "@/components/FundPanel";
import { MoreInGuide, Pill, Section, Sub, Tip, pct as pctOf } from "@/components/guide/GuideBits";
import { CardTiming, CardsGrid, OptionsBox, ParamsGrid, RewardsStrip, SpecialRules, SpikeBox, optionCardsIn, spikeCardsIn } from "@/components/guide/GuideRules";

const f = makeFormat("en");
const pct = (v: number) => pctOf(v, "en");
const STATUS: Record<string, string> = { scheduled: "upcoming", active: "in progress", finished: "finished", noquorum: "Arena didn't start" };
const more = (anchor: string) => <MoreInGuide anchor={anchor} label="More in the Guide" />;

export type RulebookProps = {
  season: Season;
  sessions: Session[];
  officialTime: string;
  highlight?: number;
  rebalancing?: number;
  mine: { plays: boolean; canJoin: boolean } | null;
  isMaster: boolean;
  activeCards: CardType[];
  specials: string[];
  lastDay: string | null;
  deadline: Date | null;
  clans: { clan: { id: number; name: string; logo: string }; roster: unknown[] }[];
  benchmarks: string[];
  organizer: string;
};

export function RulebookEn(r: RulebookProps) {
  const { season, sessions } = r;
  const p = season;
  const arena = season.mode === "arena";
  const fmtMoney = f.moneyFmt(moneyCurrency(season));
  const C = season.initialCapital;
  return (
    <>
      {/* ---------- Testata ---------- */}
      <section className="panel border-gold/50 p-6 sm:p-8">
        <p className="kicker">Season rules</p>
        <h1 className="headline mt-1 text-3xl sm:text-4xl">
          {arena ? "🏟️ " : ""}
          {season.name}
        </h1>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <span className="border border-gold/50 bg-gold/10 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-gold-bright">
            {arena ? "Take Profit Arena · in clans" : "Classic season"}
          </span>
          <span className="border border-line bg-panel-2 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-ivory">{STATUS[season.status] ?? season.status}</span>
          {season.isTest && <span className="border border-cyan/50 bg-cyan/10 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-cyan">test</span>}
        </div>
        <p className="mt-4 text-[17px] text-ink/90">
          {p.numSessions} rounds of {p.sessionDays} trading days ({f.approxDuration(p.seasonDays)} in all), from <b>{f.fmtDate(season.startDate)}</b>
          {r.lastDay && (
            <>
              {" "}
              to <b>{f.fmtDate(r.lastDay)}</b>
            </>
          )}
          . Here you find all the rules chosen by the Master for this season; to understand how each rule works there&apos;s the{" "}
          <Link href="/guida" className="text-gold hover:underline">
            general Guide
          </Link>
          .
        </p>
        {r.mine && !r.isMaster && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {r.mine.plays ? <span className="font-display text-sm font-semibold text-gain">✓ You&apos;re playing this season</span> : null}
            {r.mine.canJoin && <SeasonEntryButton seasonId={season.id} enrolled={false} name={season.name} />}
            {arena && !r.mine.plays && (
              <Link href="/clan" className="btn-ghost px-4 py-2 text-sm">
                🛡️ Clan →
              </Link>
            )}
          </div>
        )}
      </section>

      <div className="mt-8 space-y-8">
        {/* ---------- 1. Calendario ---------- */}
        <Section id="calendario" icon="/guide/calendar.svg" kicker="Season rules · 1" title="The calendar">
          <p>
            Each round&apos;s portfolio must be saved <b>by the deadline</b> (Italy time): it&apos;s bought at that day&apos;s close. The official results arrive
            every evening from <Pill tone="cyan">{r.officialTime}</Pill>.
            {season.fairTiming && " With No-Edge Pricing each exchange's stocks are locked as soon as their exchange closes (see «The special rules»)."}
          </p>
          <SessionsTable sessions={sessions} highlight={r.highlight} rebalancing={r.rebalancing} fairTiming={season.fairTiming} />
          {arena && r.deadline && (
            <p>
              🏟️ The Leader signs the clan up and picks the roster by <Pill tone="cyan">{f.fmtDateTimeRome(r.deadline)}</Pill> (the 1st portfolio deadline).
            </p>
          )}
          {more("stagione")}
        </Section>

        {/* ---------- 2. Portafoglio ---------- */}
        <Section id="portafoglio" icon="/guide/briefcase.svg" kicker="Season rules · 2" title="The portfolio">
          <ul className="space-y-2">
            <li>
              🧾 Exactly <Pill>{p.numStocks} stocks</Pill>, minimum weight 1%, in all{" "}
              {p.cashMaxPct > 0 ? (
                <>
                  between <b>{pct(100 - p.cashMaxPct)}%</b> and <b>100%</b> (the rest is cash)
                </>
              ) : (
                <b>100%</b>
              )}
              .
            </li>
            <li>
              💵 Starting capital <Pill tone="gain">{fmtMoney(C)}</Pill>
              {p.fxEnabled ? `, in ${moneyCurrency(p) === "EUR" ? "euros" : "dollars"} (currency effect on)` : ""}.
            </li>
            <li>
              🔁 Rebalancing in the last <b>{p.rebalanceDays} days</b> of each round, at most <Pill>{p.maxChanges} new stocks</Pill> compared with the portfolio in the
              race.
            </li>
            <li>
              ⚠️ No portfolio in round 1: <Pill tone="loss">−{pct(p.missingPenaltyPct)}%</Pill> ({fmtMoney(C)} → {fmtMoney(C * (1 - p.missingPenaltyPct / 100))})
              {arena ? ", which also weighs on the Clan Fund" : " and no prizes"}. From round 2 on, the previous round&apos;s portfolio is carried over.
            </li>
            {p.minMarketCap > 0 && (
              <li>
                🏢 Only stocks with a market cap of at least <Pill>{fmtUsdCap(p.minMarketCap, "en")}</Pill>.
              </li>
            )}
          </ul>
          {more("portafoglio")}
        </Section>

        {/* ---------- 3. Regole speciali ---------- */}
        <Section id="regole-speciali" icon="/guide/scales.svg" kicker="Season rules · 3" title="The special rules">
          <p>{r.specials.length ? <>Active in this season: <b>{r.specials.join(", ")}</b>.</> : <>No special rule is active in this season.</>}</p>
          <SpecialRules p={p} mode="season" locale="en" />
          {more("regole-speciali")}
        </Section>

        {arena ? (
          /* ---------- 4. Arena ---------- */
          <Section id="arena" icon="/clan/w01.svg" kicker="Season rules · 4" title="The Arena: the numbers of this challenge">
            <p>
              In this season <b>clans</b> compete: only the clan with the best Fund at the end of the season wins. <b>No prizes, no Bull of the Day, no cards.</b>{" "}
              With the same rules there&apos;s also the <b>individual ranking</b> of all the players in the race, each with their clan (Standings → «Players»): only
              performance counts and only the first wins, the <b>Arena Champion</b>.
            </p>
            <Sub>The quorum</Sub>
            <p>
              Each clan must have at least <Pill>{pct(season.arenaQuorumPct)}%</Pill> of the players of the largest clan (never fewer than 2). The table:
            </p>
            <div className="border border-line md:overflow-x-auto" aria-label="Quorum table">
              <table className="data-table table-cards cards-3">
                <thead>
                  <tr>
                    <th>Largest clan</th>
                    <th>Minimum for the other clans</th>
                  </tr>
                </thead>
                <tbody>
                  {quorumTable(season.arenaQuorumPct).map((q) => (
                    <tr key={q.from}>
                      <td data-wide>{q.from === q.to ? `${q.from} players` : `${q.from} to ${q.to} players`}</td>
                      <td data-label="Minimum for the other clans" className="font-display font-semibold text-gold-bright">
                        {q.quorum}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Sub>What you see of the other clans</Sub>
            <p>
              Of the rival Funds you see, from the 1st race day, only the heaviest stocks up to <Pill>{pct(season.arenaVisiblePct)}%</Pill> of the value. The
              portfolios of the other clans&apos; players stay secret.
            </p>
            <Sub>📻 The Clan Radio</Sub>
            <p>
              Every clan in the race has its own private chat for this Arena: it switches on at the <b>start</b> (after the 1st portfolio deadline), all the
              clan&apos;s members write in it, the Master reads it and at the end of the Arena it stays read-only.
            </p>
            <Sub>The clans signed up</Sub>
            {r.clans.length ? (
              <ul className="grid gap-2 sm:grid-cols-2">
                {r.clans.map((c) => (
                  <li key={`clan-${c.clan.id}`} className="flex items-center gap-3 rounded-xl border border-line bg-bg/50 px-3 py-2">
                    <ClanBadge logo={c.clan.logo} size={36} />
                    <Link href={`/clan/${c.clan.id}`} className="font-display font-semibold text-ivory hover:text-gold-bright">
                      {c.clan.name}
                    </Link>
                    <span className="ml-auto text-sm text-muted">{c.roster.length} on the roster</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">No clan signed up yet.</p>
            )}
            {more("arena")}
          </Section>
        ) : (
          <>
            {/* ---------- 4. Premi ---------- */}
            <Section id="classifiche" icon="/guide/trophy.svg" kicker="Season rules · 4" title="The prizes">
              <p>
                At the end of each round prizes go to <Pill>{pct(p.rewardSharePct)}% of the players</Pill> in the race (at least 3, at most {p.rewards.length}): for
                example, with 10 players the top {paidPlaces(10, p.rewardSharePct, p.rewards.length)}.
              </p>
              <RewardsStrip p={p} locale="en" />
              <p>
                🐂 Bull of the Day:{" "}
                {p.dailyReward > 0 ? (
                  <>
                    <Pill tone="gain">{fmtMoney(p.dailyReward)}</Pill> to whoever makes the best result of each day.
                  </>
                ) : (
                  "not active in this season."
                )}
              </p>
              {more("classifiche")}
            </Section>

            {/* ---------- 5. Carte ---------- */}
            <Section id="carte" icon="/guide/dice.svg" kicker="Season rules · 5" title="This season's cards">
              {r.activeCards.length ? (
                <>
                  <p>
                    The Master has switched on{" "}
                    <b>{r.activeCards.length === CARD_TYPES.length ? "all the cards" : `${r.activeCards.length} cards out of ${CARD_TYPES.length}`}</b>. At most{" "}
                    <b>{MAX_PLAYED_PER_SESSION} cards used</b> in each round; the examples use this season&apos;s numbers.
                  </p>
                  <CardTiming p={p} mode="season" locale="en" />
                  <CardsGrid p={p} types={r.activeCards} locale="en" />
                  {spikeCardsIn(p) && <SpikeBox p={p} mode="season" locale="en" />}
                  {optionCardsIn(p) && <OptionsBox p={p} mode="season" locale="en" />}
                </>
              ) : (
                <p>There are no cards in this season.</p>
              )}
              {more("carte")}
            </Section>
          </>
        )}

        {/* ---------- Confronti ---------- */}
        <Section id="confronti" icon="/guide/chart.svg" kicker={`Season rules · ${arena ? 5 : 6}`} title="The comparisons">
          <p>
            📊 Benchmarks (out of the race): {r.benchmarks.length ? <b>{r.benchmarks.join(", ")}</b> : "none in this season"}.
          </p>
          {p.factorTeam !== "off" && !arena && (
            <>
              <p>
                🧭 <b>Factor Team</b> ({p.factorTeam === "hold" ? "Buy & hold" : "Rebalance"}): ten portfolios outside the competition, one per strategy, with {p.numStocks} stocks each.{" "}
                {p.factorTeam === "hold"
                  ? "They are bought with round 1, at the same closing prices as the players, and held until the end."
                  : `At every deadline they sell and buy again at the same closing prices as the players, with at most ${p.maxChanges} changes.`}{" "}
                The portfolios are visible after each round is bought. The name opens the profile.
              </p>
              <FactorShortList locale="en" />
            </>
          )}
          <p className="flex items-center gap-2">
            <FundIcon size={22} />
            {arena ? (
              <span>
                Each clan has its own <b>Fund</b> (e.g. «Wolves Fund»): the sum of the roster&apos;s portfolios, penalties included.
              </span>
            ) : (
              <span>
                The <b>{season.name} Fund</b> puts together the portfolios of all the players, without cards: out of the race, only performance counts.
              </span>
            )}
          </p>
          {more("numeri")}
        </Section>

        {/* ---------- Tutti i parametri ---------- */}
        <Section id="parametri" icon="/guide/crown.svg" kicker={`Season rules · ${arena ? 6 : 7}`} title="All settings">
          <ParamsGrid
            p={p}
            startDate={season.startDate}
            arena={arena ? { quorumPct: season.arenaQuorumPct, visiblePct: season.arenaVisiblePct } : null}
            organizer={r.organizer}
            locale="en"
          />
          <Tip>The settings can be changed only until the 1st portfolio deadline (everyone taking part gets a message); after that only the benchmarks, until round 1 is bought.</Tip>
        </Section>
      </div>
    </>
  );
}
