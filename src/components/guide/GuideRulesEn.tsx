// I TESTI DELLE REGOLE IN INGLESE (Guida generale e Regolamento): stessa struttura e stessi numeri di GuideRules.tsx.
// Quando cambia una regola, si aggiornano tutte e due. Si usano passando `locale="en"` ai componenti di GuideRules.
import { CARD_TYPES } from "@/lib/cards-catalog";
import { cardTexts, optionRule } from "@/lib/card-texts";
import { optionSchedule } from "@/lib/options";
import { makeFormat } from "@/lib/format";
import { moneyCurrency } from "@/lib/fx";
import { fmtUsdCap } from "@/lib/market-cap-rules";
import type { GuideMode, GuideParams } from "./GuideRules";
import { Example, Illo, Pill, Special, pct as pctOf } from "./GuideBits";

const f = makeFormat("en");
const pct = (v: number) => pctOf(v, "en");
const cap = (v: number) => fmtUsdCap(v, "en");
const cardEn = cardTexts("en");

export function activeSpecialsEn(p: GuideParams): string[] {
  return [
    p.fairTiming && "No-Edge Pricing",
    p.cashMaxPct > 0 && "Interest-bearing cash",
    p.fxEnabled && `Currency effect (${moneyCurrency(p)})`,
    p.minMarketCap > 0 && "Minimum market cap",
  ].filter((s): s is string => !!s);
}

