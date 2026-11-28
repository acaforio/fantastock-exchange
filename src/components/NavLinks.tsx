"use client";

import Link from "@/components/Link";
import { usePathname } from "next/navigation";
import { useTranslations } from "@/i18n/client";

/**
 * Menu a «tasti funzione» (stile terminale). Un solo elenco di link:
 * - su PC (≥ 1024 px) una riga di tasti «F1 DASHBOARD …»;
 * - sotto i 1024 px una griglia 4 × 2 di tasti alti 44 px, sempre tutta visibile (niente scorrimento di lato).
 * Le scritte F1…F8 sono solo decorative (scelta dell'utente del 15/11/2026): `aria-hidden`, così il nome del link resta «Clan (1)», «Carte (1)»…
 */
export function NavLinks({ links }: { links: { href: string; label: string; short?: string; exact?: boolean }[] }) {
  const pathname = usePathname();
  const t = useTranslations("nav");
  return (
    <nav aria-label={t("menu")} className="grid grid-cols-4 gap-1 lg:flex lg:gap-[3px]">
      {links.map((l, i) => {
        const active = l.href === "/" || l.exact ? pathname === l.href : pathname.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-11 min-w-0 flex-col justify-center gap-0.5 border px-1 font-mono uppercase transition lg:min-h-7 lg:flex-row lg:items-center lg:gap-1.5 lg:px-1.5 ${
              active ? "border-gold bg-gold text-bg" : "border-line bg-panel text-ink hover:border-gold"
            }`}
          >
            <span aria-hidden className={`text-[10px] font-medium leading-none ${active ? "text-[#4a3a12]" : "text-amber"}`}>
              F{i + 1}
            </span>
            {l.short && l.short !== l.label ? (
              // forma breve sotto i 1024 px (es. «Honours» per «Hall of Fame»): la casella del telefono è larga ~80 px
              <>
                <span className="truncate text-[11px] font-semibold leading-none lg:hidden">{l.short}</span>
                <span className="hidden truncate font-semibold leading-none lg:inline lg:text-[10px] lg:tracking-[0.02em]">{l.label}</span>
              </>
            ) : (
              <span className="truncate text-[11px] font-semibold leading-none lg:text-[10px] lg:tracking-[0.02em]">{l.label}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
