import Link from "@/components/Link";
import type { Season } from "@/lib/season";
import { getFormat, getTranslations } from "@/i18n/server";
import { DeleteSeasonForm } from "./DeleteSeasonForm";
import { ResetTestDataForm } from "./ResetTestDataForm";

/** Pannello Master: tutte le stagioni, azzeramento dei dati di prova, eliminazione delle stagioni passate */
export async function SeasonArchive({ seasons, openSeasonIds }: { seasons: Season[]; openSeasonIds: number[] }) {
  const tests = seasons.filter((s) => s.isTest);
  const past = seasons.filter((s) => !openSeasonIds.includes(s.id));
  if (!seasons.length) return null;
  const [t, f] = await Promise.all([getTranslations("masterSeason"), getFormat()]);
  const status = (s: string) => (s === "scheduled" || s === "active" || s === "finished" ? t(`status.${s}`) : s);
  return (
    <section className="panel" aria-label={t("archiveAria")}>
      <div className="band">
        <h2>{t("archiveTitle")}</h2>
      </div>
      <div className="p-4 sm:p-5">
        <p className="mt-1 text-sm text-muted">
          {t.rich("archiveText", {
            link: (c) => (
              <Link href="/albo-doro" className="text-gold hover:underline">
                {c}
              </Link>
            ),
          })}
        </p>

        {tests.length > 0 && (
          <div className="mt-5 rounded-xl border border-loss/40 bg-loss/5 p-4">
            <h3 className="font-display text-lg font-semibold text-ivory">{t("resetTitle")}</h3>
            <p className="mt-1 text-sm text-ink/90">{t.rich("resetText", { count: tests.length, list: tests.map((s) => s.name).join(", "), b: (c) => <b>{c}</b> })}</p>
            <ResetTestDataForm />
          </div>
        )}

        {past.length > 0 && (
          <ul className="mt-5 divide-y divide-line overflow-hidden rounded-xl border border-line">
            {past.map((s) => (
              <li key={s.id} className="px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="font-display font-semibold text-ivory">{s.name}</span>
                    {s.isTest && <span className="ml-2 rounded bg-loss/20 px-1.5 py-0.5 text-xs text-loss">{t("testTag")}</span>}
                    <span className="ml-2 text-sm text-muted">
                      {t("since", { date: f.fmtDate(s.startDate, true), status: status(s.status) })}
                    </span>
                  </div>
                  <Link href={`/classifiche?vista=reward&stagione=${s.id}`} className="font-display text-sm text-gold hover:underline">
                    {t("rankings")}
                  </Link>
                </div>
                <details className="mt-2">
                  <summary className="cursor-pointer text-sm text-muted hover:text-loss">{t("deleteThis")}</summary>
                  <div className="mt-3">
                    <DeleteSeasonForm seasonId={s.id} name={s.name} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