export function SpecialRulesEn({ p, mode }: { p: GuideParams; mode: GuideMode }) {
  const general = mode === "general";
  const fmtMoney = f.moneyFmt(moneyCurrency(p));
  const C = p.initialCapital;
  const fair = general || p.fairTiming;
  const cashOn = general || p.cashMaxPct > 0;
  const fxOn = general || p.fxEnabled;
  const capOn = general || p.minMarketCap > 0;
  const cash = { pct: p.cashMaxPct > 0 ? p.cashMaxPct : 10, rate: p.cashMaxPct > 0 ? p.cashRatePct : 3 };
  const cashAmount = (C * cash.pct) / 100;
  const euro = general || moneyCurrency(p) === "EUR";
  const minCap = p.minMarketCap > 0 ? p.minMarketCap : 1_000_000_000;
  const title = (icon: string, name: string) => (general ? `${icon} ${name}` : `${icon} ${name} · active in this season`);
  const off = [!fair && "No-Edge Pricing", !cashOn && "Interest-bearing cash", !fxOn && "Currency effect", !capOn && "Minimum market cap"].filter(
    (s): s is string => !!s,
  );

  return (
    <>
      {fair && (
        <Special id="prezzi-senza-vantaggio" title={title("⚖️", "No-Edge Pricing")} on>
          <p>
            {general && <>If the Master switches it on: </>}
            <b>each stock is bought at its own exchange&apos;s close</b> on the deadline day: Wall Street at the deadline, Milan, Paris, Frankfurt and London at
            17:30, Tokyo at dawn (07:30 in winter, 08:30 in summer), all in Italy time. That&apos;s why <b>an exchange&apos;s stocks can only be changed until that
            exchange has closed</b>: after that they stay as in your last saved version. This way nobody buys at an old price already knowing what happened next.
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>An exchange closed for a holiday on the deadline day: its last trading day counts and the lock kicks in there.</li>
            <li>Wall Street half days: the deadline is at the real close (e.g. 19:00 Italy time on the Friday after Thanksgiving).</li>
            <li>
              <b>From round 2, rebalancing opens the evening before</b> its first day, at the Wall Street close (22:00 Italy time, 21:00 in the weeks when Italy and
              the US aren&apos;t on the same daylight saving time). So, even with a single rebalancing day, stocks on exchanges that close at dawn (Wellington,
              Sydney, Tokyo) can be changed in the evening and during the night.
            </li>
            <li>
              Winter times in Italy time on the deadline day: Wellington (.NZ) 4:45, Sydney (.AX) 6:00, Seoul (.KS) 7:00, Tokyo (.T) 7:30, Shanghai (.SS .SZ) 8:00,
              Hong Kong (.HK) 9:00, Mumbai (.NS .BO) 11:00, Europe (.MI .PA .DE .L …) 17:30, Wall Street (no suffix) 22:00. In summer Asia closes later in Italy time
              (Tokyo 8:30). The Yahoo symbol&apos;s suffix tells you the exchange: 7203<b>.T</b> = Tokyo.
            </li>
            <li>
              The <b>board</b> on the Dashboard has a countdown for the main exchanges and the <b>Portfolio</b> has the «Exchange clock» with all the exchanges (even
              before you pick your first stock); stocks already locked have the padlock 🔒 and can&apos;t be added from the search.
            </li>
            <li>You can only choose stocks from exchanges whose hours and holidays the game knows (all the main ones).</li>
            <li>Cards start from the first close after they&apos;re played (see the cards&apos; «Timing rule»).</li>
          </ul>
        </Special>
      )}

      {cashOn && (
        <Special id="liquidita" title={title("💵", "Interest-bearing cash")} on>
          <p>
            {general ? <>If the Master allows it, you can keep part of the portfolio (up to the share they choose)</> : <>You can keep up to <Pill>{pct(cash.pct)}%</Pill> of the portfolio</>}{" "}
            out of stocks (you still hold {general ? "all the stocks required" : p.numStocks}). That part doesn&apos;t rise or fall, and at the end of the round it
            earns interest: {general ? "an annual rate chosen by the Master" : <><Pill>{pct(cash.rate)}%</Pill> a year</>} for the race days, on a year of 252
            trading days. In the editor you set it from the «Cash» row.
          </p>
          <Example title="Example">
            With {fmtMoney(C)} and {pct(cash.pct)}% in cash you set aside {fmtMoney(cashAmount)}. {general ? `With a rate of ${pct(cash.rate)}%, in` : "In"} a round
            of {p.sessionDays} days the interest is {fmtMoney(cashAmount)} × {pct(cash.rate)}% × {p.sessionDays}/252 ={" "}
            <b>{fmtMoney((cashAmount * cash.rate * p.sessionDays) / 100 / 252)}</b>. When the market falls cash protects you; when it rises you earn a bit less.
          </Example>
        </Special>
      )}

      {fxOn && (
        <Special id="effetto-cambio" title={title("💱", "Currency effect")} on>
          <p>
            {general ? (
              <>
                Normally for foreign stocks only the price change <b>in their own currency</b> counts. If the Master switches on the currency effect, the portfolio
                is valued in <b>euros</b> (or in dollars, as they choose)
              </>
            ) : (
              <>
                The portfolio is valued in <b>{euro ? "euros" : "dollars"}</b>
              </>
            )}
            : for a stock quoted in another currency both the price <b>and</b> the exchange rate count. It&apos;s bought at its exchange&apos;s closing price
            converted at the exchange rate of the Wall Street close on the deadline day, and every day it&apos;s revalued with the rate at the Wall Street close (in
            the live snapshots, the rate of the moment). Rates come from Yahoo; stocks in currencies without a reliable rate can&apos;t be chosen.
          </p>
          <Example title="Example">
            {euro ? (
              <>
                You buy Apple at $200 with EUR/USD at <b>1.10</b>: it costs €181.82. A week later Apple is still worth $200 but the euro has weakened (EUR/USD{" "}
                <b>1.05</b>): now it&apos;s worth €190.48, that is <Pill tone="gain">+4.76%</Pill> for you, all due to the exchange rate (<b>FXSTD</b> column).
                Ferrari, quoted in euros, has no currency effect.
              </>
            ) : (
              <>
                You buy Ferrari at €400 with USD/EUR at <b>0.90</b>: it costs $444.44. A week later Ferrari is still worth €400 but the dollar has weakened (USD/EUR{" "}
                <b>0.85</b>): now it&apos;s worth $470.59, that is <Pill tone="gain">+5.88%</Pill> for you, all due to the exchange rate (<b>FXSTD</b> column).
                Apple, quoted in dollars, has no currency effect.
              </>
            )}
          </Example>
        </Special>
      )}

      {capOn && (
        <Special id="capitalizzazione" title={title("🏢", "Minimum market cap")} on>
          <p>
            {general ? <>If the Master sets it (suggested: {cap(minCap)}), you</> : <>You</>} can only choose stocks with a market cap of at least{" "}
            <Pill>{cap(minCap)}</Pill>: no extreme small caps or penny stocks. The check happens when you pick the stock; those already in the race can stay.
          </p>
        </Special>
      )}

      {!general && off.length > 0 && <p className="text-[15px] text-muted">Not active in this season: {off.join(", ")}.</p>}
    </>
  );
}

