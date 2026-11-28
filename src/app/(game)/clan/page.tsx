import Link from "@/components/Link";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth";
import { getClans, getMyClanId, openArenas } from "@/lib/clans";
import { CLAN_MAX_MEMBERS } from "@/lib/arena";
import { ClanBadge } from "@/components/ClanBadge";
import { JoinClanButton } from "./JoinClanButton";
import { getTranslations } from "@/i18n/server";
import { I18nProvider } from "@/i18n/provider";

/**
 * Menu → Clan: chi è in un clan va direttamente alla pagina del suo clan; gli altri vedono l'elenco dei clan attivi
 * (con «Dettagli» ed «Entra») e il pulsante «Crea un clan». `?elenco=1` mostra l'elenco anche a chi ha un clan.
 */
export default async function ClansPage(props: PageProps<"/clan">) {
  const user = await requireUser();
  const sp = await props.searchParams;
  const db = await getDb();
  const [clans, myClanId, arenas, t, tc] = await Promise.all([
    getClans(["approved"]),
    getMyClanId(db, user.id),
    openArenas(db),
    getTranslations("clanList"),
    getTranslations("clanCommon"),
  ]);
  if (myClanId && sp.elenco !== "1") redirect(`/clan/${myClanId}`);
  const isMaster = user.role === "master";
  // creare un clan ed entrarci si può sempre, anche con un'Arena aperta (regola dell'utente del 7/11/2026)
  const canJoin = !myClanId && !isMaster;

  const b = (c: React.ReactNode) => <b>{c}</b>;
  return (
    <I18nProvider namespaces={["clanForm"]}>
    <div className="space-y-6">
      <section className="panel flex flex-wrap items-end justify-between gap-4 p-8">
        <div className="min-w-0 max-w-3xl">
          <p className="kicker">Take Profit Arena</p>
          <h1 className="headline mt-1 text-3xl">{t("title")}</h1>
          <p className="mt-2 text-muted">
            {t.rich("intro", {
              max: CLAN_MAX_MEMBERS,
              b: (c) => <b className="text-ivory">{c}</b>,
              gold: (c) => <b className="text-gold-bright">{c}</b>,
            })}
          </p>
        </div>
        {canJoin && (
          <Link href="/clan/nuovo" className="btn-primary">
            {t("create")}
          </Link>
        )}
        {myClanId && (
          <Link href={`/clan/${myClanId}`} className="btn-ghost">
            {t("mine")}
          </Link>
        )}
      </section>

      {myClanId && (
        <p className="panel border-gold/40 px-5 py-3 text-sm text-ink/90">
          {t.rich("oneRole", { b })}
        </p>
      )}

      {isMaster && (
        <p className="panel border-gold/50 px-5 py-3 text-sm text-ink/90">
          {t.rich("master", {
            b,
            link: (c) => (
              <Link href="/master/clan" className="font-display text-gold hover:underline">
                {c}
              </Link>
            ),
          })}
        </p>
      )}

      {arenas.length > 0 && (
        <p className="panel border-gold/50 px-5 py-3 text-sm text-ink/90">
          {t.rich("arenaOpen", { list: arenas.map((a) => a.name).join(", "), b })}
        </p>
      )}

      <section aria-label={t("listAria")}>
        {clans.length === 0 ? (
          <p className="panel p-8 text-center text-muted">{canJoin ? t("noneCreate") : t("none")}</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {clans.map((c) => (
              <li key={`clan-${c.id}`} className="panel flex flex-wrap items-center gap-4 p-4">
                <ClanBadge logo={c.logo} size={64} title={c.name} />
                <div className="min-w-0 flex-1">
                  <div className="font-display text-lg font-semibold text-ivory">{c.name}</div>
                  {c.motto && <div className="truncate text-sm italic text-ink/80">«{c.motto}»</div>}
                  <div className="text-xs text-muted">
                    {tc("membersLine", { count: c.members.length, max: CLAN_MAX_MEMBERS, leader: c.members.find((m) => m.userId === c.leaderId)?.nickname ?? "—" })}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Link href={`/clan/${c.id}`} className="btn-ghost px-4 py-2 text-sm">
                    {t("details")}
                  </Link>
                  {canJoin && c.members.length < CLAN_MAX_MEMBERS && <JoinClanButton clanId={c.id} name={c.name} />}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
    </I18nProvider>
  );
}
