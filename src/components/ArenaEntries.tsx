import Link from "@/components/Link";
import type { Season, Session } from "@/lib/season";
import { getArenaRoster } from "@/lib/arena-roster";
import { ClanBadge } from "./ClanBadge";
import { getTranslations } from "@/i18n/server";

/**
 * Dashboard di un'Arena: la situazione dei portafogli per clan (un Fondo è completo quando tutta la rosa ha registrato),
 * i clan approvati non ancora iscritti e l'avviso se i clan iscritti sono meno di 2 (l'Arena non partirebbe).
 */
export async function ArenaEntries({ season, sessions, now }: { season: Season; sessions: Session[]; now: Date }) {
  const [{ clans, notEnrolled, rebalance }, t] = await Promise.all([getArenaRoster(season, sessions, now), getTranslations("arenaEntries")]);
  const playing = clans.filter((c) => !c.excluded);
  const complete = playing.filter((c) => c.total > 0 && c.saved === c.total).length;
  const before = sessions.every((s) => s.status === "upcoming");
  return (
    <div className="rounded-xl border border-gold/50 bg-gold/10 p-4" aria-label={t("aria")}>
      <div className="font-mono font-semibold text-[11px] uppercase tracking-[0.1em] text-gold">
        {t("title", { round: rebalance ? t("round", { n: rebalance.number }) : "" })}
      </div>
      {rebalance && (
        <div className="mt-1 flex items-baseline gap-2">
          <span className="num text-4xl font-semibold text-gold-bright">{complete}</span>
          <span className="font-display text-lg text-muted">/ {playing.length}</span>
          <span className="font-display text-sm text-ivory">{t("complete", { count: complete })}</span>
        </div>
      )}
      <ul className="mt-2 space-y-1.5">
        {playing.map((c) => (
          <li key={`fondo-${c.clan.id}`} className="flex items-center gap-2 text-sm">
            <ClanBadge logo={c.clan.logo} size={24} title={c.clan.name} />
            <Link href={`/clan/${c.clan.id}`} className="min-w-0 flex-1 truncate text-ivory hover:underline">
              {c.clan.name}
            </Link>
            {rebalance ? (
              <span className={c.saved === c.total ? "text-gain" : "text-loss"}>
                {c.saved === c.total ? "✓ " : ""}
                {t("portfolios", { saved: c.saved, total: c.total })}
              </span>
            ) : (
              <span className="text-muted">{t("players", { count: c.total })}</span>
            )}
          </li>
        ))}
        {notEnrolled.map((c) => (
          <li key={`fuori-${c.id}`} className="flex items-center gap-2 text-sm opacity-70">
            <ClanBadge logo={c.logo} size={24} title={c.name} />
            <span className="min-w-0 flex-1 truncate text-muted">{c.name}</span>
            <span className="text-muted">{before ? t("notEnrolled") : t("notPlaying")}</span>
          </li>
        ))}
      </ul>
      {before && playing.length < 2 && (
        <p className="mt-2 text-sm font-semibold text-loss">
          {t("tooFew", { count: playing.length })}
        </p>
      )}
    </div>
  );
}