export function CardTimingEn({ p, mode }: { p: GuideParams; mode: GuideMode }) {
  const general = mode === "general";
  const fullDays = p.sessionDays;
  const laterDays = Math.max(1, p.sessionDays - 1);
  const normal = (
    <>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[16px]">
        <li>
          A card played today is valid <b>from the next trading day to the end of the round</b>, never on days already gone.
        </li>
        <li>
          &quot;Today&quot; is the New York day, which ends at <b>6:00 in the morning Italy time</b>: a card played on the evening you win it, or during the night,
          is valid for <b>the whole round</b>.
        </li>
        <li>
          Last moment: <b>6:00 on the last day</b> of the round. After that, it expires.
        </li>
      </ul>
      <Example title={`With rounds of ${fullDays} trading days`}>
        Played by 6:00 on day 1 it covers all <b>{fullDays} days</b>; played during day 1 it covers{" "}
        <b>{laterDays === 1 ? "only the last day" : `${laterDays} days`}</b>, from day 2 on.
      </Example>
    </>
  );
  const fair = (
    <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[16px]">
      <li>
        A card starts from the <b>first close of the stock&apos;s exchange after you play it</b> and is valid from the next trading day to the end of the round. No
        need to play at night.
      </li>
      <li>
        So the cards won at the end of a round are valid <b>from day 2</b> of the new round.
      </li>
      <li>
        Last moment: the close of the stock&apos;s exchange on the <b>second-to-last day</b> of the round (so it covers at least the last day).
      </li>
    </ul>
  );
  const box = (heading: string, body: React.ReactNode) => (
    <div className="rounded-2xl border border-gold/60 bg-gold/5 p-5">
      <div className="flex items-center gap-3">
        <Illo src="/guide/hourglass.svg" size={40} />
        <div className="font-display text-lg font-bold text-gold-bright">{heading}</div>
      </div>
      {body}
    </div>
  );
  if (general)
    return (
      <>
        {box("The timing rule: play today, valid from tomorrow", normal)}
        {box("With No-Edge Pricing: it starts from the first close after it's played", fair)}
      </>
    );
  return p.fairTiming ? box("The timing rule: it starts from the first close after it's played", fair) : box("The timing rule: play today, valid from tomorrow", normal);
}

export function SpikeBoxEn({ p, mode }: { p: GuideParams; mode: GuideMode }) {
  return (
    <div className="rounded-2xl border border-[#e0a458]/60 bg-[#e0a458]/5 p-5">
      <div className="flex items-center gap-3">
        <Illo src="/cards/robinhood.svg" size={40} />
        <div className="font-display text-lg font-bold text-[#e0a458]">What a spike is (Lucky Shot and Robin Hood)</div>
      </div>
      <p className="mt-3 text-[16px]">
        Every now and then a stock makes a huge jump in a single day (a takeover bid, stunning results…). For the game it&apos;s a <b>spike</b> when the day&apos;s
        rise beats <b>both</b> thresholds {mode === "general" ? "chosen by the Master (suggested)" : "of the season"}: <Pill>{pct(p.spikeSigma)} standard deviations</Pill>{" "}
        (far more than that stock&apos;s normal move in the previous 3 months) and <Pill>+{pct(p.spikeMinPct)}%</Pill>. The part above the threshold is the{" "}
        <b>extra</b>: whoever held the stock gets the Lucky Shot, the others share the extra with the Robin Hood. A spike on the last day of a round doesn&apos;t
        give the Lucky Shot (rebalancing has already closed).
      </p>
    </div>
  );
}

