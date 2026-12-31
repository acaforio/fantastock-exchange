import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "@/components/Link";
import { requireUser } from "@/lib/auth";
import { getSeasonById } from "@/lib/archive";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getSessions } from "@/lib/season";
import { getMarketSchedule } from "@/lib/settings";
import { getGameContext } from "@/lib/game-context";
import { getSeasonOverview } from "@/lib/season-overview";
import { countReadyCards } from "@/lib/cards";
import { CARD_TYPES, MAX_PLAYED_PER_SESSION } from "@/lib/cards-catalog";
import { FactorShortList } from "@/components/guide/FactorProfiles";
import { getSeasonBenchmarkNames } from "@/lib/benchmark-library";
import { arenaDeadline, getSeasonClans } from "@/lib/clans";
import { quorumTable } from "@/lib/arena";
import { paidPlaces } from "@/lib/scoring";
import { seasonState } from "@/lib/season-state";
import { approxDuration, fmtDate, fmtDateTimeRome, moneyFmt } from "@/lib/format";
import { moneyCurrency } from "@/lib/fx";
import { fmtUsdCap } from "@/lib/market-cap-rules";
import { NavBar } from "@/components/NavBar";
import { TickerTape } from "@/components/TickerTape";
import { SiteFooter } from "@/components/SiteFooter";
import { SessionsTable } from "@/components/SessionsTable";
import { SeasonEntryButton } from "@/components/SeasonEntryButton";
import { ClanBadge } from "@/components/ClanBadge";
import { FundIcon } from "@/components/FundPanel";
import { MoreInGuide, Pill, Section, Sub, Tip, pct } from "@/components/guide/GuideBits";
import { CardTiming, CardsGrid, OptionsBox, ParamsGrid, RewardsStrip, SpecialRules, SpikeBox, activeSpecials, optionCardsIn, spikeCardsIn } from "@/components/guide/GuideRules";
import { GuideTabs } from "@/components/guide/GuideTabs";
import { getLocale, getTranslations } from "@/i18n/server";
import { I18nProvider } from "@/i18n/provider";
import type { Locale } from "@/i18n/locales";
import { RulebookEn } from "./RulebookEn";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("guideTabs");
  return { title: t("titleRulebook") };
}

const STATUS: Record<string, string> = { scheduled: "in programma", active: "in corso", finished: "conclusa", noquorum: "Arena non partita" };

