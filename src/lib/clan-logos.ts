// Stemmi dei clan (Take Profit Arena): solo immagini, scelte dall'utente il 1/11/2026 (tutte e 96).
// File in public/clan/<codice>.svg, generati da scripts/clan-logos/build_clan_logos.py. Nome e motto li sceglie il Leader.

export type ClanLogoFamily = "bandiere" | "calcio" | "medievali" | "fantasy" | "borsa";

/** Famiglie di stemmi (i nomi sono nel dizionario: «clanForm.families.<id>») */
export const CLAN_LOGO_FAMILIES: { id: ClanLogoFamily; prefix: string; count: number }[] = [
  { id: "bandiere", prefix: "B", count: 20 },
  { id: "calcio", prefix: "C", count: 36 },
  { id: "medievali", prefix: "M", count: 16 },
  { id: "fantasy", prefix: "F", count: 14 },
  { id: "borsa", prefix: "W", count: 10 },
];

export type ClanLogo = { id: string; family: ClanLogoFamily; src: string };

export const CLAN_LOGOS: ClanLogo[] = CLAN_LOGO_FAMILIES.flatMap((f) =>
  Array.from({ length: f.count }, (_, i) => {
    const id = `${f.prefix}${String(i + 1).padStart(2, "0")}`;
    return { id, family: f.id, src: `/clan/${id.toLowerCase()}.svg` };
  }),
);

export const DEFAULT_CLAN_LOGO = "W01";

export function isClanLogo(id: string): boolean {
  return CLAN_LOGOS.some((l) => l.id === id);
}

/** Immagine dello stemma (uno sconosciuto diventa quello predefinito) */
export function clanLogoSrc(id: string | null | undefined): string {
  return (CLAN_LOGOS.find((l) => l.id === id) ?? CLAN_LOGOS.find((l) => l.id === DEFAULT_CLAN_LOGO)!).src;
}
