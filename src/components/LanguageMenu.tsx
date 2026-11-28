"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "@/i18n/client";
import { chooseLocale } from "@/i18n/actions";
import type { Locale } from "@/i18n/locales";

export type LanguageOption = { code: Locale; name: string; flag: string };

/** Icona 🌐 in alto: apre l'elenco delle lingue; la scelta vale subito (account o, per chi non è entrato, browser) */
export function LanguageMenu({ current, options }: { current: Locale; options: LanguageOption[] }) {
  const t = useTranslations("language");
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);

  // si chiude cliccando fuori o con Esc
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={box} className="relative shrink-0" data-language-menu>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("menu")}
        title={t("menu")}
        className="grid h-9 w-9 place-items-center border border-transparent hover:border-gold disabled:opacity-50"
        disabled={pending}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/guide/globe.svg" alt="" width={20} height={20} />
      </button>
      {open && (
        <ul role="menu" aria-label={t("label")} className="absolute right-0 top-full z-40 mt-1 min-w-40 border border-line bg-black py-1">
          {options.map((o) => (
            <li key={o.code} role="none">
              <button
                type="button"
                role="menuitemradio"
                aria-checked={o.code === current}
                lang={o.code}
                onClick={() => {
                  setOpen(false);
                  if (o.code !== current) start(() => chooseLocale(o.code));
                }}
                className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-row ${o.code === current ? "text-gold-bright" : "text-ivory"}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={o.flag} alt="" width={20} height={14} className="h-[14px] w-5 shrink-0 object-cover" />
                <span>{o.name}</span>
                {o.code === current && <span className="ml-auto" aria-hidden>✓</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
