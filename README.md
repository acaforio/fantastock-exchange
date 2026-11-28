<h1 align="center">🐂 FantaStock</h1>

<p align="center">
  <b>A free fantasy stock-market game for groups of friends.</b><br>
  Build a virtual portfolio of real stocks, beat your friends round after round, play power cards and race as clans.
</p>

<p align="center">
  <a href="https://fantastock-ivory.vercel.app"><b>▶ Play / try it online: fantastock-ivory.vercel.app</b></a>
</p>

<p align="center">
  <a href="https://fantastock-ivory.vercel.app"><img alt="Live site" src="https://img.shields.io/badge/live-fantastock--ivory.vercel.app-c98500"></a>
  <a href="LICENSE"><img alt="License: AGPL-3.0 with attribution" src="https://img.shields.io/badge/license-AGPL--3.0%20%2B%20attribution-3987e5"></a>
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-black">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178c6">
</p>

<p align="center"><i>Created and developed by <b>Alessandro Caforio</b></i></p>

---

![Dashboard](screenshots/dashboard.png)

| Portfolio | Standings | Power cards |
|---|---|---|
| ![Portfolio](screenshots/portfolio.png) | ![Standings](screenshots/standings.png) | ![Cards](screenshots/cards.png) |

<sub>Screenshots taken with invented players on a test copy of the game.</sub>

## What it is

FantaStock is a web game in which a group of friends (up to about 100 players) compete with **virtual stock portfolios** made of **real listed shares**, priced with real market closes. No real money is involved: prizes are virtual dollars. It was built for a private group of friends and has been online since October 2026. The interface is available in **Italian and English**.

### How the game works

