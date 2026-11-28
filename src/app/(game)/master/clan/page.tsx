import Link from "@/components/Link";
import { requireMaster } from "@/lib/auth";
import { getClans } from "@/lib/clans";
import { getFormat } from "@/i18n/server";
import { ClanBadge } from "@/components/ClanBadge";
import { ActionForm } from "@/components/ActionForm";
import { dissolveClan } from "@/app/(game)/clan/actions";
import { clearRadio } from "@/app/(game)/clan/radio-actions";
import { getDb } from "@/db";
import { radioChannels } from "@/lib/radio";
import { radioHref } from "@/lib/radio-rules";
import { getTranslations } from "@/i18n/server";

/** Master → Clan: clan attivi (creati liberamente dai giocatori, niente approvazione dalla 2.3; il Master può scioglierli) e Radio dei clan */
export default async function MasterClanPage(props: PageProps<"/master/clan">) {
  await requireMaster();
  const sp = await props.searchParams;
  const cleared = typeof sp.radio === "string" ? sp.radio : null;
  const [approved, channels, t, tr, f] = await Promise.all([
    getClans(["approved"]),
    getDb().then((db) => radioChannels(db)),
    getTranslations("masterClans"),
    getTranslations("radio"),
    getFormat(),
  ]);
  const { fmtDateTimeRome } = f;

  return (
    <div className="space-y-6">
      <section className="panel" aria-label={t("aria")}>
        <div className="band">
          <h2>{t("title")}</h2>
        </div>
        <div className="p-4 sm:p-5">
          <p className="mt-1 text-sm text-muted">{t("intro")}</p>
          {approved.length === 0 ? (
            <p className="mt-2 text-muted">{t("none")}</p>
          ) : (
            <ul className="mt-4 divide-y divide-line overflow-hidden rounded-xl border border-line">
              {approved.map((c) => (
                <li key={`clan-${c.id}`} className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <ClanBadge logo={c.logo} size={40} title={c.name} />
                    <Link href={`/clan/${c.id}`} className="font-display font-semibold text-ivory hover:underline">
                      {c.name}
                    </Link>
                    <span className="text-sm text-muted">
                      {t("line", { count: c.members.length, leader: c.members.find((m) => m.userId === c.leaderId)?.nickname ?? "—", date: fmtDateTimeRome(c.createdAt) })}
                    </span>
                  </div>
                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm text-muted hover:text-loss">{t("dissolveThis")}</summary>
                    <div className="mt-3 max-w-lg">
                      <ActionForm action={dissolveClan} hidden={{ clanId: c.id }} label={t("dissolve")} className="btn-danger" confirm={c.name}>
                        <input name="note" className="input" placeholder={t("reason")} maxLength={200} aria-label={t("reasonAria")} />
                      </ActionForm>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section id="radio" className="panel p-6" aria-label={t("radioAria")}>
        <h2 className="headline text-2xl">📻 {tr("name")}</h2>
        <p className="mt-1 text-sm text-muted">{t("radioIntro")}</p>
        {cleared && <p className="mt-3 text-sm text-gain">{t("cleared", { name: cleared })}</p>}
        {channels.length === 0 ? (
          <p className="mt-4 text-muted">{t("radioNone")}</p>
        ) : (
          <ul className="mt-4 divide-y divide-line overflow-hidden rounded-xl border border-line">
            {channels.map((c) => (
              <li key={`radio-${c.seasonId}-${c.clanId}`} className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <ClanBadge logo={c.clanLogo} size={32} title={c.clanName} />
                  <span className="font-display font-semibold text-ivory">{c.clanName}</span>
                  <span className="text-sm text-muted">
                    {t("channel", {
                      season: c.seasonName,
                      state: c.seasonStatus === "finished" ? t("stateFinished") : c.seasonStatus === "active" ? t("stateLive") : t("stateWaiting"),
                      count: c.n,
                      date: fmtDateTimeRome(new Date(c.last)),
                    })}
                  </span>
                  <Link href={radioHref(c.clanId, c.seasonId)} className="ml-auto font-display text-sm text-gold hover:underline">
                    {t("open")}
                  </Link>
                </div>
                <details className="mt-2">
                  <summary className="cursor-pointer text-sm text-muted hover:text-loss">{t("clearThis")}</summary>
                  <div className="mt-3 max-w-lg">
                    <ActionForm action={clearRadio} hidden={{ seasonId: c.seasonId, clanId: c.clanId }} label={t("clear")} className="btn-danger" confirm={c.clanName} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
