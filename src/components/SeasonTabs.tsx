import { getSeasonOverview, type SeasonOverview } from "@/lib/season-overview";
import type { Format } from "@/lib/format";
import { getFormat, getTranslations } from "@/i18n/server";
import type { CurrentUser } from "@/lib/auth";
import { SeasonTabsClient, type SeasonTab } from "./SeasonTabsClient";

/** Stato del giocatore in una stagione, in breve (sotto il nome della scheda) */
export type SeasonsT = Awaited<ReturnType<typeof getTranslations<"seasons">>>;

export function seasonStatus(o: SeasonOverview, master: boolean, t: SeasonsT, f: Format): string {
  if (o.season.status === "noquorum") return t("status.noquorum");
  if (master) return o.racing ? t("status.masterRacing", { n: o.racing }) : o.started ? t("status.masterStarted") : t("status.masterScheduled");
  if (o.plays) {
    if (o.deadline) return t("status.playsDeadline", { n: o.deadline.number, at: f.fmtDateTimeRome(o.deadline.at) });
    return o.racing ? t("status.playsRacing", { n: o.racing }) : t("status.plays");
  }
  if (o.season.mode === "arena") return t("status.arena");
  if (o.canJoin) return o.started ? t("status.notEnrolledFrom", { n: o.joinFrom ?? 0 }) : t("status.notEnrolled");
  return t("status.notPlaying");
}

/**
 * Schede delle stagioni aperte in cima a Portafoglio, Carte e Classifiche: la scheda scelta vale per tutte le pagine.
 * Con una sola stagione resta una scheda sola (nome e stato), utile per sapere sempre di quale stagione si tratta.
 */
export async function SeasonTabs({ user, path }: { user: CurrentUser; path: string }) {
  const [overview, t, f] = await Promise.all([getSeasonOverview(user), getTranslations("seasons"), getFormat()]);
  if (!overview.length) return null;
  const master = user.role === "master";
  const tabs: SeasonTab[] = overview.map((o) => ({
    id: o.season.id,
    name: o.season.name,
    arena: o.season.mode === "arena",
    status: seasonStatus(o, master, t, f),
    plays: o.plays,
    cards: o.readyCards,
    current: o.shown,
  }));
  return <SeasonTabsClient tabs={tabs} path={path} />;
}
