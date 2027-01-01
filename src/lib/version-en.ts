// NOTE DI RILASCIO IN INGLESE (pagina /about): stessa versione → titolo e voci tradotti.
// A ogni pubblicazione la voce nuova si scrive in tutte e due le lingue (qui e in version.ts).
// Una versione senza traduzione si mostra in italiano.
import type { Release } from "./version";

export const RELEASES_EN: Record<string, Pick<Release, "title" | "items">> = {
  "3.4.1": {
    title: "Complete 2027 exchange calendars",
    items: [
      "🗓️ The Indian and Shanghai exchanges now have all their 2027 holidays, so their stocks stay playable in seasons with «No-Edge Pricing».",
      "We also added the missing 2027 holidays for Taiwan and Indonesia and the early closes in Milan and Singapore. Results already calculated do not change.",
    ],
  },
  "3.4": {
    title: "The Factor Team",
    items: [
      "🧭 Meet the Factor Team: ten portfolios outside the competition, one per strategy (Value Guy, Momentum Guy, Quant Guy…). Whoever organizes a new season can switch it on until the 1st portfolio deadline, in Buy & hold or Rebalance mode. They pick their own stocks and buy at the same closing prices as the players: no prizes or cards, and nobody loses a place.",
      "In the standings and the chart they appear with the «Factor Team» button; the Dashboard tells you how many you are beating. The name opens the factor's page: a profile with references to the studies, the portfolio of every round, who comes in, who goes out and why.",
      "If a factor's market data is missing at the start, a note says so and explains when it will join the race.",
      "📖 The Guide introduces the ten characters, one card each.",
      "In new seasons a stock split no longer distorts the benchmarks' values. Seasons already under way do not change.",
    ],
  },
  "3.3.1": {
    title: "Stock exchange calendars for 2027",
    items: [
      "🗓️ Stock exchange calendars updated: Singapore now has its 2027 holidays, so its stocks stay playable in seasons with «No-Edge Pricing» after 31 December too.",
      "Some missing holidays were also added for Indonesia and South Korea, and Saudi Arabia's calendar was extended. No change to the results of seasons already played.",
    ],
  },
  "3.3": {
    title: "The round-by-round report",
    items: [
      "📑 On every player's page, under the Rebalancing log, there is the «Round-by-round report»: at the top the season-to-date result (the round returns multiplied together), then one row per round that opens with a click.",
      "For each stock: purchase and latest price, change in the stock exchange's currency, currency effect (if the season has it), SSTD, starting and final value, gain and contribution to the round result. Cash with its interest, the cards that affect the whole portfolio (Virus, options) and each stock's day-by-day view are there too.",
      "Values are with cards, like the SSTD column: the contributions add up to the round return. For other players the same rules as the Rebalancing log apply: only rounds already started and, in the Arena, only clanmates.",
    ],
  },
  "3.2.1": {
    title: "More security, fewer pointless messages",
    items: [
      "🔒 If you change your password (from your Profile, with your security question or with a reset by the Master), sessions opened with the old password on other phones or computers are closed automatically.",
      "The site's links (messages, season tabs) always lead only to FantaStock pages.",
      "When a season's organizer changes its settings, the «Rules updated» message now goes only to those taking part in that season, not to everyone.",
      "The engine asks for each stock's prices only once even when the stock is in several seasons, and some libraries were updated with the latest security fixes. No change to the results.",
    ],
  },
  "3.2": {
    title: "Everyone can organize a season",
    items: [
      "⭐ Every player is «Privilege»: from the Organize page (in your Profile and on the Dashboard) you can open your own seasons, Take Profit Arena too, and edit them until the 1st portfolio deadline. You keep playing as usual. At most 2 open seasons created by you at the same time.",
      "The Master is still in charge of the game: they can take away (and give back) Privilege, edit or delete any season, block or delete an account. They get a message when a new player signs up and when a player opens a season.",
      "If the account of a clan's Leader is deleted, the role passes to the member who joined first (before, the clan was left without a Leader).",
    ],
  },
  "3.1": {
    title: "Forgot your password? Sort it out yourself",
    items: [
      "🔐 Security question: new players choose a question and its answer. If you forget your password, press «Forgot your password?» on the sign-in page, answer it and choose a new one yourself, no email and no waiting for the Master (who still gets a notice). Capitals, accents and spaces in the answer don't matter.",
      "Already signed up? Add your security question from your Profile (you'll need your current password): until you have one, for a forgotten password you have to ask the Master.",
      "For safety the answer is stored encrypted (nobody can read it, not even the Master), after 5 wrong answers recovery stops for an hour and, if your password is changed this way, you'll find it written in your bell.",
      "🌐 With languages on, visitors who haven't signed in yet see the sign-in page, sign-up, Guide and About in English; with the globe they can switch to Italian. Players who already signed up keep seeing their own language.",
    ],
  },
  "3.0": {
    title: "FantaStock speaks English too",
    items: [
      "🌐 The site is ready in Italian and English: menus, pages, bell messages, news, Guide, season rules and release notes. The Master switches languages on from Master → Settings; from then on everyone picks theirs with the globe at the top or in their Profile.",
      "In English numbers, dates and amounts are written the English way ($3,020 · +5.74% · Mon 16 Nov); times are always Italy time. Nicknames, season and clan names, mottos and Radio messages stay as they were written.",
      "Messages and news are read in the language of whoever opens them (those that arrived before this version stay in Italian).",
      "🔒 Security update of the site's engine (Next.js 16.4.6), no change in the game.",
    ],
  },
  "2.5": {
    title: "Arena: the players' race in detail",
    items: [
      "🏟️ Standings → Players: under the season ranking you'll find the round's race (round return, last day and value of each player), the returns round by round and the chart of the portfolios day by day, all from 0% at the start of the season, updated with the provisional prices and in the evening with the official results.",
      "👥 In the breakdown of your clan's Fund, under each stock, you see who holds it: their share of the weight in the Fund and their share of the stock. In rival clans' Funds the names stay secret.",
    ],
  },
  "2.4.1": {
    title: "Easier to read on the phone",
    items: [
      "📱 Portfolio on the phone: each stock is a tidy card, with value and SSTD next to the name and then weight, 1D, exchange rate, purchase and price. No more numbers wrapping, even with very high prices; the meaning of ⏸ is explained once under the table.",
      "🏟️ Take Profit Arena: the Funds panel highlights your clan («★ Your clan»), the return in large type and value and 1D aligned; the players' ranking has return, gap and contribution on one line.",
      "📋 On the clan page the Fund breakdown has all the information of the Season Fund: weights at purchase and today, invested, value, change and contribution of each stock.",
      "👥 The roster table in the Portfolio shows the deadline and, just once, what happens to whoever doesn't rebalance; in the race chart the clan names are no longer cut off.",
    ],
  },
  "2.4": {
    title: "New «Luxury Terminal» look",
    items: [
      "🖥️ The whole site has a new look, trading-terminal style: black background, midnight-blue bands, amber labels, numbers in terminal type and ▲▼ arrows next to every rise and fall. The rules of the game don't change.",
      "📊 On the Dashboard you'll find your position and your portfolio right at the top; then seasons and cards, the board, the standings and the news.",
      "📱 On the phone the menu is an always-visible grid and tables become cards you can read without scrolling sideways.",
      "⏸ In the live snapshot, stocks whose exchange hasn't opened yet today (e.g. Wall Street before 15:30) or is closed for a holiday show 1D, SSTD and FXSTD greyed out with ⏸: they're valid again with the first snapshot after the open.",
      "📈 Fixed the race chart (the clans' one too): all lines start from 0% on the purchase day and the chart is there from the first day.",
    ],
  },
  "2.3": {
    title: "Organizers and individual ranking in the Arena",
    items: [
      "✏️ A season's rules (dates, length and all settings) can be changed until the 1st portfolio deadline: everyone gets a message. If your portfolio no longer meets the new rules, the message asks you to redo it.",
      "⭐ «Privilege» status: the Master can give it to a player, who can then open their own seasons (Take Profit Arena too) from the Organize page, while still playing. Your status (Ordinary or Privilege) is in your Profile.",
      "🛡️ Clans are born straight away, without waiting for the Master's approval; the Leader can change name, motto and crest whenever they like.",
      "🏟️ Take Profit Arena: as well as the winning clan, the individual ranking of all players with their clan (performance only, also during the race with the provisional prices). Only the first wins, the Arena Champion, who goes into the Hall of Fame.",
    ],
  },
  "2.2": {
    title: "The exchange clock",
    items: [
      "🕰️ Exchange clock in the Portfolio (seasons with «No-Edge Pricing»): for each exchange the ticker suffix (e.g. .T = Tokyo), until when you can change its stocks in Italy time and the countdown. You see it from the very first portfolio, before choosing.",
      "In search, stocks from an exchange that has already closed have the padlock; if you're about to lose some changes «Save before…» appears, and «Restore» puts back the stocks of a closed exchange.",
      "On the Dashboard, under the deadline timer, the smaller timers of the main exchanges (Tokyo, Europe, Wall Street…).",
      "With «No-Edge Pricing», from round 2 rebalancing opens the evening before, at the Wall Street close: so even with a single day there's time for stocks in Sydney, Tokyo and the other Asian exchanges.",
    ],
  },
  "2.1": {
    title: "The Clan Radio",
    items: [
      "📻 Clan Radio: the clan's private chat for each Arena. It switches on when the Arena starts, all clan members write in it and at the end of the Arena it stays there to reread.",
      "New messages are counted in the menu («Clan (2)»); in the Arena Portfolio you read the latest messages and reply on the fly; the Leader can pin one at the top.",
      "Arena Portfolio: if you're not on the roster, it tells you what's missing (joining a clan, the Leader's sign-up, the roster) and where to go.",
    ],
  },
  "2.0.1": {
    title: "Clans always open",
    items: [
      "You can always create or join a clan, even with an Arena already open: before, the «Create a clan» button disappeared.",
      "Whoever is on an Arena's roster stays in the clan until it ends; the Master finds on the Clans page where clans are created.",
    ],
  },
  "2.0": {
    title: "Several seasons at once and the Take Profit Arena",
    items: [
      "The Master can open several seasons at once: choose which ones to join with «Join» and switch between them with the tabs at the top of the pages.",
      "Take Profit Arena: you play in clans, the best Clan Fund wins, with the Top 3 Contributors in the Hall of Fame.",
      "Messages: the bell with deadline reminders, cards won, attacks taken and clan news.",
      "Hall of Fame → Players: each player's career stats.",
      "General Guide for everyone and each season's rules with its numbers; About page with the release notes.",
      "Fix: a foreign exchange closed for a holiday (like Tokyo on 3/11) no longer delays the end of the round.",
    ],
  },
  "1.11": {
    title: "Cash and currency effect",
    items: ["New rules the Master can choose: interest-bearing cash and currency effect in euros or dollars.", "Guide reorganized, with an explained example for every card."],
  },
  "1.10": { title: "Live season standings", items: ["Provisional season standings during the day, contribution in % in the Log, «The Ladder» avatars."] },
  "1.9": { title: "No-Edge Pricing", items: ["Each stock is bought at its own exchange's close (a rule the Master can choose)."] },
  "1.8": { title: "Option cards", items: ["Airbag and Hitchhike: real options on the portfolio, with the premium worked out with Black & Scholes."] },
  "1.7": { title: "Free race charts", items: ["Choose who to see in the chart; the diamond becomes the Fund's icon."] },
  "1.6.1": { title: "Security update", items: ["Site engine updated, no change in the game."] },
  "1.6": { title: "1D and SSTD columns, Rebalancing log", items: ["Day and round change for each stock; what you changed in each round and what it earned you."] },
  "1.5": { title: "Season Fund", items: ["The Fund of all of us together; benchmarks with indices and ETFs."] },
  "1.4": { title: "Spike cards", items: ["Lucky Shot and Robin Hood; at most 2 cards used per round."] },
  "1.3": { title: "Benchmarks and Master as organizer", items: ["Comparison with Warren Buffett and the other greats from the 13F form; minimum market cap."] },
  "1.2": { title: "Cards revised", items: ["One timing rule for all cards, live snapshots every 15 minutes."] },
  "1.1": { title: "More reliable prices", items: ["Late Yahoo prices handled, faster pages, automatic alarm."] },
  "1.0": { title: "FantaStock is online", items: ["Portfolios, evening engine, standings, prizes, cards and Guide."] },
};
