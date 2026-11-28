import { getTodayNY } from "@/lib/clock";
import { getExtraClosedDays } from "@/lib/settings";
import { addDays, closedReasonText, isTradingDay, nyseHolidays } from "@/lib/calendar";
import { getFormat, getTranslations } from "@/i18n/server";
import { I18nProvider } from "@/i18n/provider";
import { asTr } from "@/i18n/tr";
import { removeClosedDay } from "../actions";
import { AddClosedDayForm } from "./AddClosedDayForm";
import { requireMaster } from "@/lib/auth";

export default async function MarketCalendarPage() {
  // controllo in ogni pagina: le pagine vengono preparate in parallelo alla cornice (layout)
  await requireMaster();
  const [today, extra, t, th, f] = await Promise.all([getTodayNY(), getExtraClosedDays(), getTranslations("masterCalendar"), getTranslations("holidays"), getFormat()]);
  const { fmtDate } = f;
  const open = isTradingDay(today, extra);
  const year = Number(today.slice(0, 4));
  const horizon = addDays(today, 400);
  const holidays = [year, year + 1]
    .flatMap((y) => [...nyseHolidays(y).entries()])
    .filter(([d]) => d >= today && d <= horizon)
    .sort(([a], [b]) => a.localeCompare(b));

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="panel">
        <div className="band">
          <h2>{t("holidays")}</h2>
        </div>
        <div className="p-4 sm:p-5">
          <p className="mb-4 text-muted">
            {t.rich("today", { date: fmtDate(today), state: open ? t("open") : t("closed"), st: (c) => <b className={open ? "text-gain" : "text-loss"}>{c}</b> })}
          </p>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {holidays.map(([d, name]) => (
              <li key={d} className="flex justify-between px-4 py-2.5">
                <span className="text-ivory">{closedReasonText(name, asTr(th))}</span>
                <span className="font-display text-sm text-muted">{fmtDate(d)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="panel">
        <div className="band">
          <h2>{t("extraTitle")}</h2>
        </div>
        <div className="p-4 sm:p-5">
          <p className="mb-4 text-muted">{t("extraText")}</p>
          <I18nProvider namespaces={["masterCalendar"]}>
            <AddClosedDayForm />
          </I18nProvider>
          <ul className="mt-4 space-y-2">
            {extra.length === 0 && <li className="text-muted">{t("none")}</li>}
            {extra.map((d) => (
              <li key={d} className="flex items-center justify-between rounded-lg border border-line bg-bg/50 px-4 py-2">
                <span>{fmtDate(d)}</span>
                <form action={removeClosedDay.bind(null, d)}>
                  <button className="text-sm text-loss hover:underline">{t("remove")}</button>
                </form>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
