import { requireMaster } from "@/lib/auth";
import { NavLinks } from "@/components/NavLinks";
import { getTranslations } from "@/i18n/server";

export default async function MasterLayout({ children }: LayoutProps<"/master">) {
  await requireMaster();
  const [t, tm] = await Promise.all([getTranslations("masterSettings"), getTranslations("masterSeason")]);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="kicker">{tm("controlRoom")}</p>
          <h1 className="headline mt-1 text-3xl">{tm("panel")}</h1>
        </div>
        <NavLinks
          links={[
            { href: "/master", label: tm("tabSeason"), exact: true },
            { href: "/master/giocatori", label: tm("tabPlayers") },
            { href: "/master/clan", label: tm("tabClans") },
            { href: "/master/calendario", label: tm("tabCalendar") },
            { href: "/master/prezzi", label: tm("tabPrices") },
            { href: "/master/benchmark", label: tm("tabBenchmarks") },
            { href: "/master/motore", label: tm("tabEngine") },
            { href: "/master/impostazioni", label: t("tab") },
          ]}
        />
      </div>
      {children}
    </div>
  );
}