export function OptionsBoxEn({ p, mode }: { p: GuideParams; mode: GuideMode }) {
  const general = mode === "general";
  const at = optionSchedule(p.numSessions);
  const atList = at.join(", ");
  return (
    <div id="opzioni" className="scroll-mt-28 rounded-2xl border border-[#ff8a5c]/60 bg-[#ff8a5c]/5 p-5">
      <div className="flex items-center gap-3">
        <Illo src="/cards/airbag.svg" size={40} />
        <Illo src="/cards/autostop.svg" size={40} />
        <div className="font-display text-lg font-bold text-[#ff8a5c]">The options: Airbag and Hitchhike</div>
      </div>
      <p className="mt-3 text-[16px]">
        In seasons with at least 4 rounds, at the end of the middle round (and then every other round, never at the end of the second-to-last) the <b>top 2</b> of
        the Performance standings get the Airbag and the <b>bottom 2</b> the Hitchhike.{" "}
        {general ? (
          <>For example, in a season of {p.numSessions} rounds they arrive at the end of round {atList}.</>
        ) : at.length ? (
          <>
            In this season they arrive at the end of round <Pill>{atList}</Pill>.
          </>
        ) : (
          <>In this season they don&apos;t arrive (at least 4 rounds are needed).</>
        )}{" "}
        They&apos;re <b>real options</b>: you <b>buy</b> them by paying a <b>premium</b>, worked out with the <b>Black &amp; Scholes</b> model plus a{" "}
        <Pill>{pct(p.optionMarkupPct)}% markup</Pill>
        {general && " (suggested)"}. A portfolio that moves a lot costs more. The premium is taken off your performance straight away; every day the portfolio
        shows the option on a separate row. Options use the real prices, without the other cards, and don&apos;t count for the Bull of the Day.
        {(general || p.fairTiming) && " With No-Edge Pricing the option starts from the first close after it's bought, at the money (strike = value at that close)."}
      </p>
      <details className="mt-3 rounded-lg border border-line bg-bg/50 px-4 py-3 text-[15px]">
        <summary className="cursor-pointer font-semibold text-ivory">For those who want the details</summary>
        <p className="mt-2 text-muted">{optionRule(p, "en")}.</p>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-muted">
          <li>
            <b className="text-ink">Model</b>: Black &amp; Scholes for European options. Put = K·e<sup>−rT</sup>·N(−d₂) − S·N(−d₁), call = S·N(d₁) −
            K·e<sup>−rT</sup>·N(d₂), with d₁ = [ln(S/K) + (r + σ²/2)·T] ÷ (σ·√T) and d₂ = d₁ − σ·√T. With r = 0 and S = K call and put cost the same, about 0.4 ×
            σ × √T.
          </li>
          <li>
            <b className="text-ink">S, K and T</b>: K (strike) = value of the underlying portfolio at the start of the round; S (spot) = its value at the moment of
            «Get a quote»; T = trading days of the round ÷ 252. Notional = the value of your portfolio at the start of the round.
          </li>
          <li>
            <b className="text-ink">Portfolio volatility σ</b> = √(wᵀΣw): w are the stocks&apos; weights, Σ the covariances of their daily returns over the previous 3
            months. Two estimates (plain and exponential moving average with λ = 0.94): the <b className="text-ink">higher</b> of the two counts, and the
            Master&apos;s minimum ({pct(p.optionVolFloorPct)}%). Stocks with fewer than 40 days of prices: {pct(p.optionNewStockVolPct)}% and correlation 0.3.
          </li>
          <li>
            <b className="text-ink">Premium</b> = fair price × (1 + markup {pct(p.optionMarkupPct)}%), as a percentage of the notional. Rate r ={" "}
            {pct(p.optionRatePct)}% a year.
          </li>
          <li>
            <b className="text-ink">Payout</b>: put = max(0, K − final value), call = notional × max(0, final value ÷ K − 1), on the real prices without the other
            cards.
          </li>
        </ul>
      </details>
    </div>
  );
}

