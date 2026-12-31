import { notFound, redirect } from "next/navigation";
import Link from "@/components/Link";
import { requireUser } from "@/lib/auth";
import { getSessions } from "@/lib/season";
import { getSeasonById } from "@/lib/archive";
import { getSeasonBenchmarks } from "@/lib/benchmark-library";
import { FACTORS, isFactorKey } from "@/lib/factor-catalog";
import { factorIssues } from "@/lib/factor-status";
import { moneyCurrency } from "@/lib/fx";
import { getFormat, getLocale, getTranslations } from "@/i18n/server";
import { BenchmarkBadge } from "@/components/BenchmarkBadge";
import { FactorIssuesNote } from "@/components/FactorIssuesNote";
import { FactorProfileText, factorNote } from "@/components/guide/FactorProfiles";

/** Un fattore di una stagione che non ha (ancora) un portafoglio: identikit e cosa accadrà. Con il portafoglio si va alla sua pagina */
export default async function FactorPage(props: PageProps<"/fattore/[seasonId]/[key]">) {
  await requireUser();
  const { seasonId, key } = await props.params;
  const season = Number.isInteger(Number(seasonId)) ? await getSeasonById(Number(seasonId)) : null;
  if (!season || season.factorTeam === "off" || season.mode === "arena" || !isFactorKey(key)) notFound();
  const [frozen, sessions, t, f, locale] = await Promise.all([getSeasonBenchmarks(season.id), getSessions(season.id), getTranslations("factorTeam"), getFormat(), getLocale()]);
  const bought = frozen.find((b) => b.factorKey === key);
  if (bought) redirect(`/benchmark/${bought.id}`);
  const issues = factorIssues(season, sessions, frozen).filter((i) => i.key === key);
  return (
    <div className="space-y-6">
      <section className="panel flex flex-col items-center gap-6 p-6 sm:flex-row">
        <BenchmarkBadge value={FACTORS[key].avatar} size={104} />
        <div className="text-center sm:text-left">
          <p className="kicker">Factor Team · {season.name}</p>
          <h1 className="headline mt-1 text-4xl italic">{FACTORS[key].name}</h1>
          <p className="mt-2 text-muted">{t("noPortfolio")}</p>
        </div>
      </section>
      {issues.length > 0 ? (
        <FactorIssuesNote issues={issues} seasonId={season.id} capital={f.fmtMoney(season.initialCapital, 0, moneyCurrency(season))} />
      ) : (
        sessions[0] && <p className="border border-line bg-panel px-4 py-3 text-sm text-ink/90">{t("beforeStart", { date: f.fmtDate(sessions[0].entryDate) })}</p>
      )}
      <section className="panel">
        <div className="band">
          <h2>{t("profile")}</h2>
        </div>
        <div className="p-4 sm:p-5">
          <FactorProfileText factor={key} locale={locale} />
          <p className="mt-4 text-sm text-muted">{factorNote(locale)}</p>
        </div>
      </section>
      <p className="text-center">
        <Link href={`/classifiche?stagione=${season.id}`} className="font-display text-sm text-gold hover:underline">
          {t("back")}
        </Link>
      </p>
    </div>
  );
}
