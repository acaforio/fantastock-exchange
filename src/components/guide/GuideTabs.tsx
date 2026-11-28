import Link from "@/components/Link";
import { getSeasonOverview } from "@/lib/season-overview";
import type { CurrentUser } from "@/lib/auth";
import { seasonStatus } from "@/components/SeasonTabs";
import { getFormat, getTranslations } from "@/i18n/server";

/**
 * Schede in cima alla Guida: «Guida generale» e il Regolamento di ogni stagione aperta.
 * Sono link semplici: leggere le regole di una stagione non cambia la stagione scelta per Portafoglio, Carte e Classifiche.
 */
export async function GuideTabs({ user, current }: { user: CurrentUser; current: number | null }) {
  const [overview, ts, t, f] = await Promise.all([getSeasonOverview(user), getTranslations("seasons"), getTranslations("guideTabs"), getFormat()]);
  const master = user.role === "master";
  const tab = (active: boolean) =>
    `min-w-0 border px-4 py-2 text-left transition sm:min-w-52 ${active ? "border-gold bg-tint-warn" : "border-line bg-panel hover:border-gold/60"}`;
  return (
    <nav className="mb-6 grid gap-1.5 sm:flex sm:flex-wrap" aria-label={t("aria")}>
      <Link href="/guida" aria-current={current === null ? "page" : undefined} className={tab(current === null)}>
        <span className={`block font-display font-semibold ${current === null ? "text-gold-bright" : "text-ivory"}`}>{t("general")}</span>
        <span className="block text-xs text-muted">{t("generalNote")}</span>
      </Link>
      {overview.map((o) => {
        const active = o.season.id === current;
        return (
          <Link key={`regolamento-${o.season.id}`} href={`/guida/stagione/${o.season.id}`} aria-current={active ? "page" : undefined} className={tab(active)}>
            <span className={`block font-display font-semibold ${active ? "text-gold-bright" : "text-ivory"}`}>
              {o.season.mode === "arena" ? "🏟️ " : "📜 "}
              {o.season.name}
            </span>
            <span className={`block text-xs ${o.plays ? "text-gain" : "text-muted"}`}>{t("rulebook", { status: seasonStatus(o, master, ts, f) })}</span>
          </Link>
        );
      })}
    </nav>
  );
}
