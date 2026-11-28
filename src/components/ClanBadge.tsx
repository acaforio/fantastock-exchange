import { clanLogoSrc } from "@/lib/clan-logos";
import { getTranslations } from "@/i18n/server";

/** Stemma di un clan (l'immagine ha già la sua cornice: niente sfondo, solo un'ombra) */
export async function ClanBadge({ logo, size = 40, className = "", title }: { logo: string | null | undefined; size?: number; className?: string; title?: string }) {
  const t = title ? await getTranslations("clanCommon") : null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={clanLogoSrc(logo)}
      alt={t && title ? t("crestOf", { name: title }) : ""}
      title={title}
      width={size}
      height={size}
      className={`inline-block shrink-0 drop-shadow-[0_3px_6px_rgba(0,0,0,0.45)] ${className}`}
    />
  );
}
