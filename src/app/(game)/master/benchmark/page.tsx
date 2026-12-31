import { requireMaster } from "@/lib/auth";
import { getBenchmarkLibrary } from "@/lib/benchmark-library";
import { secContactEmail } from "@/lib/benchmark-import";
import { getStockInfos } from "@/lib/stocks";
import { getFormat, getTranslations } from "@/i18n/server";
import { BENCHMARK_MAX_STOCKS, MAX_13F_BENCHMARKS } from "@/lib/benchmarks";
import { BenchmarkManager, type BenchmarkView } from "./BenchmarkManager";
import { getOpenSeasons } from "@/lib/season";
import { FactorTeamPanel } from "./FactorTeamPanel";
import { I18nProvider } from "@/i18n/provider";

const BENCH_NS = ["avatars", "masterBench", "benchActions", "benchmarkKind", "masterFactors"] as const;

// la lettura di un 13F dalla SEC può richiedere qualche secondo, i dati del Factor Team anche un minuto
export const maxDuration = 180;

export default async function BenchmarkPage() {
  // controllo in ogni pagina: le pagine vengono preparate in parallelo alla cornice (layout)
  await requireMaster();
  const [t, f] = await Promise.all([getTranslations("masterBench"), getFormat()]);
  const { fmtDateTimeRome } = f;
  const b = (c: React.ReactNode) => <b>{c}</b>;
  const [library, open] = await Promise.all([getBenchmarkLibrary(), getOpenSeasons()]);
  const factorSeasons = open.filter((s) => s.factorTeam !== "off").map((s) => ({ id: s.id, name: s.name }));
  const infos = await getStockInfos([...new Set(library.flatMap((b) => b.items.map((i) => i.symbol)))]);
  const views: BenchmarkView[] = library.map((b) => ({
    id: b.id,
    name: b.name,
    kind: b.kind,
    avatar: b.avatar,
    description: b.description ?? "",
    cik: b.cik,
    filerName: b.filerName,
    reportPeriod: b.reportPeriod,
    filedAt: b.filedAt,
    checkedAt: b.checkedAt ? fmtDateTimeRome(b.checkedAt) : null,
    updatedAt: fmtDateTimeRome(b.updatedAt),
    items: b.items.map((i) => ({ ...i, name: infos.get(i.symbol)?.name ?? i.issuer ?? i.symbol, logoUrl: infos.get(i.symbol)?.logoUrl ?? null })),
    usedIn: b.usedIn,
  }));

  return (
    <div className="space-y-6">
      <section className="panel">
        <div className="band">
          <h2>📊 Benchmark</h2>
        </div>
        <div className="p-4 sm:p-5">
          <p className="mt-1 max-w-3xl text-muted">{t("intro")}</p>
          <details className="mt-4 rounded-xl border border-line bg-bg/40 p-4" aria-label={t("guideAria")}>
            <summary className="cursor-pointer font-display text-gold">{t("guide")}</summary>
            <div className="mt-3 grid gap-5 text-sm text-ink/90 lg:grid-cols-2">
              <div className="space-y-3">
                <h3 className="font-display text-ivory">{t("rulesTitle")}</h3>
                <ul className="list-disc space-y-1 pl-5">
                  <li>{t.rich("rule1", { max: BENCHMARK_MAX_STOCKS, max13f: MAX_13F_BENCHMARKS, b })}</li>
                  <li>{t.rich("rule2", { b })}</li>
                  <li>{t.rich("rule3", { b })}</li>
                  <li>{t.rich("rule4", { b })}</li>
                  <li>{t.rich("rule5", { b })}</li>
                </ul>
              </div>
              <div className="space-y-3">
                <h3 className="font-display text-ivory">{t("secTitle")}</h3>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>{t("sec1")}</li>
                  <li>{t.rich("sec2", { b })}</li>
                  <li>{t("sec3")}</li>
                  <li>{t.rich("sec4", { b })}</li>
                  <li>{t.rich("sec5", { b })}</li>
                  <li>{t("sec6")}</li>
                </ol>
                <p className="text-muted">{t("secMore")}</p>
              </div>
            </div>
          </details>
        </div>
      </section>
      {/* l'editor sceglie l'icona con il selettore degli avatar: gli serve il catalogo dei personaggi */}
      <I18nProvider namespaces={BENCH_NS}>
        <FactorTeamPanel seasons={factorSeasons} />
        <BenchmarkManager benchmarks={views} emailReady={!!secContactEmail()} />
      </I18nProvider>
    </div>
  );
}
