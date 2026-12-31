// «Factor Team» profiles in English (Italian: factor-profiles-it.ts). A rule that changes must be corrected in both files.
import type { FactorKey } from "@/lib/factor-catalog";
import type { FactorProfile } from "./factor-profiles-it";

export const FACTOR_PROFILES_EN: Record<FactorKey, FactorProfile> = {
  value: {
    motto: "Nice. But what does it cost?",
    short: "Buys companies that are cheap compared with the profits and cash they produce.",
    story: [
      "Value Guy has worn the same coat for twenty years and is proud of it: he got it half price. He shops the market the same way. While everyone chases the stock of the moment, he digs through the bargain bin with a magnifying glass. How much am I paying for each euro of profit? Does real cash come in? How much debt is hiding under the rug? If one answer doesn't convince him, he puts everything back and moves on.",
      "On his nightstand sits *Security Analysis* by Graham and Dodd (1934), where he learned that price and value are two different things. Next to it is the study by Fama and French (1992): between 1963 and 1990, stocks that were cheap compared with their book value returned more on average than the rest.",
      "When the market comes round to his view and the discount is gone, he sells without a backward glance. His Achilles' heel is time: some bargains stay bargains for years, and a few were cheap for a very good reason.",
    ],
    brief: "Positive earnings, low price compared with expected earnings and EBITDA, cash generation worth at least 2% of market value, debt below 150% of equity. Sells if cash flow turns negative or the discount is gone.",
    ref: "Graham and Dodd, 1934",
    sources: ["B. Graham, D. Dodd, *Security Analysis*, 1934", "E. Fama, K. French, *The Cross-Section of Expected Stock Returns*, Journal of Finance, 1992"],
  },
  growth: {
    motto: "The price? Ask me again when it's grown up.",
    short: "Buys companies with fast-growing sales and high margins.",
    story: [
      "Growth Guy always arrives at a run, sneakers under his good suit. In meetings he skips the first twenty pages and goes straight to the sales line: if it hasn't grown by at least 15% in a year, he closes the folder. Then he checks how much is left after making the product, because anyone can grow by giving things away.",
      "His hero is Philip Fisher, who in *Common Stocks and Uncommon Profits* (1958) advised looking for a few outstanding companies, able to grow sales for years, and studying them closely before buying.",
      "He is merciless with anyone who slows down: below 10% growth, the romance is over. His Achilles' heel is enthusiasm. Lakonishok, Shleifer and Vishny (1994) showed that the market tends to overpay for glamorous companies, because it imagines the race will last forever. He knows. He runs anyway.",
    ],
    brief: "Sales up at least 15% in a year; all else equal, prefers higher gross margins. Ignores the price. Sells if growth falls below 10%.",
    ref: "Fisher, 1958",
    sources: ["P. Fisher, *Common Stocks and Uncommon Profits*, 1958", "J. Lakonishok, A. Shleifer, R. Vishny, *Contrarian Investment, Extrapolation, and Risk*, Journal of Finance, 1994"],
  },
  garp: {
    motto: "I like speed, but I read the receipt first.",
    short: "Buys earnings growth, as long as the price is reasonable.",
    story: [
      "At lunch Growth Guy orders the most expensive dish and Value Guy whatever is on offer. GARP Guy takes the set menu: good food, fair price. He is the team's peacemaker, with a calculator in his breast pocket and a habit of saying \"it depends\". His name says it all: Growth At a Reasonable Price.",
      "His tool is the PEG: how many years of earnings you pay for, divided by how fast those earnings grow. Around 1 the sums work; above 1.5 he won't even sit down. He distrusts wild discounts too: below 0.5 he suspects a wrong number, or growth that won't happen twice. He also wants positive cash flow and little debt.",
      "Peter Lynch made this way of thinking popular with *One Up on Wall Street* (1989). The Achilles' heel is the calculator itself: if the expected growth never comes, the reasonable price wasn't one.",
    ],
    brief: "PEG between 0.5 and 1.5, earnings growing at least 5%, positive cash flow, debt below 150% of equity. Sells if the PEG goes above 2 or earnings stop growing.",
    ref: "Lynch, 1989",
    sources: ["P. Lynch, *One Up on Wall Street*, 1989"],
  },
  quality: {
    motto: "Buy well, buy once.",
    short: "Buys highly profitable, solid companies with little debt.",
    story: [
      "Quality Guy owns three shirts in all, but every one is hand-stitched. He runs a thumb along the seams of a balance sheet and knows at once whether the cloth is good. He wants companies that make their capital work, keep a healthy slice of every sale and sleep at night without thinking about repayments. Everything else he politely calls \"junk\".",
      "It isn't just snobbery. Novy-Marx (2013) found that profitability helps predict returns almost as well as a cheap price does. In *Quality Minus Junk* (2019), Asness, Frazzini and Pedersen set quality on one side and junk on the other: historically, once risk is accounted for, quality won.",
      "If a company loses its shine, back to the tailor it goes. His Achilles' heel is the price tag: he never looks at it, and quality that everyone recognises often comes expensive.",
    ],
    brief: "Return on equity (ROE) of at least 15%, operating margin of at least 20%, debt below 80% of equity. Sells if ROE falls below 12%, the margin below 15%, or debt goes above 100%.",
    ref: "Novy-Marx, 2013",
    sources: ["R. Novy-Marx, *The Other Side of Value: The Gross Profitability Premium*, Journal of Financial Economics, 2013", "C. Asness, A. Frazzini, L. H. Pedersen, *Quality Minus Junk*, Review of Accounting Studies, 2019"],
  },
  dividend: {
    motto: "Promises are nice. Payments are nicer.",
    short: "Buys companies with generous, sustainable dividends.",
    story: [
      "Dividend Guy keeps a calendar in the kitchen with a red circle around every payment day. He isn't after the deal of a lifetime: he wants an orchard that bears fruit every year. Before planting a tree, though, he checks the roots. Is the dividend covered by real cash? Does the company keep enough profit for itself? A yield above 6% doesn't tempt him, it worries him.",
      "He has studied Lintner (1956), who noticed how reluctant managers are to cut a dividend, and Gordon (1959), who tied share prices to expected dividends. With a small cough he always skips the page by Miller and Modigliani (1961): in a perfect market, a dividend by itself creates no value.",
      "If the payments shrink, he says goodbye. And here is his Achilles' heel: in this game only the price counts. Dividends received are not added in, so his orchard starts at a slight disadvantage.",
    ],
    brief: "Dividend yield between 2% and 6%, no more than 70% of profits paid out, covered by cash generation. Sells if the yield falls below 1.5% or the dividend takes more than 90% of profits.",
    ref: "Lintner, 1956",
    sources: ["J. Lintner, *Distribution of Incomes of Corporations Among Dividends, Retained Earnings, and Taxes*, American Economic Review, 1956", "M. Gordon, *Dividends, Earnings, and Stock Prices*, Review of Economics and Statistics, 1959", "M. Miller, F. Modigliani, *Dividend Policy, Growth, and the Valuation of Shares*, Journal of Business, 1961"],
  },
  momentum: {
    motto: "I don't ask where the horse is going. I check it's running.",
    short: "Buys the stocks that rose most over the past year, leaving out the last month.",
    story: [
      "Momentum Guy learned to ride before he learned to read a balance sheet, and it shows. He walks into the saloon, greets no one and asks: \"Who ran fastest this year?\" He looks at the past twelve months but skips the last one, because a horse that has just sprinted often needs to catch its breath. Then he saddles up the quickest.",
      "It sounds like a rodeo bet, yet there is a library behind it. Jegadeesh and Titman (1993) showed that, over three to twelve months, past winners tended to keep winning. Carhart (1997) added this effect to the tools used to judge fund managers.",
      "He doesn't get attached: if a horse drops 10% in a month or slips into the middle of the pack, he changes mounts. His Achilles' heel is the sharp turn. When the market suddenly reverses, the fastest horses are also the ones that throw you hardest.",
    ],
    brief: "Up at least 20% over the past 12 months excluding the last, with a preference for strength over the past six as well; earnings not falling, where the figure is available. Sells if the stock loses more than 10% in a month or drops out of the strongest 40%.",
    ref: "Jegadeesh and Titman, 1993",
    sources: ["N. Jegadeesh, S. Titman, *Returns to Buying Winners and Selling Losers*, Journal of Finance, 1993", "M. Carhart, *On Persistence in Mutual Fund Performance*, Journal of Finance, 1997"],
  },
  turnaround: {
    motto: "It's not broken. It just landed badly.",
    short: "Buys stocks that have fallen hard but have enough cash to get back up.",
    story: [
      "Turnaround Guy has grease on his hands and a garage full of dented companies. Where others see scrap, he lifts the hood. He is interested in anything at least 30% below its high of the past year, but he runs two checks before signing. Is there fuel to reach the end of the month, meaning more short-term assets than bills coming due? Can the frame bear the weight of the debt? And if the engine has already coughed back to life in the last month, so much the better.",
      "Pinned to his wall is an article by De Bondt and Thaler, *Does the Stock Market Overreact?* (1985). It tells how investors overdo it with bad news: over the following years, the most punished stocks had on average recovered more than the former champions.",
      "Once the car is shiny again he sells it, because his trade is repairing, not collecting. His Achilles' heel: sometimes the scrap really is scrap.",
    ],
    brief: "Price at least 30% below its 52-week high, current ratio of at least 1, net debt below half of market value. Sells when the stock is back within 10% of its high or if liquidity runs thin.",
    ref: "De Bondt and Thaler, 1985",
    sources: ["W. De Bondt, R. Thaler, *Does the Stock Market Overreact?*, Journal of Finance, 1985"],
  },
  special: {
    motto: "Curious. The books say one thing and the price says another.",
    short: "Buys companies priced at little more, or less, than their book value.",
    story: [
      "Special Guy wears his raincoat even in August. His case is always the same: a company owns buildings, ships, shareholdings and cash, yet the market prices it as if it were worth little more than the furniture. Who got the sums wrong? He takes out his notebook, compares price and book value, looks for the cash and asks one last question on his way out.",
      "The trail was opened by Rosenberg, Reid and Lanstein (1985), who found higher average returns precisely where book value was high compared with price. His favourite novel is *You Can Be a Stock Market Genius* by Joel Greenblatt (1997), all about spin-offs, mergers and restructurings.",
      "Truth be told, he only reads those cases in bed. Here he works with numbers, not news, and a spin-off announced yesterday slips past him. That is his Achilles' heel, along with certain assets that are worth more on paper than in real life.",
    ],
    brief: "Price up to 1.2 times book value and cash flow that isn't negative; all else equal, prefers more cash and less debt. Doesn't pick London stocks with this rule, because the figure isn't reliable. Sells if the price goes above 2 times book value.",
    ref: "Rosenberg, Reid and Lanstein, 1985",
    sources: ["B. Rosenberg, K. Reid, R. Lanstein, *Persuasive Evidence of Market Inefficiency*, Journal of Portfolio Management, 1985", "J. Greenblatt, *You Can Be a Stock Market Genius*, 1997"],
  },
  quant: {
    motto: "We're out of opinions. Only numbers left.",
    short: "Grades every company on four factors at once and gives calmer stocks more weight.",
    story: [
      "Quant Guy can't remember the name of a single company, only its score. He asked the rest of the team to explain their ideas, turned them into four columns and stopped listening. Cheap price, quality, recent strength, calm: every company gets four grades and the average decides. No favourites, no hunches, no coffee after four.",
      "The recipe has good ingredients. In *Value and Momentum Everywhere* (2013), Asness, Moskowitz and Pedersen found cheapness and strength at work in many different markets, and noticed that they often move in opposite directions and so balance each other. Ang, Hodrick, Xing and Zhang (2006) showed that the most restless stocks earned very little on average.",
      "So he gives more weight to whatever swings less. Anything that drops out of the top of the table is sold without explanation. His Achilles' heel shows when all four grades are wrong at once: he stares at the screen and asks someone to restart the market.",
    ],
    brief: "Average of four grades: price and cash, profitability, 12-month return excluding the last month, low volatility. Weights inverse to volatility. Sells whatever leaves the top of the table (twice the number of stocks held, at least 16).",
    ref: "Asness, Moskowitz and Pedersen, 2013",
    sources: ["C. Asness, T. Moskowitz, L. H. Pedersen, *Value and Momentum Everywhere*, Journal of Finance, 2013", "A. Ang, R. Hodrick, Y. Xing, X. Zhang, *The Cross-Section of Volatility and Expected Returns*, Journal of Finance, 2006"],
  },
  megatrend: {
    motto: "You're watching the quarter. I'm watching 2040.",
    short: "Buys companies tied to four themes: artificial intelligence, energy, automation, longevity.",
    story: [
      "Megatrend Guy only speaks in the future tense. On his whiteboard he has drawn four arrows: machines that think, clean energy, factories that run themselves, people who live longer. For each arrow he keeps a list of companies that really work on it, and every time he picks a few per theme, so no arrow is left without an archer. Among the candidates he prefers those that are growing and those the market is already rewarding.",
      "He is the only one on the team without a solid theory behind him, and he is honest enough to say so: nobody has proved that an important theme earns more. If anything, Ben-David, Franzoni, Kim and Moussawi (2023) studied specialized ETFs: born on a wave of enthusiasm, on average they disappointed after launch.",
      "So he has set himself a limit: above 60 times expected earnings, he doesn't buy. His Achilles' heel is being right too early, or at the same time as everyone else.",
    ],
    brief: "Companies from a fixed list for four themes, picked in rotation among those with growing sales and a good run, below 60 times expected earnings. Sells above 100 times.",
    ref: "A critical view: Ben-David et al., 2023",
    sources: ["I. Ben-David, F. Franzoni, B. Kim, R. Moussawi, *Competition for Attention in the ETF Space*, Review of Financial Studies, 2023"],
  },
};

/** shared note, below the profiles */
export const FACTOR_NOTE_EN =
  "If too few companies fit, the criteria are widened step by step until the portfolio is full. At each rebalancing a factor changes at most as many stocks as players may, so some sales can be postponed. These rules are a simplified version, not a replica of the studies cited. An educational game, not investment advice.";
