// LA GUIDA GENERALE IN INGLESE: stessi capitoli, stessi mattoni grafici e stessi valori di esempio della versione italiana (page.tsx).
// Quando cambia una regola, si aggiornano tutte e due.
import { FactorProfileCards } from "@/components/guide/FactorProfiles";
import { OpenOnHash } from "@/components/guide/OpenOnHash";
import Link from "@/components/Link";
import { LIVE_FROM } from "@/lib/schedule";
import { CARD_TYPES, MAX_PLAYED_PER_SESSION } from "@/lib/cards-catalog";
import { makeFormat } from "@/lib/format";
import { moneyCurrency } from "@/lib/fx";
import { FundIcon } from "@/components/FundPanel";
import { Example, Illo, Pill, Section, Sub, Tip, pct as pctOf } from "@/components/guide/GuideBits";
import { CardTiming, CardsGrid, OptionsBox, RewardsStrip, SpecialRules, SpikeBox, type GuideParams } from "@/components/guide/GuideRules";

const f = makeFormat("en");
const pct = (v: number) => pctOf(v, "en");

export const TOC_EN = [
  ["in-breve", "In 30 seconds"],
  ["stagione", "Season, rounds and times"],
  ["portafoglio", "The portfolio"],
  ["ribilanciamento", "Rebalancing"],
  ["regole-speciali", "Special rules"],
  ["classifiche", "Standings and prizes"],
  ["carte", "The cards"],
  ["numeri", "Reading the numbers"],
  ["sito", "Using the site"],
  ["arena", "Take Profit Arena"],
  ["faq", "FAQ"],
] as const;

type Props = { p: GuideParams; loggedIn: boolean; schedule: { officialTime: string; checkTimes: string[] } };