/** Regolamento di una stagione: le regole della Guida con i numeri scelti dal Master per questa stagione (solo per chi è entrato) */
export default async function SeasonRulebookPage({ params }: PageProps<"/guida/stagione/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const season = Number.isInteger(Number(id)) ? await getSeasonById(Number(id)) : null;
  if (!season) notFound();
  const arena = season.mode === "arena";
  const locale = await getLocale();
  // il Regolamento è scritto per intero in italiano (qui) e in inglese (RulebookEn.tsx); le altre lingue vedono l'inglese
  const en = locale !== "it";
  const [ctx, sessions, schedule, overview, benchmarks, clans, organizer] = await Promise.all([
    getGameContext(),
    getSessions(season.id),
    getMarketSchedule(),
    getSeasonOverview(user),
    getSeasonBenchmarkNames(season),
    arena ? getSeasonClans(season.id) : Promise.resolve([]),
    organizerName(season.createdBy, en ? "en" : "it"),
  ]);
  const readyCards = await countReadyCards(user.id, ctx.season?.id ?? null, ctx.sessions, ctx.now, ctx.extra, ctx.season?.fairTiming ?? false);
  const mine = overview.find((o) => o.season.id === season.id) ?? null;
  const state = seasonState(sessions, ctx.now, { fairTiming: season.fairTiming });
  const fmtMoney = moneyFmt(moneyCurrency(season));
  const C = season.initialCapital;
  const p = season;
  const activeCards = CARD_TYPES.filter((t) => p.enabledCards.includes(t));
  const specials = activeSpecials(p, en ? "en" : "it");
  const lastDay = sessions.at(-1)?.endDate ?? null;
  const deadline = arena ? arenaDeadline(season, sessions) : null;
  const enrolledClans = clans.filter((c) => !c.excluded);

  return (
    <>
      <NavBar user={user} readyCards={readyCards} />
      <TickerTape />
      <I18nProvider namespaces={["cardGuide"]}>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <GuideTabs user={user} current={season.id} />
        {en ? (
          <RulebookEn
            season={season}
            sessions={sessions}
            officialTime={schedule.officialTime}
            highlight={state.current?.number}
            rebalancing={state.rebalance?.session.number}
            mine={mine}
            isMaster={user.role === "master"}
            activeCards={activeCards}
            specials={specials}
            lastDay={lastDay}
            deadline={deadline}
            clans={enrolledClans}
            benchmarks={benchmarks}
            organizer={organizer}
          />
        ) : (
        <>

        {/* ---------- Testata ---------- */}
        <section className="panel border-gold/50 p-6 sm:p-8">
          <p className="kicker">Regolamento della stagione</p>
          <h1 className="headline mt-1 text-3xl sm:text-4xl">
            {arena ? "🏟️ " : ""}
            {season.name}
          </h1>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            <span className="border border-gold/50 bg-gold/10 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-gold-bright">
              {arena ? "Take Profit Arena · a clan" : "Stagione classica"}
            </span>
            <span className="border border-line bg-panel-2 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-ivory">{STATUS[season.status] ?? season.status}</span>
            {season.isTest && <span className="border border-cyan/50 bg-cyan/10 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-cyan">prova</span>}
          </div>
          <p className="mt-4 text-[17px] text-ink/90">
            {p.numSessions} sessioni da {p.sessionDays} giorni di Borsa ({approxDuration(p.seasonDays)} in tutto), dal <b>{fmtDate(season.startDate)}</b>
            {lastDay && (
              <>
                {" "}
                al <b>{fmtDate(lastDay)}</b>
              </>
            )}
            . Qui trovi tutte le regole scelte dal Master per questa stagione; per capire come funziona ogni regola c&apos;è la{" "}
            <Link href="/guida" className="text-gold hover:underline">
              Guida generale
            </Link>
            .
          </p>
          {mine && user.role !== "master" && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {mine.plays ? <span className="font-display text-sm font-semibold text-gain">✓ Partecipi a questa stagione</span> : null}
              {mine.canJoin && <SeasonEntryButton seasonId={season.id} enrolled={false} name={season.name} />}
              {arena && !mine.plays && (
                <Link href="/clan" className="btn-ghost px-4 py-2 text-sm">
                  🛡️ Clan →
                </Link>
              )}
            </div>
          )}
        </section>

        <div className="mt-8 space-y-8">
          {/* ---------- 1. Calendario ---------- */}
          <Section id="calendario" icon="/guide/calendar.svg" kicker="Regolamento · 1" title="Il calendario">
            <p>
              Il portafoglio di ogni sessione va registrato <b>entro la scadenza</b> (ora italiana): si compra alla chiusura di quel giorno. I risultati ufficiali
              arrivano ogni sera dalle <Pill tone="cyan">{schedule.officialTime}</Pill>.
              {season.fairTiming && " Con i Prezzi senza vantaggio i titoli di ogni Borsa si bloccano già alla chiusura della loro Borsa (vedi «Le regole speciali»)."}
            </p>
            <SessionsTable sessions={sessions} highlight={state.current?.number} rebalancing={state.rebalance?.session.number} fairTiming={season.fairTiming} />
            {arena && deadline && (
              <p>
                🏟️ Il Leader iscrive il clan e sceglie la rosa entro <Pill tone="cyan">{fmtDateTimeRome(deadline)}</Pill> (la scadenza del 1° portafoglio).
              </p>
            )}
            <MoreInGuide anchor="stagione" />
          </Section>

          {/* ---------- 2. Portafoglio ---------- */}
          <Section id="portafoglio" icon="/guide/briefcase.svg" kicker="Regolamento · 2" title="Il portafoglio">
            <ul className="space-y-2">
              <li>
                🧾 Esattamente <Pill>{p.numStocks} azioni</Pill>, peso minimo 1%, in tutto{" "}
                {p.cashMaxPct > 0 ? (
                  <>
                    tra il <b>{pct(100 - p.cashMaxPct)}%</b> e il <b>100%</b> (il resto è liquidità)
                  </>
                ) : (
                  <b>100%</b>
                )}
                .
              </li>
              <li>
                💵 Capitale iniziale <Pill tone="gain">{fmtMoney(C)}</Pill>
                {p.fxEnabled ? `, in ${moneyCurrency(p) === "EUR" ? "euro" : "dollari"} (effetto cambio attivo)` : ""}.
              </li>
              <li>
                🔁 Ribilanciamento negli ultimi <b>{p.rebalanceDays} giorni</b> di ogni sessione, al massimo <Pill>{p.maxChanges} azioni nuove</Pill> rispetto al
                portafoglio in gara.
              </li>
              <li>
                ⚠️ Senza portafoglio nella 1ª sessione: <Pill tone="loss">−{pct(p.missingPenaltyPct)}%</Pill> ({fmtMoney(C)} → {fmtMoney(C * (1 - p.missingPenaltyPct / 100))}
                ){arena ? ", che pesa anche sul Fondo del Clan" : " e niente premi"}. Dalla 2ª in poi si copia il portafoglio della sessione prima.
              </li>
              {p.minMarketCap > 0 && (
                <li>
                  🏢 Solo azioni da almeno <Pill>{fmtUsdCap(p.minMarketCap)}</Pill> di capitalizzazione.
                </li>
              )}
            </ul>
            <MoreInGuide anchor="portafoglio" />
          </Section>

          {/* ---------- 3. Regole speciali ---------- */}
          <Section id="regole-speciali" icon="/guide/scales.svg" kicker="Regolamento · 3" title="Le regole speciali">
            <p>{specials.length ? <>In questa stagione sono attive: <b>{specials.join(", ")}</b>.</> : <>In questa stagione non c&apos;è nessuna regola speciale attiva.</>}</p>
            <SpecialRules p={p} mode="season" />
            <MoreInGuide anchor="regole-speciali" />
          </Section>

          {arena ? (
            /* ---------- 4. Arena ---------- */
            <Section id="arena" icon="/clan/w01.svg" kicker="Regolamento · 4" title="L'Arena: i numeri di questa sfida">
              <p>
                In questa stagione gareggiano i <b>clan</b>: vince solo il clan con il Fondo migliore a fine stagione. <b>Niente premi, niente Toro del giorno, niente
                carte.</b> Con le stesse regole c&apos;è anche la <b>classifica individuale</b> di tutti i giocatori in gara, ognuno col suo clan (Classifiche →
                «Giocatori»): conta solo la performance e vince solo il primo, il <b>Campione dell&apos;Arena</b>.
              </p>
              <Sub>Il quorum</Sub>
              <p>
                Ogni clan deve avere almeno il <Pill>{pct(season.arenaQuorumPct)}%</Pill> dei giocatori del clan più numeroso (mai meno di 2). La tabella:
              </p>
              <div className="border border-line md:overflow-x-auto" aria-label="Tabella del quorum">
                <table className="data-table table-cards cards-3">
                  <thead>
                    <tr>
                      <th>Clan più numeroso</th>
                      <th>Minimo per gli altri clan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {quorumTable(season.arenaQuorumPct).map((r) => (
                      <tr key={r.from}>
                        <td data-wide>{r.from === r.to ? `${r.from} giocatori` : `da ${r.from} a ${r.to} giocatori`}</td>
                        <td data-label="Minimo per gli altri clan" className="font-display font-semibold text-gold-bright">{r.quorum}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Sub>Cosa si vede degli altri clan</Sub>
              <p>
                Dei Fondi avversari si vedono, dal 1° giorno di gara, solo i titoli più pesanti fino al <Pill>{pct(season.arenaVisiblePct)}%</Pill> del valore. I
                portafogli dei giocatori degli altri clan restano segreti.
              </p>
              <Sub>📻 La Radio del Clan</Sub>
              <p>
                Ogni clan in gara ha la sua chat privata per questa Arena: si accende alla <b>partenza</b> (dopo la scadenza del 1° portafoglio), la scrivono tutti i membri
                del clan, la legge il Master e a fine Arena resta in sola lettura.
              </p>
              <Sub>I clan iscritti</Sub>
              {enrolledClans.length ? (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {enrolledClans.map((c) => (
                    <li key={`clan-${c.clan.id}`} className="flex items-center gap-3 rounded-xl border border-line bg-bg/50 px-3 py-2">
                      <ClanBadge logo={c.clan.logo} size={36} />
                      <Link href={`/clan/${c.clan.id}`} className="font-display font-semibold text-ivory hover:text-gold-bright">
                        {c.clan.name}
                      </Link>
                      <span className="ml-auto text-sm text-muted">{c.roster.length} in rosa</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted">Nessun clan iscritto per ora.</p>
              )}
              <MoreInGuide anchor="arena" />
            </Section>
          ) : (
            <>
              {/* ---------- 4. Premi ---------- */}
              <Section id="classifiche" icon="/guide/trophy.svg" kicker="Regolamento · 4" title="I premi">
                <p>
                  A fine sessione è premiato il <Pill>{pct(p.rewardSharePct)}% dei giocatori</Pill> in gara (almeno 3, al massimo {p.rewards.length}): per esempio,
                  con 10 giocatori i primi {paidPlaces(10, p.rewardSharePct, p.rewards.length)}.
                </p>
                <RewardsStrip p={p} />
                <p>
                  🐂 Toro del giorno:{" "}
                  {p.dailyReward > 0 ? (
                    <>
                      <Pill tone="gain">{fmtMoney(p.dailyReward)}</Pill> a chi fa il miglior risultato di ogni giornata.
                    </>
                  ) : (
                    "non attivo in questa stagione."
                  )}
                </p>
                <MoreInGuide anchor="classifiche" />
              </Section>

              {/* ---------- 5. Carte ---------- */}
              <Section id="carte" icon="/guide/dice.svg" kicker="Regolamento · 5" title="Le carte di questa stagione">
                {activeCards.length ? (
                  <>
                    <p>
                      Il Master ha attivato <b>{activeCards.length === CARD_TYPES.length ? "tutte le carte" : `${activeCards.length} carte su ${CARD_TYPES.length}`}</b>.
                      Al massimo <b>{MAX_PLAYED_PER_SESSION} carte usate</b> in ogni sessione; gli esempi usano i numeri di questa stagione.
                    </p>
                    <CardTiming p={p} mode="season" />
                    <CardsGrid p={p} types={activeCards} />
                    {spikeCardsIn(p) && <SpikeBox p={p} mode="season" />}
                    {optionCardsIn(p) && <OptionsBox p={p} mode="season" />}
                  </>
                ) : (
                  <p>In questa stagione non ci sono carte.</p>
                )}
                <MoreInGuide anchor="carte" />
              </Section>
            </>
          )}

          {/* ---------- Confronti ---------- */}
          <Section id="confronti" icon="/guide/chart.svg" kicker={`Regolamento · ${arena ? 5 : 6}`} title="I confronti">
            <p>
              📊 Benchmark (fuori gara): {benchmarks.length ? <b>{benchmarks.join(", ")}</b> : "nessuno in questa stagione"}.
            </p>
            {p.factorTeam !== "off" && !arena && (
              <>
                <p>
                  🧭 <b>Factor Team</b> ({p.factorTeam === "hold" ? "Buy & hold" : "Ribilancia"}): dieci portafogli fuori gara, uno per strategia, con {p.numStocks} azioni ciascuno.{" "}
                  {p.factorTeam === "hold"
                    ? "Si comprano con la 1ª sessione, alle stesse chiusure dei giocatori, e restano fermi fino alla fine."
                    : `A ogni scadenza vendono e ricomprano alle stesse chiusure dei giocatori, con al massimo ${p.maxChanges} cambi.`}{" "}
                  I portafogli si vedono dopo l&apos;acquisto di ogni sessione. Il nome apre l&apos;identikit.
                </p>
                <FactorShortList locale="it" />
              </>
            )}
            <p className="flex items-center gap-2">
              <FundIcon size={22} />
              {arena ? (
                <span>
                  Ogni clan ha il suo <b>Fondo</b> (es. «Fondo Lupi»): la somma dei portafogli della rosa, penalità comprese.
                </span>
              ) : (
                <span>
                  Il <b>Fondo {season.name}</b> mette insieme i portafogli di tutti i giocatori, senza carte: fuori gara, conta solo la performance.
                </span>
              )}
            </p>
            <MoreInGuide anchor="numeri" />
          </Section>

          {/* ---------- Tutti i parametri ---------- */}
          <Section id="parametri" icon="/guide/crown.svg" kicker={`Regolamento · ${arena ? 6 : 7}`} title="Tutti i parametri">
            <ParamsGrid
              p={p}
              startDate={season.startDate}
              arena={arena ? { quorumPct: season.arenaQuorumPct, visiblePct: season.arenaVisiblePct } : null}
              organizer={organizer}
            />
            <Tip>I parametri si cambiano solo fino alla scadenza del 1° portafoglio (chi partecipa riceve un messaggio); dopo, solo i benchmark, fino all&apos;acquisto della 1ª sessione.</Tip>
          </Section>
        </div>
        </>
        )}
      </main>
      </I18nProvider>
      <SiteFooter />
    </>
  );
}

/** Chi ha creato la stagione: un giocatore «Privilege» oppure il Master (anche per le stagioni di prima, senza autore) */
async function organizerName(createdBy: number | null, locale: Locale): Promise<string> {
  const master = locale === "en" ? "the Master" : "il Master";
  if (!createdBy) return master;
  const db = await getDb();
  const [u] = await db.select({ nickname: schema.users.nickname, role: schema.users.role }).from(schema.users).where(eq(schema.users.id, createdBy));
  return !u || u.role === "master" ? master : locale === "en" ? `${u.nickname} (⭐ Privilege player)` : `${u.nickname} (giocatore ⭐ Privilege)`;
}
