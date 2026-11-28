import Link from "@/components/Link";
import { getDb } from "@/db";
import type { CurrentUser } from "@/lib/auth";
import { arenaDeadline, arenaEnrollOpen, getClan, getMyClanId, getSeasonClans } from "@/lib/clans";
import { arenaHintCase, type ArenaHintCase } from "@/lib/arena";
import { getSessions, type Season } from "@/lib/season";
import { getFormat, getTranslations } from "@/i18n/server";
import { getNow } from "@/lib/clock";

type Hint = { kind: ArenaHintCase; title: string; links: { href: string; label: string; primary?: boolean }[] };

/** Che cosa manca per giocare l'Arena a chi non è nella rosa (un messaggio per caso, con i pulsanti giusti) */
export async function getArenaHint(user: CurrentUser, season: Season): Promise<Hint> {
  const db = await getDb();
  // ora del gioco (conta anche la macchina del tempo)
  const [sessions, clans, myClanId, now, t, f] = await Promise.all([
    getSessions(season.id),
    getSeasonClans(season.id),
    getMyClanId(db, user.id),
    getNow(),
    getTranslations("arenaHint"),
    getFormat(),
  ]);
  const clan = myClanId ? await getClan(myClanId) : null;
  const deadline = arenaDeadline(season, sessions);
  const until = deadline ? t("until", { at: f.fmtDateTimeRome(deadline) }) : "";
  const leader = clan?.members.find((m) => m.userId === clan.leaderId)?.nickname ?? t("theLeader");
  const kind = arenaHintCase({
    enrollOpen: arenaEnrollOpen(season, sessions, now),
    clanStatus: clan?.status ?? null,
    isLeader: !!clan && clan.leaderId === user.id,
    clanEnrolled: !!clan && clans.some((c) => c.clan.id === clan.id),
  });
  const mine = clan ? `/clan/${clan.id}` : "/clan";
  switch (kind) {
    case "closed":
      return { kind, title: t("closed"), links: [{ href: mine, label: t("goClans") }] };
    case "noclan":
      return {
        kind,
        title: t("noclan", { until }),
        links: [
          { href: "/clan?elenco=1", label: t("joinClan"), primary: true },
          { href: "/clan/nuovo", label: t("createClan") },
        ],
      };
    case "enroll":
      return { kind, title: t("enroll", { clan: clan!.name, until }), links: [{ href: mine, label: t("enrollBtn"), primary: true }] };
    case "waitleader":
      return { kind, title: t("waitLeader", { leader, clan: clan!.name, until }), links: [{ href: mine, label: t("myClan") }] };
    default:
      return { kind, title: t("notInRoster", { clan: clan!.name, leader, until }), links: [{ href: mine, label: t("myClan") }] };
  }
}

/** Il messaggio come riquadro (Portafoglio) o come riga (Dashboard → Stagioni attive) */
export async function ArenaHint({ user, season, compact = false }: { user: CurrentUser; season: Season; compact?: boolean }) {
  const [hint, t] = await Promise.all([getArenaHint(user, season), getTranslations("arenaHint")]);
  if (compact) {
    return (
      <p className="text-sm text-gold-bright" aria-label={t("aria")}>
        🛡️ {hint.title}
      </p>
    );
  }
  return (
    <section className="panel p-8 text-center" aria-label={t("aria")}>
      <h1 className="headline text-3xl">{t("portfolioTitle", { season: season.name })}</h1>
      <p className="mx-auto mt-2 max-w-2xl text-lg text-ink/90">{hint.title}</p>
      <p className="mt-1 text-sm text-muted">{t("explainer")}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-3">
        {hint.links.map((l) => (
          <Link key={l.href} href={l.href} className={l.primary ? "btn-primary" : "btn-ghost"}>
            {l.label}
          </Link>
        ))}
      </div>
    </section>
  );
}