/** Copertina e «Prima di cominciare» */
export function GuideIntroEn({ p, loggedIn }: Props) {
  const fmtMoney = f.moneyFmt(moneyCurrency(p));
  const C = p.initialCapital;
  return (
    <>
      <section className="panel relative overflow-hidden p-6 sm:p-10">
        <div className="grid items-center gap-8 md:grid-cols-[1.3fr_1fr]">
          <div>
            <p className="kicker">The trader&apos;s guide</p>
            <h1 className="headline mt-2 text-4xl sm:text-5xl">Welcome to FantaStock Exchange</h1>
            <p className="mt-4 text-lg text-ink/85">
              The stock market among friends where you win glory, teasing and <b className="text-gold-bright">fake money</b>. Nobody risks real money: the
              capital is virtual, but the stock prices are <b>real</b>, taken from exchanges all over the world.
            </p>
            <p className="mt-3 text-muted">Read the chapters in order: each one adds a piece. In 10 minutes you know it all.</p>
          </div>
          <div className="relative mx-auto flex h-48 w-full max-w-xs items-center justify-center">
            <div className="absolute left-2 top-4 -rotate-6 rounded-2xl border border-gain/40 bg-gradient-to-b from-[#0f5c3e] to-[#08311f] p-4">
              <Illo src="/avatars/a-bull.svg" size={88} alt="The Bull" />
              <div className="mt-1 text-center font-display text-xs uppercase tracking-widest text-gain">Bull ▲</div>
            </div>
            <div className="absolute bottom-2 right-2 rotate-6 rounded-2xl border border-loss/40 bg-gradient-to-b from-[#6b1d2e] to-[#350b15] p-4">
              <Illo src="/avatars/a-bear.svg" size={88} alt="The Bear" />
              <div className="mt-1 text-center font-display text-xs uppercase tracking-widest text-loss">Bear ▼</div>
            </div>
          </div>
        </div>
      </section>

      <section className="panel mt-8 border-gold/50 p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center">
            <Illo src="/guide/crown.svg" size={40} />
          </span>
          <div className="flex-1">
            <p className="kicker">Before you start</p>
            <h2 className="headline text-2xl sm:text-3xl">The Master chooses the season&apos;s rules</h2>
          </div>
          <span className="border border-gold/50 bg-gold/10 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-gold-bright">Example values</span>
        </div>
        <p className="mt-4 text-[17px] text-ink/90">
          This is the <b>general guide</b>: the game is always the same, but for each season the Master picks some numbers and which rules to switch on. Here
          the examples use <b>example values</b>, which in the text are <Pill>highlighted like this</Pill>. The real rules and numbers of each season are in its{" "}
          <b>Season rules</b>
          {loggedIn ? <>: open them from the tabs at the top of the page.</> : <>, which you see once you&apos;ve signed in.</>}
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(
            [
              ["/guide/briefcase.svg", "Portfolio", `${p.numStocks} stocks`, `Up to ${p.maxChanges} changes at each rebalancing.`],
              ["/guide/calendar.svg", "Rounds", `${p.numSessions} ×${p.sessionDays} trading days`, `${f.approxDuration(p.seasonDays)} in all.`],
              ["/guide/moneybag.svg", "Starting capital", fmtMoney(C), "Virtual dollars (or euros, with the currency effect), the same for everyone."],
              ["/guide/trophy.svg", "Prizes", `1st ${fmtMoney(p.rewards[0])}`, p.dailyReward > 0 ? `Plus ${fmtMoney(p.dailyReward)} for the Bull of the Day.` : "Bull of the Day not active."],
              ["/guide/dice.svg", "Cards", `${CARD_TYPES.length} cards`, "The Master chooses which ones to switch on: see chapter 7."],
              ["/guide/scales.svg", "Special rules", "4 to switch on", "The Master chooses whether to switch them on: chapter 5."],
            ] as const
          ).map(([icon, label, value, note]) => (
            <div key={label} className="flex gap-3 rounded-xl border border-line bg-bg/60 p-3">
              <Illo src={icon} size={32} />
              <div className="min-w-0">
                <div className="font-mono font-semibold text-[10px] uppercase tracking-[0.1em] text-muted">{label}</div>
                <div className="font-display font-semibold text-gold-bright">{value}</div>
                <div className="text-xs text-muted">{note}</div>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm">
          <a href="#parametri" className="text-gold hover:underline">
            All the settings the Master chooses →
          </a>
        </p>
      </section>
    </>
  );
}

/** Gli 11 capitoli e la chiusura */
export function GuideChaptersEn({ p, loggedIn, schedule }: Props) {
  const fmtMoney = f.moneyFmt(moneyCurrency(p));
  const C = p.initialCapital;
  const rewards = p.rewards;
  const stake = C * 0.25;
  const penaltyValue = C * (1 - p.missingPenaltyPct / 100);
  const sessionsShown = Math.min(p.numSessions, 3);

  return (
    <>
      {/* ---------- 1. In breve ---------- */}
      <Section id="in-breve" icon="/guide/rocket.svg" kicker="Chapter 1" title="The game in 30 seconds">
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            ["/guide/briefcase.svg", "1. Build a portfolio", `Pick ${p.numStocks} stocks from any exchange and decide how much to put in each one. You have ${fmtMoney(C)} of virtual money.`],
            ["/guide/chart.svg", "2. The stocks really move", "Every evening the game takes the real closing prices and works out what your portfolio is worth."],
            ["/guide/trophy.svg", "3. Win the rounds", `The season is split into rounds of ${p.sessionDays} trading days: the best players of each round take the prizes.`],
            ["/cards/jolly.svg", "4. Use the cards", "At the end of a round you win special cards to play in the next one and turn the standings upside down."],
          ].map(([icon, title, text]) => (
            <div key={title} className="flex gap-3 rounded-xl border border-line bg-bg/50 p-4">
              <Illo src={icon} size={40} />
              <div>
                <div className="font-display font-semibold text-ivory">{title}</div>
                <div className="text-[15px] text-muted">{text}</div>
              </div>
            </div>
          ))}
        </div>
        <p>
          At the end of the season <b className="text-gold-bright">two champions</b> are crowned: whoever won the most prizes and whoever grew their capital the
          most.
        </p>
      </Section>

      {/* ---------- 2. Stagione, sessioni e orari ---------- */}
      <Section id="stagione" icon="/guide/calendar.svg" kicker="Chapter 2" title="Season, rounds and times">
        <p>
          A <b>season</b> is a series of <b>rounds</b>, one after the other, like the match days of a league. Each round lasts{" "}
          <Pill>{p.sessionDays} trading days</Pill> ({f.approxDuration(p.sessionDays)}). In the <b>last {p.rebalanceDays} days</b> of each round you prepare the
          portfolio for the next one (<b>rebalancing</b>, chapter 4).
        </p>
        <Sub>Several seasons at once and signing up</Sub>
        <p>
          The Master can open <b>several seasons in parallel</b>, even with different rules. Each one is a race of its own: portfolios, cards, standings and prizes
          never mix. Each season has its own <b>Season rules</b> with the numbers chosen by the Master (at the top of this Guide, one tab per season). On the
          Dashboard, in the <b>«Active seasons»</b> panel, open a season with «＋» to see its rules and press <Pill>Join</Pill> on the ones you want (or on none):
          to the question «Sure you want to join?» answer «Yes» and you go straight to that season&apos;s portfolio, or «Not yet...» and nothing happens. Once
          signed up, without a portfolio at the deadline you start with the penalty; until the race has started you can press <b>«Withdraw»</b>. Whoever joins
          after the race has started comes in from the next round, with the starting capital. At the top of <b>Portfolio, Cards and Standings</b> there are the{" "}
          <b>season tabs</b>, with your status in each one (deadline, cards to play): the highlighted one is the season you&apos;re working on, and one tap
          switches it for all the pages.
        </p>

        {/* linea del tempo illustrata */}
        <div className="overflow-x-auto rounded-xl border border-line bg-bg/60 p-4">
          <div className="flex min-w-[560px] items-stretch gap-1.5 text-center text-xs">
            <div className="flex w-24 shrink-0 flex-col justify-center rounded-lg border border-gold/50 bg-gold/15 p-2">
              <div className="font-display font-semibold text-gold-bright">Pre-season</div>
              <div className="text-muted">pick your 1st portfolio</div>
            </div>
            {Array.from({ length: sessionsShown }, (_, i) => (
              <div key={i} className="flex flex-1 flex-col overflow-hidden rounded-lg border border-line">
                <div className="bg-panel-2 py-1 font-display font-semibold text-ivory">Round {i + 1}</div>
                <div className="flex flex-1">
                  <div className="flex flex-1 items-center justify-center bg-gain/10 px-1 py-3 text-gain" style={{ flexGrow: p.sessionDays - p.rebalanceDays }}>
                    racing 📈
                  </div>
                  {i < p.numSessions - 1 && (
                    <div className="flex items-center justify-center bg-gold/15 px-1 py-3 text-gold-bright" style={{ flexGrow: p.rebalanceDays }}>
                      rebalance
                    </div>
                  )}
                </div>
              </div>
            ))}
            {p.numSessions > sessionsShown && (
              <div className="flex w-14 shrink-0 items-center justify-center rounded-lg border border-line text-lg text-muted">…</div>
            )}
            <div className="flex w-20 shrink-0 flex-col items-center justify-center rounded-lg border border-gold/50 bg-gold/10 p-2">
              <Illo src="/guide/trophy.svg" size={28} />
              <div className="font-display font-semibold text-gold-bright">Final</div>
            </div>
          </div>
        </div>

        <Sub>When you buy</Sub>
        <p>
          The portfolio must be <b>saved by the deadline</b>: the Wall Street close on the last day of the round, which is <Pill tone="cyan">22:00 Italy time</Pill>{" "}
          (21:00 for a couple of weeks a year, when Europe and the US don&apos;t change their clocks on the same day). The board on the Dashboard shows you the
          countdown.
        </p>
        <p>
          The stocks are bought at that day&apos;s <b>closing price</b> and stay put for the whole round (&quot;buy and hold&quot;). At the end of the round
          everything is &quot;sold&quot; at the close of the last day and, at the same moment, the next round&apos;s portfolio is bought.
        </p>
        <Example title="Your capital carries over from round to round">
          You finish round 1 at {fmtMoney(C * 1.05)} (<Pill tone="gain">+5%</Pill>)? You play round 2 with {fmtMoney(C * 1.05)}. Gains and losses add up over the
          whole season.
        </Example>

        <Sub>When you see the results</Sub>
        <ul className="space-y-2">
          <li>
            🌙 The <b>official results</b> arrive every evening after the Wall Street close (from <Pill tone="cyan">{schedule.officialTime}</Pill>) and are checked
            again the next day{schedule.checkTimes.length ? ` (at ${schedule.checkTimes.join(" and at ")})` : ""}, in case Yahoo publishes some prices late.
          </li>
          <li>
            📸 During the day, <b>every 15 minutes</b> from {LIVE_FROM}, portfolios and standings are updated with the <b>live prices</b> (label “📸
            Provisional”). Prizes, Bull of the Day and cards only count on the official evening values.
          </li>
          <li>
            ⏸ In the live snapshot a stock whose exchange <b>hasn&apos;t opened yet</b> today (e.g. Wall Street before 15:30) or is <b>closed for a holiday</b> has
            its price stuck at the last close: its 1D, SSTD and FXSTD are <b>greyed out with ⏸</b> (the meaning of the symbol is written under the stock table).
            With the first snapshot after the open they&apos;re valid again like the others.
          </li>
          <li>
            🗽 Only the <b>days when the New York Stock Exchange is open</b> count: weekends and US holidays don&apos;t exist in the game. If New York is open but
            the exchange of one of your foreign stocks is closed, that stock stays still (0%).
          </li>
          <li>🔒 The other players&apos; portfolios stay <b>secret</b> until the round starts; after that you see them from their player page.</li>
        </ul>
      </Section>

      {/* ---------- 3. Portafoglio ---------- */}
      <Section id="portafoglio" icon="/guide/briefcase.svg" kicker="Chapter 3" title="Your portfolio">
        <ul className="space-y-2">
          <li>
            🧾 Exactly <Pill>{p.numStocks} stocks</Pill>, not one more, not one less.
          </li>
          <li>
            ⚖️ For each one you choose the <b>weight</b> as a percentage: at least <b>1%</b>, and the total must be <b>100%</b> (if the Master allows cash, it can be
            less: the rest is cash, chapter 5).
          </li>
          <li>
            🌍 Only <b>stocks</b> (no ETFs, funds or bonds), but from <b>any exchange</b>: Milan, New York, Tokyo, Paris…
          </li>
          <li>
            💵 You start with <Pill tone="gain">{fmtMoney(C)}</Pill> of virtual money. Stocks can also be bought &quot;in bits&quot;, so the weights are respected to
            the cent.
          </li>
          <li>🏷️ Give your portfolio a <b>name</b>: it&apos;s what the others will see in the standings.</li>
        </ul>
        <Example title="Example">
          Put Apple at <b>25%</b>: you invest {fmtMoney(stake)}. If Apple rises <Pill tone="gain">+10%</Pill>, that part is worth {fmtMoney(stake * 1.1)} and your
          portfolio gains {fmtMoney(stake * 0.1)}, that is <b>+2.5%</b> in all.
        </Example>
        <Tip icon="/guide/globe.svg">
          For foreign stocks what counts is the price change <b>in their own currency</b> (euro, yen…): the exchange rate doesn&apos;t count. If Ferrari rises 3%
          in Milan, for the game it made +3%, full stop. The exception is a season in which the Master switches on the{" "}
          <a href="#effetto-cambio" className="text-gold hover:underline">
            currency effect
          </a>
          .
        </Tip>
      </Section>

      {/* ---------- 4. Ribilanciamento ---------- */}
      <Section id="ribilanciamento" icon="/guide/cycle.svg" kicker="Chapter 4" title="Rebalancing">
        <p>
          In the last <b>{p.rebalanceDays} days</b> of each round you prepare the next round&apos;s portfolio. You can change it and save it as many times as you
          like: <b>the last version saved</b> before the deadline is the one that counts. Whatever you do doesn&apos;t touch the round in progress.
        </p>
        <ul className="space-y-2">
          <li>
            🔁 You can replace at most <Pill>{p.maxChanges} stocks</Pill> compared with the portfolio in the race; the weights you can change as you like.
          </li>
          <li>
            🍀 Exception: a stock with the <b>Lucky Shot</b> (it spiked, chapter 7, if the card is active) must stay, with a weight no lower than the current one.
            The editor marks it with the padlock 🔒.
          </li>
        </ul>
        <Example title="Example">
          In the race you have <b>Apple, Ferrari, Eni, Toyota</b>. For the next round you save <b>Apple, Ferrari, Eni, Nvidia</b> with different weights: that&apos;s{" "}
          <Pill>1 change</Pill> (Toyota → Nvidia). The editor marks every new stock, so you always know how many changes you&apos;ve used.
        </Example>

        <Sub>If you forget</Sub>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-loss/40 bg-loss/5 p-4">
            <div className="font-display font-semibold text-loss">First round</div>
            <p className="mt-1 text-[15px]">
              No portfolio = <b>penalty</b>: you lose <Pill tone="loss">{p.missingPenaltyPct}%</Pill> of your capital ({fmtMoney(C)} → {fmtMoney(penaltyValue)}), you
              end up at the bottom of the standings and get no prizes.
            </p>
          </div>
          <div className="rounded-xl border border-gain/40 bg-gain/5 p-4">
            <div className="font-display font-semibold text-gain">From the second one on</div>
            <p className="mt-1 text-[15px]">
              No drama: the game <b>carries your portfolio over</b> (same stocks, same weights) and buys it again at the new prices.
            </p>
          </div>
        </div>
        <Tip icon="/guide/handshake.svg">
          Joining after the season has started? You come in from the <b>next round</b> with the starting capital, no penalty.
        </Tip>
      </Section>

      {/* ---------- 5. Regole speciali ---------- */}
      <Section id="regole-speciali" icon="/guide/scales.svg" kicker="Chapter 5" title="The season's special rules">
        <p>
          The Master can switch four rules on or off for each season: here they&apos;re all explained, with example values. Which ones apply in a season is in
          its <b>Season rules</b>.
        </p>

        <SpecialRules p={p} mode="general" locale="en" />

        <Sub>The settings the Master chooses</Sub>
        <div id="parametri" className="grid scroll-mt-28 gap-3 sm:grid-cols-2">
          {(
            [
              ["Start and length", "start date, trading days of the season and of each round (at least 2 rounds of 2 days)"],
              ["Rebalancing", `how many days before the end of each round (e.g. ${p.rebalanceDays})`],
              ["Stocks per portfolio", `how many (e.g. ${p.numStocks}) and how many changes at each rebalancing (e.g. ${p.maxChanges})`],
              ["Starting capital", `the same for everyone (e.g. ${fmtMoney(C)})`],
              ["Round 1 penalty", `for whoever doesn't hand one in (e.g. −${pct(p.missingPenaltyPct)}%)`],
              ["Placement prizes", `the table and the share of winners (e.g. ${pct(p.rewardSharePct)}%)`],
              ["Bull of the Day", `the prize for each day (e.g. ${fmtMoney(p.dailyReward)}), or off`],
              ["Cards", `which of the ${CARD_TYPES.length} to switch on, with the values for Parachute, spikes and options`],
              ["Special rules", "No-Edge Pricing, Interest-bearing cash, Currency effect (base currency), Minimum market cap"],
              ["Benchmarks", "the comparison portfolios (indices, ETFs, great investors)"],
              ["Factor Team", "ten portfolios outside the competition, one per strategy: off, Buy & hold or Rebalance"],
              ["Mode", "classic season or Take Profit Arena (in clans, chapter 10)"],
              ["Test season", "to try out the game: it stays in the Hall of Fame with the «test» label"],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="rounded-lg border border-line bg-bg/60 px-3 py-2">
              <div className="font-mono font-semibold text-[10px] uppercase tracking-[0.1em] text-muted">{label}</div>
              <div className="text-[15px] text-ink/90">{value}</div>
            </div>
          ))}
        </div>
        <Sub>Who organizes the seasons and until when they can change</Sub>
        <p id="organizzatori" className="scroll-mt-28">
          Seasons are opened by the <b>Master</b> or by a <b>⭐ Privilege</b> player: every player starts as Privilege and the Master can take this status away
          (and give it back). A Privilege player opens their own seasons, of any type, from the <b>Organize</b> page (you find it in the Profile and on the
          Dashboard; at most 2 open at once) and keeps playing like everyone else; the game&apos;s admin functions stay with the Master, who can also edit or
          delete the players&apos; seasons. Everyone&apos;s status (Ordinary or Privilege) is written in their Profile.
        </p>
        <p>
          A season&apos;s settings can be <b>changed until the 1st portfolio deadline</b> (for example dates and length): everyone taking part gets a message and the Season
          rules are updated. Sign-ups, clan rosters and portfolios already saved stay; only if your portfolio no longer meets the new rules (for example the
          number of stocks changes) is it cancelled, and you get a message to redo it in time. After the deadline the settings don&apos;t change any more.
        </p>
      </Section>

      {/* ---------- 6. Classifiche e premi ---------- */}
      <Section id="classifiche" icon="/guide/trophy.svg" kicker="Chapter 6" title="Standings and prizes">
        <p>
          In each round the winner is whoever has the <b>highest % performance</b> (not whoever has the most money: skill counts, not the capital piled up). Prizes
          are virtual money, kept apart from the portfolio, and they come in two kinds.
        </p>
        <Sub>1. Placement prizes (at the end of the round)</Sub>
        <p>
          A &quot;Formula 1 style&quot; table: winning is worth a lot, but those who finish near the top take something home too. The prizes go to{" "}
          <Pill>{pct(p.rewardSharePct)}% of the players</Pill> in the race (at least 3, at most {rewards.length}); the Master chooses table and share.
        </p>
        <RewardsStrip p={p} locale="en" />
        <Sub>2. 🐂 Bull of the Day (every day)</Sub>
        <p>
          Every race day whoever makes the <b>best result of the day</b> takes <Pill tone="gain">{fmtMoney(p.dailyReward)}</Pill> in full (the Master can also
          switch it off). Even those far from the podium can get noticed. In a tie everyone gets the full prize.
        </p>
        <Sub>The season&apos;s two champions</Sub>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex gap-3 rounded-xl border border-gold/40 bg-gold/5 p-4">
            <Illo src="/guide/medal.svg" size={40} />
            <div>
              <div className="font-display font-semibold text-gold-bright">Reward Champion</div>
              <div className="text-[15px] text-muted">Whoever has collected the most prizes by the end of the season (placement + Bull of the Day).</div>
            </div>
          </div>
          <div className="flex gap-3 rounded-xl border border-gain/40 bg-gain/5 p-4">
            <Illo src="/guide/chart.svg" size={40} />
            <div>
              <div className="font-display font-semibold text-gain">Performance Champion</div>
              <div className="text-[15px] text-muted">Whoever grew their capital the most from the start to the end of the season.</div>
            </div>
          </div>
        </div>
        <p className="text-[15px] text-muted">
          The standings, the benchmarks (the comparison portfolios) and the Season Fund are explained in chapter 8, «Reading the numbers».
        </p>
      </Section>

      {/* ---------- 7. Carte ---------- */}
      <Section id="carte" icon="/guide/dice.svg" kicker="Chapter 7" title="The cards">
        <p>
          Cards are there to turn the standings upside down. The golden rule is the one from racing video games: <b>weapons to the chasers, defence to the
          leaders</b>. The Master chooses which ones to switch on for each season (you find them in the Season rules). Yours are on the <b>Cards</b> page, where
          each one also has its explanation with an example using the season&apos;s numbers.
        </p>
        <Sub>The rules for all cards</Sub>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            You win them <b>at the end of a round</b> (based on the standings) and use them <b>only in the next round</b>: if you don&apos;t use them, they expire.
          </li>
          <li>
            Each card goes to <b>a single player</b>; at most <b>2 cards in hand</b> (if you win more, the card passes to the next player).
          </li>
          <li>
            At most <b>{MAX_PLAYED_PER_SESSION} cards used in each round</b>, however many cards you have (Shield and Lucky Shot are automatic and don&apos;t
            count): if you have 3 cards and use 2, the third expires.
          </li>
          <li>
            Attacks (Virus, Freeze) only hit <b>whoever is ahead of you</b> in the round standings, and each player takes at most <b>one successful attack</b>{" "}
            per round.
          </li>
        </ul>
        <CardTiming p={p} mode="general" locale="en" />

        <Sub>The cards one by one</Sub>
        <CardsGrid p={p} locale="en" />
        <SpikeBox p={p} mode="general" locale="en" />
        <OptionsBox p={p} mode="general" locale="en" />
        <p className="text-[15px] text-muted">
          In the portfolio every stock touched by a card shows its icon (🃏 🪂 🧊 🔧 🏹 🍀) and, in small print, the stock&apos;s real change. All the moves end
          up in the news.
        </p>
      </Section>

      {/* ---------- 8. Leggere i numeri ---------- */}
      <Section id="numeri" icon="/guide/chart.svg" kicker="Chapter 8" title="Reading the numbers">
        <Sub>The portfolio columns</Sub>
        <ul className="space-y-2">
          <li>
            <b>1D</b>: the stock&apos;s change since the last close (on the first day: since the purchase price).
          </li>
          <li>
            <b>SSTD</b>: the change since the start of the round. In the portfolio it also counts the cards (in small print you see the stock&apos;s real change).
          </li>
          <li>
            <b>FXSTD</b> (only with the currency effect): the part of the change due to the exchange rate since purchase (already included in 1D and SSTD). Under
            the prices, in small print, the purchase rate and today&apos;s.
          </li>
          <li>✎ A price corrected by the Master (Yahoo got it wrong or didn&apos;t have it) has this mark, and the correction is announced in the news.</li>
        </ul>

        <Sub>The ledger in the Standings</Sub>
        <p>
          For each player you find the performance <b>without cards</b>, the card effect, the final performance, the placement prizes and the Bull of the Day
          prizes, round by round and for the whole season.
        </p>

        <Sub>The Rebalancing log</Sub>
        <p>
          Under the portfolio, at each new round (and when you use the Transfer Window) it shows the stocks dropped, the new ones and the changed weights, with
          the <b>contribution</b> of the outgoing part to the season performance, in %. For other players it only appears once the round has started.
        </p>
        <Example title="Example">
          Capital {fmtMoney(100_000)}, Apple at 30% gains {fmtMoney(3_000)} in round 1. In round 2 you bring it down to 20%: a third goes out, so the contribution
          of the outgoing part is <b>+1.00%</b> ({fmtMoney(1_000)} out of {fmtMoney(100_000)}). The other {fmtMoney(2_000)} stay «accrued» on Apple for the
          following rebalancings.
        </Example>

        <Sub>The round-by-round report</Sub>
        <p>
          On every player&apos;s page, under the Rebalancing log, there is the <b>report of all their rounds</b>: for each stock the purchase and latest price,
          the change (with the currency effect, if the season has it), the gain and the <b>contribution</b> to the round result, plus a day-by-day view. Values
          are <b>with cards</b>, like the SSTD column: the contributions add up to the round return. At the top, the season-to-date result, which is the round
          returns multiplied together. For other players the same rules as the Rebalancing log apply (only rounds already started; in the Arena only clanmates).
        </p>

        <Sub>📊 The benchmarks: did you beat the big names?</Sub>
        <p>
          The Master can add some <b>benchmarks</b> for comparison: an index (e.g. the S&amp;P 500), an ETF, the favourite stocks of great investors like Warren
          Buffett (from the 13F form filed with the SEC) or a portfolio picked by the Master. You recognize them by the dashed frame and the name in italics; in
          the charts they&apos;re dashed ivory lines, hidden at first («Benchmark» button). They&apos;re <b>out of the race</b>: no prizes, no cards, they take
          no places from anyone. They&apos;re bought with round 1 and stay put until the end of the season.
        </p>

        <div id="factor-team" className="scroll-mt-28 space-y-4">
          <Sub>🧭 The Factor Team: ten strategies, ten characters</Sub>
          <p>
            Whoever organizes the season can switch on the <b>Factor Team</b>: ten portfolios outside the competition, one per strategy, with the same number of
            stocks as the players. They pick their own stocks with a fixed rule. In <b>Buy &amp; hold</b> mode they buy with round 1 and stay put; in{" "}
            <b>Rebalance</b> mode they sell and buy again at every deadline, at the same closing prices as the players. They decide the night before, so they know
            nothing more than you do.
          </p>
          <p>
            In the standings they appear with the «Factor Team» button. Their portfolios are visible after each round is bought, with who comes in, who goes out
            and why. If market data is missing at the start, the factor joins at the following deadline with the starting capital, and a note says so. Tap a name
            to meet them.
          </p>
          <OpenOnHash />
          <FactorProfileCards locale="en" />
        </div>

        <Sub>
          <FundIcon size={22} /> The Season Fund: all of us together
        </Sub>
        <p>
          The <b>Fund</b> puts together the portfolios of all the players in the race, each with their own capital, without cards: it&apos;s as if the group had
          one big fund. It&apos;s out of the race and only performance counts; you find it in a golden panel in the Standings and in the Hall of Fame.
        </p>
        <Example title="Example">
          Anna has {fmtMoney(100_000)} with Apple 50% and Eni 50%, Bruno {fmtMoney(100_000)} all on Apple. The Fund is worth {fmtMoney(200_000)}: Apple 75%, Eni
          25%. If Apple makes +10% and Eni −4%, Anna makes +3%, Bruno +10% and the Fund +6.5%.
        </Example>
      </Section>

      {/* ---------- 9. Uso del sito ---------- */}
      <Section id="sito" icon="/guide/phone.svg" kicker="Chapter 9" title="Using the site">
        <div className="rounded-xl border border-line bg-bg/60 p-5">
          <div className="mb-3 font-display text-sm font-semibold uppercase tracking-widest text-gold">Your first portfolio in 5 moves</div>
          <ol className="space-y-2">
            {[
              "Open “Portfolio” from the menu (or the golden button on the Dashboard).",
              "In the search box type a name, for example “Ferrari”, and tap the stock you want. Repeat until you have all the stocks.",
              "Adjust the weights with the sliders, or press “Equal weights” to split them evenly.",
              "Write a name for the portfolio.",
              "Press “Save the portfolio”: when “✓ Saved” appears you're in the race. You can change it until the deadline.",
            ].map((s, i) => (
              <li key={i} className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gold font-display text-sm font-bold text-bg">{i + 1}</span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
        </div>
        <p>The menu pages:</p>
        <div className="grid gap-3 md:grid-cols-2">
          {[
            ["/avatars/a-bull.svg", "Dashboard", "The board with the countdowns, the live podium, your position, the summary of your portfolio, your cards and the news."],
            ["/guide/briefcase.svg", "Portfolio", "Build and save your portfolio; see the one in the race with the chart and the performance of each stock, and the log of your rebalancings."],
            ["/guide/trophy.svg", "Standings", "The round (podium, race chart), the season by prizes and by performance, and the stock standings."],
            ["/guide/medal.svg", "Hall of Fame", "Past seasons with their champions (and, for Arenas, the winning clan and the winner of the individual ranking); in the «Players» tab each player's career stats: titles, wins, podiums, return and risk."],
            ["/avatars/a-wolf.svg", "A player's page", "Tap a nickname: portfolio (from the 1st race day), season chart, history and career stats. If they play in several seasons, choose which one at the top: each panel says which season it's about."],
            ["/clan/w01.svg", "Clan", "The Take Profit Arena clans: create yours (it's born straight away, no approval needed) or join an existing one; the Leader changes name, motto and crest, signs the clan up for Arenas and picks the roster."],
            ["/cards/jolly.svg", "Cards", "Your cards, with the explanation and an example for each one. Before confirming you see the days covered; Shield and Lucky Shot work on their own."],
            ["/guide/bell.svg", "Messages", "The bell at the top, with the number of messages to read: new seasons, reminders on the portfolio deadline day, portfolio carried over or penalty, cards won, attacks taken or blocked, news from your clan."],
            ["/guide/key.svg", "Profile", "Change your avatar (even with your own photo), your password, your security question and your language."],
            ["/guide/bulb.svg", "About", "At the bottom of every page: who created the game, the site version and what's new in each version."],
            ["/guide/search.svg", "Player pages", "Click a name in any standings: stats, trophies, history and, once the round has started, their portfolio."],
          ].map(([icon, title, text]) => (
            <div key={title} className="flex gap-3 rounded-xl border border-line bg-bg/50 p-4">
              <Illo src={icon} size={40} />
              <div>
                <div className="font-display font-semibold text-ivory">{title}</div>
                <div className="text-[15px] text-muted">{text}</div>
              </div>
            </div>
          ))}
        </div>
        <Tip icon="/guide/crown.svg">
          The <b>Master</b> (the first to sign up) runs the game: opens the seasons, decides their rules and helps anyone with account problems. The Master
          doesn&apos;t play: no portfolio, cards or standings.
        </Tip>
      </Section>

      {/* ---------- 10. Take Profit Arena ---------- */}
      <Section id="arena" icon="/clan/w01.svg" kicker="Chapter 10" title="The Take Profit Arena: playing in clans">
        <p>
          The <b>Take Profit Arena</b> is a season mode chosen by the Master. It&apos;s not individuals who compete but <b>clans</b>: each player on the roster
          plays their own game with the usual rules (portfolio, rebalancing, prices), and the <b>Clan Fund</b> (e.g. «Wolves Fund») is the sum of the
          roster&apos;s portfolios, penalties included. <b>Only performance</b> counts: no prizes, no Bull of the Day, no cards. <b>Only the clan</b> with the best
          Fund at the end of the season wins: there&apos;s no 2nd or 3rd place. Together with the winning clan, its <b>Top 3 Contributors</b> go into the Hall of
          Fame: the players who brought the most points to the Fund.
        </p>
        <p>
          There&apos;s also an <b>individual ranking</b> of all the players in the race, each with their clan (Standings → «Players»), with the same rules: only the
          performance of your own portfolio counts, it updates during the race with the live snapshot too, and <b>only the first wins</b> (no 2nd or 3rd place).
          With equal returns the contribution to the Fund counts; whoever has a penalty goes to the bottom. The winner goes into the Hall of Fame as{" "}
          <b>Arena Champion</b>. Under the ranking you find the <b>round&apos;s race</b> (round return, last day and value of each player), the returns{" "}
          <b>round by round</b> and the <b>chart of the portfolios day by day</b>, all from 0% at the start of the season.
        </p>
        <p className="text-[15px] text-muted">
          Here are the rules of all Arenas, with the suggested shares. An Arena&apos;s real shares (quorum, visible part of the rival Fund), the deadline to sign
          the clan up and the clans already signed up are in that Arena&apos;s <b className="text-ink">Season rules</b>.
        </p>
        <Sub>The clan</Sub>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            In the <b>Clan</b> menu you find the list of clans: «Details» opens a clan&apos;s page (members and the clan&apos;s Hall of Fame), «Join» signs you up
            after a confirmation. With «Create a clan» you choose name, motto and crest and the clan is <b>born straight away</b>, no approval needed: whoever
            creates it is the <b>Leader</b> and can change name, motto and crest whenever they like from the clan page («✏️ Edit name, motto and crest»). The Master
            gets a message for each new clan and can disband it if needed. If you&apos;re already in a clan, the Clan menu takes you straight to its page.
          </li>
          <li>
            <b>One role per player</b>: you&apos;re the Leader of a clan <i>or</i> a member of a clan. To become a Leader (by creating a new clan) you first have to
            leave the clan you&apos;re in; a Leader who wants to leave first passes the role to a teammate (who becomes Leader, and they become a member) or
            disbands the clan.
          </li>
          <li>
            Each player is in a single clan (at most 20 per clan). You can <b>always</b> create or join a clan, even with an Arena open (whoever joins after the 1st
            portfolio deadline doesn&apos;t play that Arena). Whoever is on the <b>roster</b> of an open Arena stays in the clan until it ends, and a signed-up clan
            can&apos;t be disbanded.
          </li>
          <li>The Leader signs the clan up for the Arena and picks the <b>roster</b> (by default all members) until the 1st portfolio deadline.</li>
          <li>
            The Clan Fund is complete only when <b>the whole roster</b> has saved its portfolio. In the Arena Portfolio, at the top, there&apos;s the roster table:
            for each teammate whether they&apos;ve entered (or rebalanced) the round&apos;s portfolio; the Leader can press <b>«Nudge»</b> to send them a message
            (at most one an hour). On the Dashboard you see the situation of all clans: complete Funds and clans not signed up yet.
          </li>
        </ul>
        <Sub>The quorum (the fairness table)</Sub>
        <p>
          The Arena only starts with at least <b>2 clans</b>. To keep the challenge fair, each clan must have at least a share of the players of the largest clan
          (the Master chooses it: suggested <b>40%</b>, never fewer than 2 players). With 40%: up to 5 players 2 are enough, from 6 to 7 you need 3, from 8 to 10
          you need 4, and so on up to 8 out of 20. If a clan is below the quorum the Leader sees it straight away and can&apos;t sign it up; a player on the
          roster <b>can&apos;t withdraw</b> if the clan would drop below the quorum. At the deadline clans below the quorum stay out (no penalty); if fewer than 2
          clans are left the Arena doesn&apos;t start and the Master relaunches it with a new date or deletes it.
        </p>
        <Sub>What you can see</Sub>
        <p>
          Clan teammates see each other as usual. The portfolios of the other clans&apos; players stay <b>secret</b>: of their Fund you see, from the 1st race day,
          only the heaviest stocks up to the share chosen by the Master (suggested 50% of the value). On your clan&apos;s page there&apos;s the <b>war room</b>: the
          Fund race, the day-by-day chart, each teammate&apos;s contribution and the Fund breakdown, with under each stock who holds it (their share of the weight
          in the Fund and their share of the stock). In the individual ranking you see everyone&apos;s results, never the other clans&apos; stocks.
        </p>
        <Tip>
          A player&apos;s contribution is the part of the Fund&apos;s performance they brought (in points): whoever has more capital and earns more weighs more,
          and the sum of the contributions is exactly the Fund&apos;s performance. A penalty is a negative contribution for the whole clan.
        </Tip>
        <Sub>📻 The Clan Radio</Sub>
        <p>
          Every clan in the race has its own <b>Radio</b>: the clan&apos;s private chat for that Arena. You open it from the clan page («📻 Clan Radio») and, in
          short form, from the Arena Portfolio, where you read the latest messages and reply on the fly. All the clan&apos;s members write in it (even those not
          on the roster); other clans never see it; the <b>Master</b> reads it and can delete messages, but doesn&apos;t write.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            It switches on only when the <b>Arena starts</b>, after the 1st portfolio deadline: before the start nobody can pass portfolios around.
          </li>
          <li>Messages up to 500 characters, one every 5 seconds; everyone can delete their own. The Leader can pin a message at the top (teammates get a notice).</li>
          <li>New messages are counted in the menu, next to «Clan» (e.g. «Clan (2)»); the open page updates itself every 20 seconds.</li>
          <li>
            At the end of the Arena the Radio stays <b>read-only</b> (you find it in the clan&apos;s Hall of Fame); the Master can delete it. If the clan is
            disbanded, its Radios are deleted.
          </li>
        </ul>
      </Section>

      {/* ---------- 11. FAQ ---------- */}
      <Section id="faq" icon="/guide/question.svg" kicker="Chapter 11" title="FAQ">
        <div className="space-y-2">
          {[
            [
              "I forgot my password, what do I do?",
              "On the sign-in page press «Forgot your password?», enter your nickname and answer the security question you chose when you signed up: you pick a new password yourself (capitals, accents and spaces in the answer don't matter) and the Master gets a notice. If your account has no security question (accounts created before version 3.1), ask the Master: you'll get a temporary password and at your first sign-in you'll choose a new one; then add the question from your Profile. No email needed.",
            ],
            ["Why isn't the price in the editor the purchase price?", "In the editor you see the price right now (a few minutes late). The real purchase happens at the closing price on the deadline day."],
            ["Can I change my portfolio halfway through a round?", "No: the portfolio stays put until the end of the round and you change it at rebalancing. The only exception is the Transfer Window card."],
            ["I can't find a stock in the search.", "Try the English name or the exact symbol (e.g. ENI.MI for Eni in Milan, 7203.T for Toyota in Tokyo) and use “Add the exact symbol”. ETFs and funds aren't allowed."],
            ["When is the best time to play a card?", "The sooner you play it, the more days it covers: it's valid from the next trading day to the end of the round. Played on the evening you win it (or during the night, by 6:00) it's valid for the whole round. With No-Edge Pricing instead it starts from the first close of the stock's exchange after it's played: for a Wall Street stock playing it tonight or tomorrow afternoon is the same; for Asian stocks play it before dawn, otherwise it slips by a day."],
            ["Why can't I remove my Japanese stock any more?", "It happens in seasons with No-Edge Pricing: the Tokyo exchange has already closed and the purchase price is that close, already set. An exchange's stocks can only be changed before its close on the deadline day: the «Exchange clock» at the top of the Portfolio and the board on the Dashboard tell you, exchange by exchange and in Italy time, until when you can do it (the symbol's suffix tells you the exchange: .T = Tokyo)."],
            ["Where do I find my season's rules?", "In the Season rules: at the top of this Guide there's a tab for each open season (once you've signed in), and you also open them from the Dashboard, in the «Active seasons» panel."],
            ["Why can't I remove a stock from my portfolio?", "It has the padlock 🔒: it spiked while you held it and you got the Lucky Shot. At the next rebalancing it must stay, with a weight at least equal to the current one."],
            ["I got a card: what do I do?", "Open the Cards page: under the cards you find «How your cards work», with what to do and an example. The same help is in the notice on the Dashboard («How it works · example»)."],
            ["Why does my option cost more than someone else's?", "Because your portfolio moves more (higher volatility): the option is more likely to pay out, so it costs more. In the sheet, under «How this price was worked out», you find all the numbers of the calculation."],
            ["What are the rows with the dashed frame in the standings?", "They're the benchmarks: comparison portfolios chosen by the Master. They tell you whether you're beating the market, but they're out of the race."],
            ["Does the Master play?", "No: the Master organizes the race and doesn't take part. No portfolio, no cards, and not counted among the players."],
            ["What is the Privilege status?", "Every player has it from sign-up (the Master can take it away and give it back): a Privilege player can open their own seasons (Take Profit Arena too, at most 2 open at once) from the Organize page and change their settings until the 1st portfolio deadline. They keep playing like everyone else; the admin functions stay with the Master. Your status (Ordinary or Privilege) is in your Profile."],
            ["Can a season's rules change after I've saved my portfolio?", "Yes, but only until the 1st portfolio deadline: you get a message with the new rules. If your portfolio no longer meets them (for example the number of stocks changes) it's cancelled and the message asks you to redo it. After the deadline nothing changes any more."],
            ["Can I lose real money?", "Never. Everything is virtual: the only thing you can lose is face in front of your friends."],
            ["Can I play in English?", "Yes, once the Master has switched the languages on: choose it with the 🌐 globe at the top or in your Profile. Nicknames, season and clan names, mottos and Radio messages stay as they were written."],
          ].map(([q, a]) => (
            <details key={q} className="group rounded-xl border border-line bg-bg/50 px-4 py-3 open:border-gold/50">
              <summary className="cursor-pointer list-none font-semibold text-ivory marker:hidden">
                <span className="mr-2 text-gold transition group-open:rotate-90">▸</span>
                {q}
              </summary>
              <p className="mt-2 text-[15px] text-muted">{a}</p>
            </details>
          ))}
        </div>
      </Section>

      {/* ---------- Chiusura ---------- */}
      <section className="panel flex flex-col items-center gap-4 p-8 text-center">
        <div className="flex -space-x-3">
          {["a-wolf", "a-shark", "a-bull", "a-unicorn", "a-bear"].map((a) => (
            <span key={a} className="p-0.5">
              <Illo src={`/avatars/${a}.svg`} size={40} />
            </span>
          ))}
        </div>
        <h2 className="headline text-3xl">Ready to ring the bell?</h2>
        <p className="max-w-xl text-muted">Now you know it all. The rest is flair, nerve and a pinch of luck. May the best trader win!</p>
        {loggedIn ? (
          <Link href="/portafoglio" className="btn-primary">
            📈 Build your portfolio
          </Link>
        ) : (
          <Link href="/registrati" className="btn-primary">
            ✍ Sign up and play
          </Link>
        )}
      </section>
    </>
  );
}