- **Seasons and rounds.** A season is split into consecutive rounds measured in U.S. trading days (NYSE calendar, weekends and holidays excluded). Each round buys at the closing prices of the last day of the previous round.
- **Portfolios.** Every player picks exactly *N* stocks (any exchange covered by Yahoo Finance, above a minimum market capitalisation), with weights adding up to 100%. Buy & hold, fractional shares. In the last days of each round players can **rebalance**; drafts stay secret until the round starts.
- **Prizes.** Position prizes at the end of each round (F1-style table for the top 30%), a daily **Bull of the Day** prize, and two season champions: **Reward** (prizes won) and **Performance** (portfolio return).
- **Power cards.** Cards won through the standings and played in the next round: Joker, Virus, Shield, Parachute, Transfer Window, Freeze, plus cards born from price spikes (Lucky Shot, Robin Hood) and two option cards (Airbag put and Hitchhike call, priced with Black-Scholes).
- **Take Profit Arena.** Players form **clans** with crests, a leader and a private chat (Clan Radio); in Arena seasons the clans' combined "Funds" race against each other, with an individual ranking too.
- **More.** Benchmarks (indices, ETFs, manual baskets or 13F filings of famous investors) to compare against, the season **Fund** (all portfolios together), optional cash with interest, currency effect (EUR or USD base), "No-Edge Pricing" (every stock trades at its own exchange's close), live provisional standings during market hours, messages, career statistics and a Hall of Fame.
- **Roles.** The first registered account is the **Master**, who organises seasons and does not play; "Privilege" players can also create seasons.

## How it is built

| Area | Technology |
|---|---|
| Web app | [Next.js 16](https://nextjs.org) (App Router, React 19, server actions), TypeScript |
| Styling | Tailwind CSS 4 (PostCSS), fonts Sora, Manrope and IBM Plex Mono |
| Database | PostgreSQL through [Drizzle ORM](https://orm.drizzle.team) (`pg` driver); locally an embedded [PGlite](https://pglite.dev) database, no installation needed |
| Market data | [yahoo-finance2](https://github.com/gadicc/yahoo-finance2) (quotes, history, search, company profile) |
| Charts & motion | Recharts, Motion, canvas-confetti |
| Auth | Nickname + password (bcrypt), signed `httpOnly` session cookie (jose) |
| Languages | ICU messages with `use-intl` (`src/i18n/messages/it.json`, `en.json`) |
| Hosting (live site) | Vercel (Hobby) + Supabase Postgres (free tier) + an external free cron service |

**The evening engine.** All game logic (purchases, daily values with card effects, round closing with prizes and cards) lives in `src/lib/engine/` and runs on a schedule:

- an external scheduler (for example [cron-job.org](https://cron-job.org)) calls `GET /api/cron?key=CRON_SECRET` every 15 minutes; the site decides what to do from the times set by the Master (live provisional snapshot during market hours, official results in the evening, re-checks the next day);
- `npm run job` runs the same engine from the command line (useful as a backup, e.g. in a scheduled CI job).

Every run re-downloads price history, so a missed evening is recovered automatically. Pure calculation modules (scoring, cards, options, exchange calendars, currency effect, funds) are separated from database code.

### Project structure

```
src/
  app/            pages and API routes (dashboard, portfolio, standings, cards, clans, master panel, guide…)
  components/     React components
  db/             Drizzle schema and database connection (Postgres or PGlite)
  i18n/           languages, dictionaries and translation helpers
  lib/            game logic: scoring, cards, options, seasons, standings, funds, exchanges, FX…
  lib/engine/     evening engine and live snapshot
  data/           exchange calendars (generated)
drizzle/          SQL migrations
scripts/          migrate.ts (apply migrations) and daily-job.ts (run the engine)
public/           avatars, card icons, clan crests, flags
```

Code comments and some identifiers are in Italian (the project was born for an Italian group); the user interface is translated.

## Requirements

- **Node.js 24** (the version used in production) and **npm**
- Internet access (market data from Yahoo Finance, fonts from Google Fonts at build time)
- For a public installation: a **PostgreSQL** database (e.g. Supabase free tier), a **Node.js host** (e.g. Vercel) and a **scheduler** that can call a URL every 15 minutes (e.g. cron-job.org)

No paid service is required.

## Run it on your computer

```bash
git clone https://github.com/acaforio/fantastock-exchange.git
cd fantastock-exchange
npm ci
cp .env.example .env.local      # then set SESSION_SECRET (at least 16 characters)
npm run dev
```

Open http://localhost:3000 and register: **the first account becomes the Master**. With `DATABASE_URL` empty the game uses a local PGlite database in `./.data` (created and migrated automatically).

Locally the engine does not run by itself: after a portfolio deadline go to **Master → Engine → "Run the engine now"**. With `ENABLE_TIME_MACHINE=true` the Master can also move the game clock forward to test a whole season in minutes.

Other useful commands: `npm run typecheck`, `npm run lint`, `npm run build`, `npm run job` (engine from the command line), `npm run db:migrate` (migrations on a Postgres database).

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `SESSION_SECRET` | yes | Secret used to sign the login cookie (≥ 16 characters). |
| `DATABASE_URL` | in production | PostgreSQL connection string. Empty = local PGlite database. With Supabase use the *Transaction pooler* string (port 6543). |
| `CRON_SECRET` | in production | Key required by `/api/cron` (≥ 16 characters). |
| `ENABLE_TIME_MACHINE` | no | `true` enables the time machine (testing only; leave it unset online). |
| `SEC_CONTACT_EMAIL` | no | Contact email the SEC requires when the Master imports 13F filings for benchmarks. |

See [`.env.example`](.env.example).

## Deploy online (free tier)

1. **Database.** Create a Supabase project (or any PostgreSQL 15+). Copy the *Transaction pooler* connection string.
2. **Migrations.** Run `DATABASE_URL="…" npm run db:migrate` once (and after every update). It applies the SQL migrations in `drizzle/` and enables Row Level Security on all tables, which keeps Supabase's public Data API closed (the app connects as the table owner).
3. **Hosting.** Import the repository in Vercel (or any Node.js host running `npm run build` + `npm start`) and set `SESSION_SECRET`, `DATABASE_URL`, `CRON_SECRET` (and optionally `SEC_CONTACT_EMAIL`). `vercel.json` pins the region to Frankfurt (`fra1`); change it to be close to your database.
4. **Scheduler.** Create a job that calls `https://<your-site>/api/cron?key=<CRON_SECRET>` every 15 minutes. As an optional backup you can run `npm run db:migrate && npm run job` from a scheduled CI job (for example GitHub Actions, weekdays after the U.S. close) with `DATABASE_URL` stored as a secret.
5. **First login.** Register on your site: the first account is the Master. Create a season from **Master → Season**; switch on English for everyone from **Master → Settings**.

Notes: free Supabase projects pause after 7 days without activity (the scheduler keeps it awake). The exchange calendars in `src/data/exchange-calendars.json` cover holidays up to the end of 2026 for some markets and need a yearly refresh.

## Data sources and disclaimer

Prices come from Yahoo Finance through an unofficial library; they can be late or missing and are subject to Yahoo's terms. Company logos come from Financial Modeling Prep, 13F holdings from the U.S. SEC, ticker mapping from OpenFIGI. **FantaStock is a game with virtual money: nothing in it is financial advice.**

## License and attribution

FantaStock is released under the **GNU Affero General Public License v3.0** ([LICENSE](LICENSE)) **with additional attribution terms** under section 7 ([NOTICE](NOTICE)). In short, you may use, study, modify and share it, also online, provided that:

- you keep the author attribution **"Created and developed by Alessandro Caforio"** ("Ideato e Sviluppato da Alessandro Caforio") visible in the footer of every page and on the About page, and keep the NOTICE file and the Author section of this README;
- modified versions are clearly marked as such and are not presented as the original;
- if you run a modified version as a website, you offer its complete source code to its users under the same license.

Third-party icons and assets (Fluent Emoji and flag-icons, MIT) are credited in [NOTICE](NOTICE).

## Author

**Alessandro Caforio** — idea, design and development

- ✉️ Email: [alessandro.caforio@gmail.com](mailto:alessandro.caforio@gmail.com)
- 💼 LinkedIn: [linkedin.com/in/alessandrocaforio](https://www.linkedin.com/in/alessandrocaforio)
- 🌐 Live game: [fantastock-ivory.vercel.app](https://fantastock-ivory.vercel.app)

This repository publishes the released versions of FantaStock (one commit per release). Issues are disabled: for questions or feedback, please write by email or on LinkedIn.
