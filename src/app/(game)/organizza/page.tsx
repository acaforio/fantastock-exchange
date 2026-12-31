import { desc, eq } from "drizzle-orm";
import Link from "@/components/Link";
import { getDb, schema } from "@/db";
import { requireSeasonCreator } from "@/lib/auth";
import { getNow, getTodayNY } from "@/lib/clock";
import { getExtraClosedDays } from "@/lib/settings";
import { addDays, onOrAfter } from "@/lib/calendar";
import { getLocale } from "@/i18n/server";
import { FactorShortList } from "@/components/guide/FactorProfiles";
import { getBenchmarkLibrary } from "@/lib/benchmark-library";
import { SeasonWizard, type WizardBenchmark } from "../master/SeasonWizard";
import { SeasonRowList, seasonRow } from "../master/season-row";
import { redirect } from "next/navigation";
import { I18nProvider } from "@/i18n/provider";
import { getFormat, getTranslations } from "@/i18n/server";


/**
 * Pagina dei giocatori «Privilege»: creano stagioni di ogni tipo (anche Take Profit Arena) e le gestiscono
 * fino alla scadenza del 1° portafoglio. Le funzioni di amministrazione del gioco restano al Master.
 */
export default async function OrganizePage(props: PageProps<"/organizza">) {
  // controllo in ogni pagina: le pagine vengono preparate in parallelo alla cornice (layout)
  const user = await requireSeasonCreator();
  // il Master organizza dal suo pannello
  if (user.role === "master") redirect("/master");
  const { aperta, modificata } = await props.searchParams;
  const db = await getDb();
  const [mine, today, extra, now, library, t, f] = await Promise.all([
    db.select().from(schema.seasons).where(eq(schema.seasons.createdBy, user.id)).orderBy(desc(schema.seasons.id)),
    getTodayNY(),
    getExtraClosedDays(),
    getNow(),
    getBenchmarkLibrary(),
    getTranslations("organize"),
    getFormat(),
  ]);
  const benchmarks: WizardBenchmark[] = library.map((b) => ({ id: b.id, name: b.name, kind: b.kind, avatar: b.avatar, size: b.items.length }));
  const open = mine.filter((s) => s.status !== "finished");
  const past = mine.filter((s) => s.status === "finished");
  const rows = await Promise.all(open.map((season) => seasonRow(season, { now, benchmarks, extra, organizer: true })));
  // proposta: si parte tra circa una settimana
  const suggestedStart = onOrAfter(addDays(today, 7), extra);

  // il modulo della stagione (nel browser) mostra nomi e destinatari delle carte: area «cardInfo» del dizionario
  return (
    <I18nProvider namespaces={["cardInfo", "wizard", "benchmarkKind", "holidays", "seasonPlan", "masterSeason"]}>
    <div className="space-y-6">
      <section className="panel p-6">
        <p className="kicker">⭐ Privilege</p>
        <h1 className="headline mt-1 text-3xl">{t("title")}</h1>
        <p className="mt-2 text-muted">{t.rich("intro", { b: (c) => <b className="text-ink">{c}</b> })}</p>
      </section>

      {modificata && (
        <section className="border border-gain/50 bg-tint-gain px-5 py-4 text-ink/90">
          {t.rich("saved", { b: (c) => <b className="text-gain">{c}</b> })}
        </section>
      )}

      {rows.length > 0 && <SeasonRowList rows={rows} open={aperta} />}

      <details className="group panel p-0" open={!rows.length}>
        <summary className="flex cursor-pointer list-none items-center gap-4 px-5 py-4 font-display text-lg font-semibold text-gold hover:text-gold-bright">
          <span className="grid h-6 w-6 place-items-center border border-gold/70 font-mono text-sm text-gold group-open:hidden" aria-hidden>
            ＋
          </span>
          <span className="hidden h-6 w-6 place-items-center border border-gold/70 font-mono text-sm text-gold group-open:grid" aria-hidden>
            −
          </span>
          {t("newSeason")}
        </summary>
        <div className="border-t border-line p-1">
          <SeasonWizard today={today} extra={extra} suggestedStart={suggestedStart} benchmarks={benchmarks} factorList={<FactorShortList locale={await getLocale()} newTab />} />
        </div>
      </details>

      {past.length > 0 && (
        <section className="panel" aria-label={t("past")}>
          <div className="band">
            <h2>{t("past")}</h2>
          </div>
          <div className="p-4 sm:p-5">
            <ul className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line">
              {past.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <span>
                    <b className="font-display text-ivory">{s.name}</b>
                    <span className="ml-2 text-sm text-muted">
                      {t("since", { date: f.fmtDate(s.startDate, true), status: s.status === "finished" ? t("finished") : s.status })}
                    </span>
                  </span>
                  <Link href={`/classifiche?stagione=${s.id}`} className="font-display text-sm text-gold hover:underline">
                    {t("rankings")}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </div>
    </I18nProvider>
  );
}
