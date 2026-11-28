"use client";

import { useState } from "react";
import { CLAN_LOGOS, CLAN_LOGO_FAMILIES, type ClanLogoFamily } from "@/lib/clan-logos";
import { useTranslations } from "@/i18n/client";

/** Scelta dello stemma del clan: famiglie in schede, solo immagini (nome e motto li scrive il Leader) */
export function ClanLogoPicker({ name = "logo", initial = "W01" }: { name?: string; initial?: string }) {
  const t = useTranslations("clanForm");
  const [value, setValue] = useState(initial);
  const [family, setFamily] = useState<ClanLogoFamily>(CLAN_LOGOS.find((l) => l.id === initial)?.family ?? "borsa");
  return (
    <div>
      <input type="hidden" name={name} value={value} />
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={t("familiesAria")}>
        {CLAN_LOGO_FAMILIES.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={f.id === family}
            onClick={() => setFamily(f.id)}
            className={`rounded-full border px-3 py-1 text-xs ${f.id === family ? "border-gold bg-gold/15 text-gold-bright" : "border-line text-muted hover:text-ivory"}`}
          >
            {t(`families.${f.id}`)}
          </button>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-5 gap-2 sm:grid-cols-8 lg:grid-cols-10">
        {CLAN_LOGOS.filter((l) => l.family === family).map((l) => (
          <button
            key={l.id}
            type="button"
            aria-pressed={l.id === value}
            aria-label={t("crestCode", { id: l.id })}
            onClick={() => setValue(l.id)}
            className={`grid aspect-square place-items-center rounded-xl border p-1 transition ${l.id === value ? "border-gold bg-gold/15" : "border-line hover:border-gold/50"}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={l.src} alt="" className="h-full w-full" />
          </button>
        ))}
      </div>
    </div>
  );
}
