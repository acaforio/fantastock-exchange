import Link from "@/components/Link";
import { Logo } from "./Logo";
import { Avatar } from "./Avatar";
import { NavLinks } from "./NavLinks";
import { LanguageSwitch } from "./LanguageSwitch";
import { logout } from "@/app/(auth)/actions";
import type { CurrentUser } from "@/lib/auth";
import { getTranslations } from "@/i18n/server";

export async function NavBar({ user, readyCards = 0, unread = 0, radio = 0 }: { user: CurrentUser; readyCards?: number; unread?: number; radio?: number }) {
  const master = user.role === "master"; // il Master organizza e non gioca: niente Portafoglio né Carte
  const t = await getTranslations("nav");
  const links = [
    { href: "/", label: t("dashboard") },
    ...(master ? [] : [{ href: "/portafoglio", label: t("portfolio") }]),
    { href: "/classifiche", label: t("standings") },
    // sul telefono una voce troppo lunga per la sua casella ha una forma breve (in italiano è la stessa: niente cambia)
    { href: "/albo-doro", label: t("hallOfFame"), short: t("hallOfFameShort") },
    // messaggi nuovi della Radio del Clan (come le carte: tra parentesi, così il menu resta su una riga)
    { href: "/clan", label: radio > 0 ? t("clanCount", { count: radio > 99 ? "99+" : String(radio) }) : t("clan") },
    ...(master ? [] : [{ href: "/carte", label: readyCards > 0 ? t("cardsCount", { count: String(readyCards) }) : t("cards") }]),
    { href: "/guida", label: t("guide") },
    { href: "/profilo", label: t("profile") },
  ];
  if (master) links.push({ href: "/master", label: t("master") });

  // Barra nera stile terminale. PC (≥ 1024 px): logo, tasti del menu, campanella, nome e avatar, Esci su UNA riga (misurata a 1024/1280/1360 in smoke-arena).
  // Telefono e tablet: in alto logo, campanella, avatar ed Esci; sotto la griglia 4 × 2 dei tasti.
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-black">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 lg:h-[54px] lg:flex-nowrap lg:py-0">
        <Link href="/" aria-label={t("home")} className="shrink-0">
          <Logo collapseText />
        </Link>
        <div className="order-last w-full lg:order-none lg:w-auto lg:min-w-0 lg:flex-1">
          <NavLinks links={links} />
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
          {/* Lingue: icona 🌐 (solo se il Master le ha accese; il Master la vede sempre). Sul telefono non ci sta accanto al logo
              (misurato il 22/11: servono 375 px su 358): lì la lingua si sceglie nel Profilo e resta nell'account */}
          <LanguageSwitch wrapperClassName="hidden sm:block" />
          {/* Messaggi: campanella con il numero dei non letti */}
          <Link
            href="/messaggi"
            className="relative grid h-9 w-9 shrink-0 place-items-center border border-transparent hover:border-gold"
            aria-label={unread ? t("messagesUnread", { count: String(unread) }) : t("messages")}
            title={t("messages")}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/guide/bell.svg" alt="" width={20} height={20} />
            {unread > 0 && (
              <span className="absolute -right-1 -top-1 min-w-[18px] rounded-full bg-loss px-1 text-center font-mono text-[10px] font-bold leading-[18px] text-white">
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </Link>
          <Link href="/profilo" data-me-avatar className="flex items-center gap-2.5">
            <div className="hidden text-right xl:block">
              <div className="text-sm font-semibold leading-tight text-ivory">{user.nickname}</div>
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-amber">{user.role === "master" ? t("roleMaster") : t("roleTrader")}</div>
            </div>
            <Avatar value={user.avatar} size={34} />
          </Link>
          <form action={logout}>
            <button className="btn-ghost min-h-8 px-3 py-1 text-[11px]" title={t("logout")}>
              {t("logout")}
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
