import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { NavBar } from "@/components/NavBar";
import { TickerTape } from "@/components/TickerTape";
import { SiteFooter } from "@/components/SiteFooter";
import { MarketClockStrip } from "@/components/MarketClock";
import { getGameClock } from "@/lib/game-clock";
import { getDb } from "@/db";
import { unreadCount } from "@/lib/messages";
import { radioUnread } from "@/lib/radio";
import { getSeasonOverview } from "@/lib/season-overview";
import { getGameContext } from "@/lib/game-context";

export default async function GameLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  if (user.mustChangePassword) redirect("/cambia-password");
  const master = user.role === "master";
  const [clock, unread, radio, ctx] = await Promise.all([
    getGameClock(),
    getDb().then((db) => unreadCount(db, user.id)),
    // Radio del Clan: messaggi nuovi nei canali dei propri clan (il Master non ha un clan)
    master ? Promise.resolve(0) : getDb().then((db) => radioUnread(db, user.id)).then((rows) => rows.reduce((n, r) => n + r.n, 0)),
    getGameContext(),
  ]);
  // carte da giocare in tutte le stagioni aperte (la scelta della stagione è nelle schede in cima alle pagine)
  const readyCards = master ? 0 : (await getSeasonOverview(user)).reduce((n, o) => n + o.readyCards, 0);
  return (
    <>
      <NavBar user={user} readyCards={readyCards} unread={unread} radio={radio} />
      <TickerTape />
      <MarketClockStrip timers={clock.timers} serverNow={clock.serverNow} seasonName={ctx.openSeasons.length > 1 ? (ctx.season?.name ?? null) : null} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5">{children}</main>
      <SiteFooter />
    </>
  );
}