export function ParamsGridEn({
  p,
  startDate,
  arena,
  organizer,
}: {
  p: GuideParams;
  startDate?: string;
  arena?: { quorumPct: number; visiblePct: number } | null;
  organizer?: string;
}) {
  const fmtMoney = f.moneyFmt(moneyCurrency(p));
  const activeCards = CARD_TYPES.filter((t) => p.enabledCards.includes(t)).map((t) => cardEn(t));
  const optionAt = optionSchedule(p.numSessions);
  const spikes = p.enabledCards.includes("colpo") || p.enabledCards.includes("robinhood");
  const options = p.enabledCards.includes("airbag") || p.enabledCards.includes("autostop");
  const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;
  const rows: [string, string][] = [
    ...(organizer ? ([["Organized by", organizer]] as [string, string][]) : []),
    ["Season start", startDate ? f.fmtDate(startDate) : "chosen by the Master"],
    ["Season length", `${p.seasonDays} trading days (${f.approxDuration(p.seasonDays)}), ${p.numSessions} rounds`],
    ["Length of each round", `${p.sessionDays} trading days`],
    ["Rebalancing", `last ${p.rebalanceDays} days of each round`],
    ["Stocks per portfolio", `exactly ${p.numStocks}, up to ${p.maxChanges} changes`],
    ["Starting capital", fmtMoney(p.initialCapital)],
    ["Round 1 penalty", `−${pct(p.missingPenaltyPct)}%`],
    ...(arena
      ? ([
          ["Clan quorum", `${pct(arena.quorumPct)}% of the largest clan (at least 2)`],
          ["Rival Fund visible", `the heaviest stocks up to ${pct(arena.visiblePct)}%`],
          ["Individual ranking", "performance only, a single winner (Arena Champion)"],
        ] as [string, string][])
      : ([
          ["Placement prizes", p.rewards.map((r, i) => `${ordinal(i + 1)} ${fmtMoney(r)}`).join(" · ")],
          ["Players with a prize", `${pct(p.rewardSharePct)}% (at least 3, at most ${p.rewards.length})`],
          ["Bull of the Day", p.dailyReward > 0 ? `${fmtMoney(p.dailyReward)} per day` : "not active"],
          ["Active cards", activeCards.length ? activeCards.map((c) => c.name).join(", ") : "none"],
          ...(p.enabledCards.includes("paracadute") ? [["Parachute", `−${pct(p.parachuteDailyPct)}% a day, at most −${pct(p.parachuteMaxPct)}%`]] : []),
          ...(spikes ? [["Spikes", `over ${pct(p.spikeSigma)} standard deviations and +${pct(p.spikeMinPct)}% in a day`]] : []),
          ...(options
            ? [["Options", `markup ${pct(p.optionMarkupPct)}% · ${optionAt.length ? `at the end of round ${optionAt.join(", ")}` : "they don't arrive (4 rounds needed)"}`]]
            : []),
        ] as [string, string][])),
    ["No-Edge Pricing", p.fairTiming ? "active" : "not active"],
    ["Interest-bearing cash", p.cashMaxPct > 0 ? `up to ${pct(p.cashMaxPct)}% · ${pct(p.cashRatePct)}% a year` : "not allowed"],
    ["Currency effect", p.fxEnabled ? `yes · base currency ${moneyCurrency(p)}` : "no"],
    ...(arena ? [] : ([["Factor Team", p.factorTeam === "hold" ? "on · Buy & hold" : p.factorTeam === "rebalance" ? "on · Rebalance" : "off"]] as [string, string][])),
    ["Minimum market cap", p.minMarketCap > 0 ? `at least ${cap(p.minMarketCap)}` : "no limit"],
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label} className="rounded-lg border border-line bg-bg/60 px-3 py-2">
          <div className="font-mono font-semibold text-[10px] uppercase tracking-[0.1em] text-muted">{label}</div>
          <div className="font-display text-[15px] font-semibold text-gold-bright">{value}</div>
        </div>
      ))}
    </div>
  );
}
