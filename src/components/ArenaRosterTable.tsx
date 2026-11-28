import type { CurrentUser } from "@/lib/auth";
import type { Season, Session } from "@/lib/season";
import { getArenaRoster } from "@/lib/arena-roster";
import { getFormat, getLocale, getTranslations } from "@/i18n/server";
import { clanFundName } from "@/lib/clan-fund";
import { remindMember } from "@/app/(game)/clan/actions";
import { Avatar } from "./Avatar";
import { ClanBadge } from "./ClanBadge";
import { ActionForm } from "./ActionForm";

/**
 * Portafoglio di un'Arena: in cima, la situazione della rosa del proprio clan (chi ha registrato, chi ha ribilanciato)
 * con «Sollecita» per il Leader. Chi non è nella rosa vede invece il messaggio per caso (ArenaHint).
 * Sul telefono ogni compagno è una scheda: nome e «Sollecita» sulla prima riga, le due sessioni sulla seconda;
 * cosa succede a chi non registra è detto una volta sola sotto la tabella, con la scadenza.
 */
export async function ArenaRosterTable({ season, sessions, user, now }: { season: Season; sessions: Session[]; user: CurrentUser; now: Date }) {
  const [{ clans, rebalance, deadline, racing }, t, tc, f, locale] = await Promise.all([
    getArenaRoster(season, sessions, now),
    getTranslations("arenaRoster"),
    getTranslations("clanCommon"),
    getFormat(),
    getLocale(),
  ]);
  const mine = clans.find((c) => c.members.some((m) => m.userId === user.id));
  // chi non è nella rosa vede il messaggio per caso (ArenaHint): niente tabella
  if (!mine) return null;

  const isLeader = mine.clan.leaderId === user.id;
  const first = rebalance?.number === 1;
  const missing = rebalance ? mine.members.filter((m) => !m.saved).length : 0;
  const by = deadline ? t("by", { at: f.fmtDateTimeRome(deadline) }) : "";
  return (
    <section className="panel" aria-label={t("aria")}>
      <div className="band">
        <ClanBadge logo={mine.clan.logo} size={28} title={mine.clan.name} />
        <h2 className="min-w-0 flex-1 truncate">{clanFundName(mine.clan, locale)}</h2>
        {rebalance && (
          <span className={`whitespace-nowrap border px-2 py-0.5 font-mono text-[11px] ${mine.saved === mine.total ? "border-gain/50 text-gain" : "border-loss/50 text-loss"}`}>
            {t("countSaved", { saved: mine.saved, total: mine.total, what: first ? t("inserted") : t("rebalanced") })}
          </span>
        )}
      </div>
      <p className="px-4 pt-3 text-xs text-muted">
        {rebalance ? (first ? t("introFirst", { by }) : t("introRebalance", { n: rebalance.number, by })) : t("introNone")}
      </p>
      <div className="md:overflow-x-auto">
        <table className="data-table table-cards cards-roster md:min-w-[520px]">
          <thead>
            <tr>
              <th className="text-left">{t("colPlayer")}</th>
              {racing && <th className="text-left">{t("colRacing", { n: racing.number })}</th>}
              {rebalance && <th className="text-left">{first ? t("colFirst") : t("colRebalance", { n: rebalance.number })}</th>}
              {rebalance && isLeader && <th className="text-right" />}
            </tr>
          </thead>
          <tbody>
            {mine.members.map((m) => (
              <tr key={`rosa-${m.userId}`}>
                <td data-wide>
                  <span className="flex min-w-0 items-center gap-2 font-display text-ivory">
                    <Avatar value={m.avatar} size={26} />
                    <span className="min-w-0 truncate">{m.nickname}</span>
                    {m.userId === mine.clan.leaderId && <span className="shrink-0 whitespace-nowrap text-xs text-gold">{tc("leaderTag")}</span>}
                  </span>
                </td>
                {racing && (
                  <td data-label={t("labelSession", { n: racing.number })} className="whitespace-nowrap">
                    {m.inGame === "live" ? <span className="text-gain">{t("live")}</span> : m.inGame === "penalty" ? <span className="text-loss">{t("penalty")}</span> : "—"}
                  </td>
                )}
                {rebalance && (
                  <td data-label={first ? t("labelPortfolio") : t("labelSession", { n: rebalance.number })} className="whitespace-nowrap">
                    {m.saved ? <span className="text-gain">{first ? t("savedFirst") : t("savedRebalance")}</span> : <span className="text-loss">{t("notYet")}</span>}
                  </td>
                )}
                {rebalance && isLeader && (
                  <td data-action className="text-right">
                    {!m.saved && m.userId !== user.id && (
                      <div className="inline-block text-left">
                        <ActionForm action={remindMember} hidden={{ seasonId: season.id, userId: m.userId }} label={t("nudge")} className="btn-ghost px-3 py-1 text-xs" />
                        {m.remindedAt && <div className="text-[11px] text-muted">{t("lastNudge", { time: f.fmtTimeRome(new Date(m.remindedAt)) })}</div>}
                      </div>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-1.5 px-4 py-3 text-xs text-muted">
        {missing > 0 && (
          <p className="border-l-2 border-loss/60 pl-2 text-ink/90">
            ⏳ {first ? t("missingFirst", { by }) : t("missingRebalance", { by, n: rebalance!.number })}
          </p>
        )}
        <p>{t("footer", { nudge: isLeader && rebalance ? t("footerNudge") : "" })}</p>
      </div>
    </section>
  );
}
