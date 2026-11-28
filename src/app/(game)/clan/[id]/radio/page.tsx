import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth";
import { listRadio, markRadioRead, radioAccess } from "@/lib/radio";
import { RADIO_PAGE } from "@/lib/radio-rules";
import { getTranslations } from "@/i18n/server";
import { I18nProvider } from "@/i18n/provider";
import { ClanBadge } from "@/components/ClanBadge";
import { RadioRoom } from "../../RadioRoom";

/**
 * 📻 Radio del Clan: la chat del clan per un'Arena (`?arena=ID`). Scrivono i membri del clan finché l'Arena è aperta,
 * il Master legge tutto e cancella; a fine Arena resta in sola lettura. Gli altri clan non la vedono mai.
 */
export default async function RadioPage(props: PageProps<"/clan/[id]/radio">) {
  const user = await requireUser();
  const { id } = await props.params;
  const sp = await props.searchParams;
  const db = await getDb();
  const clanId = Number(id);
  const seasonId = Number(sp.arena);
  const access = await radioAccess(db, user, seasonId, clanId);
  if (!access) notFound();
  const [messages, t] = await Promise.all([listRadio(db, seasonId, clanId), getTranslations("radio")]);
  const last = messages.reduce((m, x) => Math.max(m, x.id), 0);
  if (access.member) await markRadioRead(db, user.id, seasonId, clanId, last);
  const { clan, season } = access;

  return (
    <div className="space-y-5">
      <Link href={`/clan/${clan.id}`} className="font-display text-sm text-gold hover:underline">
        ← {clan.name}
      </Link>
      <section className="panel space-y-4 p-4 sm:p-5" aria-label={t("name")}>
        <div className="flex flex-wrap items-center gap-4 border-b border-line pb-4">
          <ClanBadge logo={clan.logo} size={56} title={clan.name} />
          <div className="min-w-0 flex-1">
            <p className="kicker">
              {t("kicker", {
                season: season.name,
                mode: access.mode === "live" ? t("modeLive") : access.mode === "waiting" ? t("modeWaiting") : t("modeReadonly"),
              })}
            </p>
            <h1 className="headline text-3xl">📻 {t("name")}</h1>
            <p className="mt-1 text-sm text-muted">
              {t.rich("intro", {
                clan: clan.name,
                more: messages.length >= RADIO_PAGE ? t("lastN", { n: RADIO_PAGE }) : "",
                b: (c) => <b className="text-ivory">{c}</b>,
              })}
            </p>
          </div>
        </div>
        <I18nProvider namespaces={["radio"]}>
        <RadioRoom
          seasonId={season.id}
          clanId={clan.id}
          meId={user.id}
          leaderId={clan.leaderId}
          initial={messages}
          initialPinned={access.pinnedId}
          serverTime={new Date().toISOString()}
          canWrite={access.canWrite}
          mode={access.mode}
          isLeader={access.leader}
          isMaster={access.master}
        />
        </I18nProvider>
      </section>
    </div>
  );
}
