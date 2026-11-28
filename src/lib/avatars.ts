// Avatar a tema Wall Street: illustrazioni Fluent Emoji (Microsoft, licenza MIT) in /public/avatars.
// Valore salvato: "<id>:<colore sfondo>", es. "a-bull:emerald" oppure "p-banker-f-medium:navy".
// Immagine caricata dal giocatore: "u:<userId>:<versione>" (servita da /api/avatar/<userId>).

export type AvatarGroup = "animali" | "business" | "cult" | "facce" | "gerarchia";

// Nomi e motti dei personaggi sono nel dizionario: «avatarNames.<id>» (sempre disponibile nelle pagine) e «avatars.mottos.<id>».
import type { Tr } from "@/i18n/tr";

type Character = { id: string };

export const ANIMALS: Character[] = [
  { id: "bull" },
  { id: "bear" },
  { id: "wolf" },
  { id: "shark" },
  { id: "whale" },
  { id: "unicorn" },
  { id: "hawk" },
  { id: "dove" },
  { id: "gorilla" },
  { id: "pig" },
  { id: "chicken" },
  { id: "lion" },
  { id: "fox" },
  { id: "owl" },
  { id: "tiger" },
  { id: "goat" },
  { id: "duck" },
  { id: "fatcat" },
  { id: "blackcat" },
  { id: "dog" },
  { id: "dragon" },
  { id: "bison" },
  { id: "octopus" },
  { id: "sloth" },
  { id: "crocodile" },
  { id: "hamster" },
  { id: "turtle" },
];

export const BUSINESS: Character[] = [
  { id: "broker-m" },
  { id: "broker-f" },
  { id: "banker-m" },
  { id: "banker-f" },
  { id: "hedge" },
  { id: "tycoon" },
  { id: "quant-m" },
  { id: "quant-f" },
  { id: "analyst-m" },
  { id: "analyst-f" },
  { id: "short-m" },
  { id: "short-f" },
  { id: "knight-m" },
  { id: "knight-f" },
  { id: "regulator-m" },
  { id: "regulator-f" },
  { id: "guru-m" },
  { id: "guru-f" },
  { id: "ninja" },
];

export const FACES: Character[] = [
  { id: "money" },
  { id: "monocle" },
  { id: "cool" },
  { id: "nerd" },
  { id: "cowboy" },
  { id: "robot" },
  { id: "margin" },
  { id: "devil" },
  { id: "clown" },
];

// Personaggi-tipo ispirati alla commedia all'italiana anni '80-'90 (nessun volto reale)
export const CULT: Character[] = [
  { id: "ragioniere" },
  { id: "commissario" },
  { id: "vigilessa" },
  { id: "supplente" },
  { id: "dottoressa" },
  { id: "primario" },
  { id: "playboy" },
  { id: "soubrette" },
  { id: "pugile" },
  { id: "cuoco" },
  { id: "neomelodico" },
  { id: "vampiro" },
  { id: "zombie" },
  { id: "cumenda" },
  { id: "meccanico" },
  { id: "bagnino" },
  { id: "genio" },
  { id: "nonno" },
  { id: "sauna" },
  { id: "golfista" },
];

// La Gerarchia della banca, dallo Stageur al CEO: personaggi originali disegnati per FantaStock (mezzo busto, occupano tutto il riquadro)
export const HIERARCHY: Character[] = [
  { id: "stageur" },
  { id: "analista" },
  { id: "retail" },
  { id: "affluent" },
  { id: "private" },
  { id: "corporate" },
  { id: "hnwi" },
  { id: "coordinatore" },
  { id: "advisor" },
  { id: "cio" },
  { id: "ceo" },
];

/** Carnagioni dei personaggi d'affari (nomi nel dizionario: «avatars.tones.<id>») */
export const SKIN_TONES = [{ id: "light" }, { id: "medium-light" }, { id: "medium" }, { id: "medium-dark" }, { id: "dark" }] as const;

// Sfondi del "badge" stile Borsa
export const BACKGROUNDS = {
  navy: { label: "Blu notte", from: "#16325c", to: "#0b1a33" },
  emerald: { label: "Verde dollaro", from: "#0f5c3e", to: "#08311f" },
  gold: { label: "Oro", from: "#8a6a1f", to: "#3d2c08" },
  burgundy: { label: "Bordeaux", from: "#6b1d2e", to: "#350b15" },
  slate: { label: "Ardesia", from: "#3a4659", to: "#1a212c" },
  ivory: { label: "Avorio", from: "#e9dfc6", to: "#b9a982" },
} as const;

