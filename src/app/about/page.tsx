import type { Metadata } from "next";
import { and, countDistinct, eq, ne, sql } from "drizzle-orm";
import Link from "@/components/Link";
import { getDb, schema } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { countReadyCards } from "@/lib/cards";
import { getGameContext } from "@/lib/game-context";
import { APP_RELEASE_DATE, APP_VERSION, ONLINE_SINCE, RELEASES } from "@/lib/version";
import { toDate } from "@/lib/calendar";
import { Logo } from "@/components/Logo";
import { NavBar } from "@/components/NavBar";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { TickerTape } from "@/components/TickerTape";
import { SiteFooter } from "@/components/SiteFooter";
import { getLocale, getTranslations } from "@/i18n/server";
import { LOCALE_INFO } from "@/i18n/locales";
import { RELEASES_EN } from "@/lib/version-en";

export const metadata: Metadata = { title: "About · FantaStock Exchange" };

const LINKEDIN = "https://www.linkedin.com/in/alessandrocaforio";

/** Il sito in numeri: solo stagioni vere (le stagioni di prova non contano) */
async function siteNumbers(t: (key: "seasons" | "players" | "sessions" | "stocks") => string) {
  const db = await getDb();
  const real = eq(schema.seasons.isTest, false);
  const [seasons, players, closed, stocks] = await Promise.all([
    db
      .select({ n: countDistinct(schema.sessions.seasonId) })
      .from(schema.sessions)
      .innerJoin(schema.seasons, eq(schema.seasons.id, schema.sessions.seasonId))
      .where(and(real, ne(schema.sessions.status, "upcoming"))),
    db.select({ n: sql<number>`count(*)::int` }).from(schema.users).where(eq(schema.users.role, "player")),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.sessions)
      .innerJoin(schema.seasons, eq(schema.seasons.id, schema.sessions.seasonId))
      .where(and(real, eq(schema.sessions.status, "closed"))),
    db
      .select({ n: countDistinct(schema.portfolioItems.symbol) })
      .from(schema.portfolioItems)
      .innerJoin(schema.portfolios, eq(schema.portfolios.id, schema.portfolioItems.portfolioId))
      .innerJoin(schema.sessions, eq(schema.sessions.id, schema.portfolios.sessionId))
      .innerJoin(schema.seasons, eq(schema.seasons.id, schema.sessions.seasonId))
      .where(and(real, ne(schema.portfolios.status, "draft"))),
  ]);
  return [
    [t("seasons"), seasons[0]?.n ?? 0],
    [t("players"), players[0]?.n ?? 0],
    [t("sessions"), closed[0]?.n ?? 0],
    [t("stocks"), stocks[0]?.n ?? 0],
  ] as const;
}

