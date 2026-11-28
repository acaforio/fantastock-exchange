import Link from "@/components/Link";
import { getTranslations } from "@/i18n/server";

/** Schede dell'Albo d'oro: le stagioni concluse e le statistiche di carriera dei giocatori */
export async function HallTabs({ current }: { current: "stagioni" | "players" }) {
  const t = await getTranslations("hall");
  const tabs = [
    { id: "stagioni", href: "/albo-doro", label: t("tabSeasons") },
    { id: "players", href: "/albo-doro/giocatori", label: t("tabPlayers") },
  ] as const;
  return (
    <nav className="flex justify-center gap-2" aria-label={t("tabsAria")}>
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={t.href}
          aria-current={t.id === current ? "page" : undefined}
          className={`flex min-h-9 items-center border px-4 font-mono text-xs font-semibold uppercase tracking-[0.08em] ${t.id === current ? "border-gold bg-gold text-bg" : "border-line bg-panel text-ink hover:border-gold"}`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