export type BackgroundId = keyof typeof BACKGROUNDS;

const PREFIX: Record<AvatarGroup, string> = { animali: "a", business: "p", cult: "c", facce: "f", gerarchia: "g" };

/** Famiglie del catalogo (nomi nel dizionario: «avatars.groups.<id>») */
export const GROUPS: { id: AvatarGroup; characters: Character[] }[] = [
  { id: "animali", characters: ANIMALS },
  { id: "business", characters: BUSINESS },
  { id: "cult", characters: CULT },
  { id: "facce", characters: FACES },
  { id: "gerarchia", characters: HIERARCHY },
];

export function avatarImageId(group: AvatarGroup, characterId: string, tone?: string): string {
  return group === "business" ? `p-${characterId}-${tone ?? "medium"}` : `${PREFIX[group]}-${characterId}`;
}

// carnagioni dalla più lunga: "medium-light" non va confusa con "light", "medium-dark" con "dark"
const TONES_LONGEST_FIRST = [...SKIN_TONES].sort((a, b) => b.id.length - a.id.length);

function findCharacter(imageId: string): Character | undefined {
  return splitImageId(imageId)?.character;
}

function splitImageId(imageId: string): { group: AvatarGroup; character: Character; tone: string | null } | undefined {
  const find = (group: AvatarGroup, list: Character[], prefix: string) => {
    const character = list.find((c) => `${prefix}-${c.id}` === imageId);
    return character && { group, character, tone: null };
  };
  if (imageId.startsWith("a-")) return find("animali", ANIMALS, "a");
  if (imageId.startsWith("f-")) return find("facce", FACES, "f");
  if (imageId.startsWith("c-")) return find("cult", CULT, "c");
  if (imageId.startsWith("g-")) return find("gerarchia", HIERARCHY, "g");
  if (imageId.startsWith("p-")) {
    const tone = TONES_LONGEST_FIRST.find((t) => imageId.endsWith(`-${t.id}`));
    const character = tone && BUSINESS.find((c) => `p-${c.id}-${tone.id}` === imageId);
    return character ? { group: "business", character, tone: tone.id } : undefined;
  }
}

/** Gruppo, personaggio, carnagione e sfondo di un avatar del catalogo (per riaprire il selettore sulla scelta attuale) */
export function splitAvatar(value: string): { group: AvatarGroup; characterId: string; tone: string; bg: BackgroundId } | null {
  const [imageId = "", bg = ""] = value.split(":");
  const found = splitImageId(imageId);
  if (!found || !(bg in BACKGROUNDS)) return null;
  return { group: found.group, characterId: found.character.id, tone: found.tone ?? "medium", bg: bg as BackgroundId };
}

export function parseAvatar(value: string) {
  if (value.startsWith("u:")) {
    const [, userId, version] = value.split(":");
    return { src: `/api/avatar/${userId}?v=${version}`, charId: null, background: BACKGROUNDS.slate, custom: true, full: true };
  }
  const [imageId = "", bg = "navy"] = value.split(":");
  const character = findCharacter(imageId);
  const background = BACKGROUNDS[(bg in BACKGROUNDS ? bg : "navy") as BackgroundId];
  return {
    src: `/avatars/${character ? imageId : "a-bull"}.svg`,
    // personaggio per il nome e il motto (uno sconosciuto si mostra come il Toro)
    charId: character?.id ?? "bull",
    background,
    custom: false,
    // i personaggi della Gerarchia sono a mezzo busto: riempiono il riquadro come un'immagine personale
    full: !!character && imageId.startsWith("g-"),
  };
}

// Solo avatar del catalogo (l'immagine personale si carica dal Profilo)
export function isValidAvatar(value: string): boolean {
  const [imageId = "", bg = ""] = value.split(":");
  return !!findCharacter(imageId) && bg in BACKGROUNDS;
}

/** Nome del personaggio (traduttore dell'area «avatarNames»): «Il Toro», «Avatar personale»… */
export function avatarTitle(value: string, t: Tr): string {
  const { charId } = parseAvatar(value);
  return charId ? t(charId) : t("personal");
}

/** Motto del personaggio (traduttore dell'area «avatars»; vuoto per le immagini personali) */
export function avatarMotto(value: string, t: Tr): string {
  const { charId } = parseAvatar(value);
  return charId ? t(`mottos.${charId}`) : "";
}
