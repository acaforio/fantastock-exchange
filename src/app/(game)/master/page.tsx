import { inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getOpenSeasons } from "@/lib/season";
import { getNow, getTodayNY } from "@/lib/clock";
import { getExtraClosedDays } from "@/lib/settings";
import { addDays, onOrAfter } from "@/lib/calendar";
import { timeMachineEnabled } from "@/lib/clock";
import { getSetting } from "@/lib/settings";
import { SeasonWizard } from "./SeasonWizard";
import { SeasonArchive } from "./SeasonArchive";
import { listSeasons } from "@/lib/archive";
import { requireMaster } from "@/lib/auth";
import { getLocale } from "@/i18n/server";
import { FactorShortList } from "@/components/guide/FactorProfiles";
import { getBenchmarkLibrary } from "@/lib/benchmark-library";
import type { WizardBenchmark } from "./SeasonWizard";
import { SeasonRowList, seasonRow } from "./season-row";
import { I18nProvider } from "@/i18n/provider";
import { getTranslations } from "@/i18n/server";

export default async function MasterSeasonPage(props: PageProps<"/master">) {
  // controllo in ogni pagina: le pagine vengono preparate in parallelo alla cornice (layout)
  const master = await requireMaster();
  const { azzerato, aperta, modificata } = await props.searchParams;
  const t = await getTranslations("masterSeason");
  const b = (c: React.ReactNode) => <b className="text-gain">{c}</b>;
  const resetDone = typeof azzerato === "string" && azzerato && (
    <section className="panel border-gain/50 bg-gain/10 px-5 py-4 text-ink/90">
      {t.rich("resetDone", { list: azzerato, b })}
    </section>
  );
  const edited = modificata && (
    <section className="panel border-gain/50 bg-gain/10 px-5 py-4 text-ink/90">
      {t.rich("edited", { b })}
    </section>
  );
  const [open, today, extra, now, allSeasons, library] = await Promise.all([
    getOpenSeasons(),
    getTodayNY(),
    getExtraClosedDays(),
    getNow(),
    listSeasons(),
    getBenchmarkLibrary(),
  ]);
  const benchmarks: WizardBenchmark[] = library.map((b) => ({ id: b.id, name: b.name, kind: b.kind, avatar: b.avatar, size: b.items.length }));
  // l'archivio ha moduli nel browser (elimina, azzera): area «masterSeason» del dizionario
  const archive = (
    <I18nProvider namespaces={["masterSeason"]}>
      <SeasonArchive seasons={allSeasons} openSeasonIds={open.map((s) => s.id)} />
    </I18nProvider>
  );

  // Proposta: si parte tra circa una settimana (primo giorno di Borsa dopo 7 giorni)
  const suggestedStart = onOrAfter(addDays(today, 7), extra);
  const simulated = timeMachineEnabled() ? await getSetting("simulated_now", null) : null;
  // il modulo (nel browser) mostra nomi e destinatari delle carte: gli serve l'area «cardInfo» del dizionario
  const wizard = (
    <I18nProvider namespaces={["cardInfo", "wizard", "benchmarkKind", "holidays", "seasonPlan", "masterSeason"]}>
      <SeasonWizard today={today} extra={extra} suggestedStart={suggestedStart} simulatedNow={simulated} benchmarks={benchmarks} factorList={<FactorShortList locale={await getLocale()} newTab />} />
    </I18nProvider>
  );

  if (!open.length) {
    return (
      <div className="space-y-6">
        {resetDone}
        {wizard}
        {archive}
      </div>
    );
  }

  // stagioni aperte (anche più d'una in parallelo, anche dei giocatori «Privilege»), dalla più recente
  const creatorIds = [...new Set(open.map((s) => s.createdBy).filter((id): id is number => id != null && id !== master.id))];
  const creators = creatorIds.length
    ? await (await getDb()).select({ id: schema.users.id, nickname: schema.users.nickname, role: schema.users.role }).from(schema.users).where(inArray(schema.users.id, creatorIds))
    : [];
  const creatorName = (id: number | null) => creators.find((c) => c.id === id && c.role !== "master")?.nickname ?? null;
  const rows = await Promise.all(open.map((season) => seasonRow(season, { now, benchmarks, extra, creatorName: creatorName(season.createdBy) })));
  return (
    <div className="space-y-6">
      {resetDone}
      {edited}
      <I18nProvider namespaces={["cardInfo", "wizard", "benchmarkKind", "holidays", "seasonPlan", "masterSeason"]}>
        <SeasonRowList rows={rows} open={aperta} />
      </I18nProvider>
      <details className="group panel p-0">
        <summary className="flex cursor-pointer list-none items-center gap-4 px-5 py-4 font-display text-lg font-semibold text-gold hover:text-gold-bright">
          <span className="grid h-7 w-7 place-items-center rounded-full border border-gold/60 group-open:hidden" aria-hidden>
            ＋
          </span>
          <span className="hidden h-7 w-7 place-items-center rounded-full border border-gold/60 group-open:grid" aria-hidden>
            −
          </span>
          {t("newParallel")}
        </summary>
        <div className="border-t border-line p-1">{wizard}</div>
      </details>
      {archive}
    </div>
  );
}
