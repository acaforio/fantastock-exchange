// Riga compatta di una stagione aperta con i suoi dettagli: la usano Master → Stagione e la pagina Organizza dei giocatori «Privilege»
import { and, count, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getSessions, type Season } from "@/lib/season";
import { getTodayNY } from "@/lib/clock";
import { getFormat, getLocale, getTranslations } from "@/i18n/server";
import { factorReadiness } from "@/lib/engine/factors";
import { FactorShortList } from "@/components/guide/FactorProfiles";
import { addDays, marketCloseInstant, onOrAfter } from "@/lib/calendar";
import { seasonEditable, seasonState } from "@/lib/season-state";
import { getSeasonBenchmarkNames } from "@/lib/benchmark-library";
import { SeasonSummary } from "./SeasonSummary";
import { SeasonWizard, type WizardBenchmark } from "./SeasonWizard";
import { RelaunchArenaForm } from "./RelaunchArenaForm";

export type SeasonRowOptions = {
  now: Date;
  benchmarks: WizardBenchmark[];
  extra: string[];
  /** true = pagina Organizza (giocatore «Privilege»): niente strumenti del Master (motore, benchmark a parte, eliminazione dopo la partenza) */
  organizer?: boolean;
  /** Nickname di chi l'ha creata, se non è il Master */
  creatorName?: string | null;
};

export async function seasonRow(season: Season, o: SeasonRowOptions) {
  const db = await getDb();
  const [sessions, benchmarkNames, t, f] = await Promise.all([getSessions(season.id), getSeasonBenchmarkNames(season), getTranslations("seasonRow"), getFormat()]);
  const { fmtDate, fmtDateTimeRome } = f;
  const state = seasonState(sessions, o.now, { fairTiming: season.fairTiming });
  // Prima scadenza già passata ma portafogli non ancora comprati: stagione da ricreare, oppure motore da eseguire
  const first = sessions[0];
  let firstDeadline: "impossible" | "engine" | null = null;
  if (first && first.status === "upcoming" && o.now >= marketCloseInstant(first.entryDate)) {
    firstDeadline = season.createdAt >= marketCloseInstant(first.entryDate) ? "impossible" : "engine";
  }
  const editable = seasonEditable(season, sessions, o.now);
  let editor: React.ReactNode = null;
  if (editable && first) {
    // quanti si sono iscritti (la modalità resta bloccata) e quanti portafogli della sessione 1 ci sono già (mai chi)
    const [[entries], [clans], [drafts], today] = await Promise.all([
      db.select({ n: count() }).from(schema.seasonEntries).where(eq(schema.seasonEntries.seasonId, season.id)),
      db.select({ n: count() }).from(schema.seasonClans).where(eq(schema.seasonClans.seasonId, season.id)),
      db.select({ n: count() }).from(schema.portfolios).where(and(eq(schema.portfolios.sessionId, first.id), eq(schema.portfolios.status, "draft"))),
      getTodayNY(),
    ]);
    editor = (
      <SeasonWizard
        today={today}
        extra={o.extra}
        suggestedStart={season.startDate}
        benchmarks={o.benchmarks}
        factorList={<FactorShortList locale={await getLocale()} newTab />}
        initial={season}
        modeLocked={entries.n + clans.n > 0}
        draftCount={drafts.n}
      />
    );
  }
  // portafogli del Factor Team per la prossima scadenza: lo vede solo il Master (quanti, non quali)
  const factors = o.organizer ? null : await factorReadiness(db, season, o.now, o.extra);
  const summary = (
    <SeasonSummary
      season={season}
      sessions={sessions}
      state={state}
      firstDeadline={firstDeadline}
      benchmarkLibrary={o.benchmarks}
      benchmarkNames={benchmarkNames}
      editor={editor}
      factors={factors}
      organizer={o.organizer}
      canDelete={!o.organizer || editable || season.status === "noquorum"}
      creatorName={o.creatorName}
    />
  );
  // riga compatta: fase e prossima scadenza; avvisi in rosso
  const line =
    season.status === "noquorum"
      ? t("noquorum")
      : state.current
        ? t("racing", {
            n: state.current.number,
            total: sessions.length,
            next: state.rebalance ? t("next", { n: state.rebalance.session.number, at: fmtDateTimeRome(state.rebalance.deadline) }) : "",
          })
        : state.rebalance
          ? t("upcoming", {
              state: season.status === "scheduled" ? t("scheduled") : t("between"),
              n: state.rebalance.session.number,
              at: fmtDateTimeRome(state.rebalance.deadline),
            })
          : t("planned", { state: season.status === "scheduled" ? t("scheduled") : t("running"), count: sessions.length, date: fmtDate(season.startDate, true) });
  const warn =
    season.status === "noquorum"
      ? t("relaunch")
      : firstDeadline === "engine" && !o.organizer
        ? t("runEngine")
        : firstDeadline === "impossible"
          ? t("cantStart")
          : factors?.late
            ? t("factorsMissing")
            : null;
  if (season.status !== "noquorum") return { season, line, warn, node: summary };
  // Take Profit Arena non partita per il quorum: rilancio con una nuova data (proposta: tra circa una settimana)
  const today = await getTodayNY();
  return {
    season,
    line,
    warn,
    node: (
      <div className="space-y-6">
        <RelaunchArenaForm seasonId={season.id} name={season.name} suggested={onOrAfter(addDays(today, 7))} />
        {summary}
      </div>
    ),
  };
}

/** Elenco delle stagioni aperte: una riga compatta ciascuna, «＋» apre dettagli e menu */
export async function SeasonRowList({ rows, open }: { rows: Awaited<ReturnType<typeof seasonRow>>[]; open?: string | string[] }) {
  const t = await getTranslations("seasonRow");
  return (
    <section className="space-y-2" aria-label={t("listAria")}>
      <h2 className="kicker">{t("listTitle", { n: rows.length })}</h2>
      {rows.map(({ season, line, warn, node }) => (
        <details key={`stagione-${season.id}`} open={open === "tutte" || Number(open) === season.id} className="group panel p-0">
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-gold/5">
            <span className="grid h-6 w-6 shrink-0 place-items-center border border-gold/70 font-mono text-sm text-gold group-open:hidden" aria-hidden>
              ＋
            </span>
            <span className="hidden h-6 w-6 shrink-0 place-items-center border border-gold/70 font-mono text-sm text-gold group-open:grid" aria-hidden>
              −
            </span>
            <span className="font-display text-lg font-semibold text-ivory">
              {season.mode === "arena" ? "🏟️ " : ""}
              {season.name}
            </span>
            {season.isTest && <span className="rounded bg-violet/15 px-1.5 py-0.5 text-xs text-violet">{t("testTag")}</span>}
            <span className="min-w-0 flex-1 text-sm text-muted">{line}</span>
            {warn && <span className="text-sm font-semibold text-loss">{warn}</span>}
          </summary>
          <div className="border-t border-line p-3">{node}</div>
        </details>
      ))}
    </section>
  );
}
