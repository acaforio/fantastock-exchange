import { Fragment } from "react";
import Link from "@/components/Link";
import { FACTORS } from "@/lib/factor-catalog";
import { groupIssues, type FactorIssue } from "@/lib/factor-status";
import { getFormat, getTranslations } from "@/i18n/server";

/** Pagina di un fattore in una stagione: quella del portafoglio, oppure (se non è ancora in gara) quella con identikit e nota */
export const factorHref = (seasonId: number, f: { key: string; id: number | null }) => (f.id ? `/benchmark/${f.id}` : `/fattore/${seasonId}/${f.key}`);

/** Nota per i fattori che non erano pronti alla partenza: cosa è successo e cosa accadrà (niente se non ce ne sono) */
export async function FactorIssuesNote({ issues, seasonId, capital }: { issues: FactorIssue[]; seasonId: number; capital: string }) {
  if (!issues.length) return null;
  const [t, f] = await Promise.all([getTranslations("factorTeam"), getFormat()]);
  return (
    <div role="note" aria-label={t("issuesAria")} className="space-y-2 border border-gold/60 bg-tint-warn px-4 py-3 text-sm text-ink/90">
      {groupIssues(issues).map((g) => (
        <p key={`${g.kind}-${g.session}`} data-factor-issue={g.kind}>
          <span aria-hidden>⚠️ </span>
          {t.rich(`issue.${g.kind}`, {
            count: g.factors.length,
            session: g.session,
            date: g.date ? f.fmtDate(g.date) : "",
            capital,
            names: () =>
              g.factors.map((x, i) => (
                <Fragment key={x.key}>
                  {i > 0 && ", "}
                  <Link href={factorHref(seasonId, x)} className="font-semibold text-gold-bright hover:underline">
                    {FACTORS[x.key].name}
                  </Link>
                </Fragment>
              )),
          })}
        </p>
      ))}
    </div>
  );
}