/** About: presentazione del gioco, autore, versione e note di rilascio (pubblica, come la Guida) */
export default async function AboutPage() {
  const [user, t, locale] = await Promise.all([getCurrentUser(), getTranslations("about"), getLocale()]);
  const intl = LOCALE_INFO[locale].intl;
  const dayFmt = new Intl.DateTimeFormat(intl, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const dayLong = new Intl.DateTimeFormat(intl, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  // note di rilascio nella lingua di chi legge (una versione senza traduzione resta in italiano)
  const releases = RELEASES.map((r) => (locale === "en" && RELEASES_EN[r.version] ? { ...r, ...RELEASES_EN[r.version] } : r));
  const [numbers, ctx] = await Promise.all([siteNumbers(t), user ? getGameContext() : null]);
  const readyCards = user && ctx ? await countReadyCards(user.id, ctx.season?.id ?? null, ctx.sessions, ctx.now, ctx.extra, ctx.season?.fairTiming ?? false) : 0;

  return (
    <>
      {user ? (
        <>
          <NavBar user={user} readyCards={readyCards} />
          <TickerTape />
        </>
      ) : (
        <header className="border-b border-line bg-bg/90">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
            <Link href="/login" aria-label="Home">
              <Logo />
            </Link>
            <div className="flex gap-2">
              <LanguageSwitch />
              <Link href="/login" className="btn-ghost px-4 py-2 text-xs">
                {t("enter")}
              </Link>
              <Link href="/registrati" className="btn-primary px-4 py-2 text-xs">
                {t("signUp")}
              </Link>
            </div>
          </div>
        </header>
      )}

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-8">
        {/* ---------- Testata ---------- */}
        <section className="panel relative overflow-hidden border-gold/50 p-6 sm:p-8">
          <p className="kicker">About</p>
          <h1 className="headline mt-1 text-4xl sm:text-5xl">FantaStock Exchange</h1>
          <p className="mt-3 max-w-2xl text-lg text-ink/90">{t("tagline")}</p>
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            <span className="border border-gain/50 bg-gain/10 px-2 py-0.5 font-mono text-[13px] text-gain">
              v{APP_VERSION} · {dayFmt.format(toDate(APP_RELEASE_DATE))}
            </span>
            <span className="border border-gold/50 bg-gold/10 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-gold-bright">{t("free")}</span>
            <span className="border border-gold/50 bg-gold/10 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-gold-bright">
              {t("onlineSince", { date: dayLong.format(toDate(ONLINE_SINCE)) })}
            </span>
          </div>
        </section>

        {/* ---------- Cos'è ---------- */}
        <section className="panel space-y-4 p-6 sm:p-8" aria-label={t("whatAria")}>
          <p className="kicker">{t("whatKicker")}</p>
          <h2 className="headline text-2xl">{t("whatTitle")}</h2>
          <p className="text-[17px] leading-relaxed text-ink/90">
            {t.rich("whatText", {
              link: (c) => (
                <Link href="/guida" className="text-gold hover:underline">
                  {c}
                </Link>
              ),
            })}
          </p>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label={t("numbersAria")}>
            {numbers.map(([label, value]) => (
              <div key={label} className="rounded-xl border border-line bg-bg/60 px-4 py-3">
                <dt className="font-mono font-semibold text-[10px] uppercase tracking-[0.1em] text-muted">{label}</dt>
                <dd className="num font-display text-2xl font-semibold text-gold-bright">{value.toLocaleString(intl)}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* ---------- Autore ---------- */}
        <section className="panel p-6 sm:p-8" aria-label={t("authorAria")}>
          <p className="kicker">{t("authorKicker")}</p>
          <div className="mt-3 flex flex-wrap items-center gap-5">
            <span
              aria-hidden="true"
              className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-2xl border-2 border-gold bg-panel-2 font-display text-2xl font-bold text-gold-bright"
            >
              AC
            </span>
            <div className="min-w-0 space-y-2">
              <h2 className="headline text-2xl">Alessandro Caforio</h2>
              <p className="font-display text-sm tracking-wide text-gold">{t("authorLine")}</p>
              <a
                href={LINKEDIN}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 font-semibold text-cyan transition hover:border-cyan"
              >
                <span aria-hidden="true" className="flex h-[22px] w-[22px] items-center justify-center rounded bg-cyan font-display text-[13px] font-bold text-bg">
                  in
                </span>
                <span className="break-all">linkedin.com/in/alessandrocaforio</span>
              </a>
            </div>
          </div>
        </section>

        {/* ---------- Versione ---------- */}
        <section className="panel space-y-4 p-6 sm:p-8" aria-label={t("versionAria")}>
          <p className="kicker">{t("versionKicker")}</p>
          <h2 className="headline text-2xl">{t("versionTitle", { version: APP_VERSION })}</h2>
          <p className="text-muted">{t.rich("versionParts", { b: (c) => <b className="text-ivory">{c}</b> })}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                ["2.0", t("major")],
                ["1.9", t("feature")],
                ["1.6.1", t("fix")],
              ] as const
            ).map(([n, text]) => (
              <div key={n} className="rounded-xl border border-line bg-bg/50 p-3">
                <div className="font-mono text-xl text-gold-bright">{n}</div>
                <div className="text-sm text-muted">{text}</div>
              </div>
            ))}
          </div>
        </section>

        {/* ---------- Note di rilascio ---------- */}
        <section className="panel space-y-4 p-6 sm:p-8" aria-label={t("notesAria")}>
          <p className="kicker">{t("notesKicker")}</p>
          <h2 className="headline text-2xl">{t("notesTitle")}</h2>
          <ol className="divide-y divide-line">
            {releases.map((r) => (
              <li
                key={r.version}
                className={`grid gap-1 py-4 sm:grid-cols-[92px_1fr] sm:gap-4 ${r.kind === "major" ? "rounded-2xl border border-gold/45 bg-gold/5 px-4" : ""}`}
              >
                <div className="flex gap-3 sm:block">
                  <div className="font-mono text-[17px] text-gold-bright">{r.version}</div>
                  <div className="text-xs text-muted">{dayFmt.format(toDate(r.date))}</div>
                </div>
                <div className="min-w-0">
                  <h3 className="font-display font-semibold text-ivory">
                    {r.title}
                    {r.version === APP_VERSION && (
                      <span className="ml-2 rounded-md bg-gain/15 px-2 py-0.5 align-middle font-mono font-semibold text-[10px] uppercase tracking-[0.1em] text-gain">{t("new")}</span>
                    )}
                    {r.kind === "fix" && (
                      <span className="ml-2 rounded-md bg-cyan/15 px-2 py-0.5 align-middle font-mono font-semibold text-[10px] uppercase tracking-[0.1em] text-cyan">{t("fixTag")}</span>
                    )}
                  </h3>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[15px] text-ink/90">
                    {r.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* ---------- Riconoscimenti ---------- */}
        <section className="panel space-y-4 p-6 sm:p-8" aria-label={t("creditsAria")}>
          <p className="kicker">{t("creditsKicker")}</p>
          <h2 className="headline text-2xl">{t("creditsTitle")}</h2>
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            {(
              [
                [t("pricesLabel"), t("pricesText")],
                [t("investorsLabel"), t("investorsText")],
                [t("calendarsLabel"), t("calendarsText")],
                [t("iconsLabel"), t("iconsText")],
              ] as const
            ).map(([label, text]) => (
              <div key={label} className="rounded-xl border border-line px-4 py-3">
                <div className="font-display font-semibold text-ivory">{label}</div>
                <div className="text-muted">{text}</div>
              </div>
            ))}
          </div>
          <p className="rounded-xl border border-cyan/30 bg-cyan/5 px-4 py-3 text-[15px]">
            {t("disclaimer")}
          </p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
