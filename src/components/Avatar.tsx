"use client";

import { avatarTitle, parseAvatar } from "@/lib/avatars";
import { useTranslations } from "@/i18n/client";
import { asTr } from "@/i18n/tr";

/**
 * Avatar senza cornice né sfondo (stile «Terminale di lusso», scelta dell'utente del 15/11/2026):
 * l'immagine si appoggia sul colore del riquadro in cui sta. Le foto personali e gli avatar «Gerarchia» riempiono il riquadro.
 */
export function Avatar({ value, size = 40, className = "" }: { value: string; size?: number; className?: string }) {
  // nome del personaggio al passaggio del mouse: area «avatarNames», mandata a tutte le pagine
  const title = avatarTitle(value, asTr(useTranslations("avatarNames")));
  const { src, full } = parseAvatar(value);
  const img = full ? size : Math.round(size * 0.82);
  return (
    <span title={title} className={`inline-flex shrink-0 items-center justify-center overflow-hidden ${className}`} style={{ width: size, height: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- piccoli SVG statici o immagine personale */}
      <img src={src} alt="" width={img} height={img} draggable={false} className={full ? "h-full w-full object-cover" : ""} />
    </span>
  );
}
