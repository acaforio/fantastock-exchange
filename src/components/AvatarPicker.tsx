"use client";

import { useState } from "react";
import {
  GROUPS,
  SKIN_TONES,
  avatarImageId,
  avatarMotto,
  avatarTitle,
  splitAvatar,
  type AvatarGroup,
  type BackgroundId,
} from "@/lib/avatars";
import { Avatar } from "./Avatar";
import { useTranslations } from "@/i18n/client";
import { asTr } from "@/i18n/tr";

const TONE_SWATCH: Record<string, string> = {
  light: "#f7d7b5",
  "medium-light": "#e0b48a",
  medium: "#c08a5b",
  "medium-dark": "#8d5a36",
  dark: "#5a3a22",
};

/**
 * Scelta dell'avatar dal catalogo. Nei moduli dei giocatori il valore va nel campo nascosto `name`;
 * con `onChange` (es. icona dei benchmark del Master) il selettore riparte dalla scelta attuale e comunica ogni modifica.
 */
export function AvatarPicker({ name = "avatar", initial, onChange }: { name?: string; initial?: string; onChange?: (value: string) => void }) {
  // nomi dei personaggi (sempre disponibili) e catalogo completo: motti, famiglie, carnagioni (area «avatars», mandata solo dove si sceglie)
  const tn = asTr(useTranslations("avatarNames"));
  const ta = asTr(useTranslations("avatars"));
  const seed = onChange && initial ? splitAvatar(initial) : null;
  const [group, setGroup] = useState<AvatarGroup>(seed?.group ?? "animali");
  const [tone, setToneState] = useState<string>(seed?.tone ?? "medium");
  // colore di sfondo: dal restyling 2.4 gli avatar non hanno più sfondo (scelta dell'utente): si conserva quello salvato, non si sceglie più
  const [bg] = useState<BackgroundId>(seed?.bg ?? "navy");
  const [characterId, setCharacterIdState] = useState<string | null>(seed?.characterId ?? null);

  const current = GROUPS.find((g) => g.id === group)!;
  const value = characterId ? `${avatarImageId(group, characterId, tone)}:${bg}` : (initial ?? "");
  const preview = value ? { title: avatarTitle(value, tn), motto: avatarMotto(value, ta) } : null;

  const emit = (next: { group?: AvatarGroup; characterId?: string | null; tone?: string; bg?: BackgroundId }) => {
    const c = next.characterId !== undefined ? next.characterId : characterId;
    if (onChange && c) onChange(`${avatarImageId(next.group ?? group, c, next.tone ?? tone)}:${next.bg ?? bg}`);
  };
  const setTone = (t: string) => {
    setToneState(t);
    emit({ tone: t });
  };
  const setCharacterId = (c: string) => {
    setCharacterIdState(c);
    emit({ characterId: c });
  };

  function pickGroup(g: AvatarGroup) {
    setGroup(g);
    setCharacterIdState(null);
  }

  return (
    <div className="grid gap-5 md:grid-cols-[180px_1fr]">
      {/* Anteprima */}
      <div className="flex flex-col items-center gap-3 rounded-xl border border-line bg-bg/60 p-4 text-center">
        {value ? <Avatar value={value} size={120} /> : <div className="h-[120px] w-[120px] border border-dashed border-line" />}
        <div className="min-h-12">
          <div className="font-display text-lg font-bold text-ivory">{preview?.title ?? ta("choose")}</div>
          <div className="text-sm text-muted">{preview?.motto}</div>
        </div>
      </div>

      {/* Catalogo */}
      <div>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => pickGroup(g.id)}
              className={`rounded-md border px-3 py-1.5 font-display text-xs uppercase tracking-wider transition ${
                g.id === group ? "border-gold bg-gold/15 text-gold-bright" : "border-line text-muted hover:text-ink"
              }`}
            >
              {ta(`groups.${g.id}`)}
            </button>
          ))}
        </div>

        {group === "business" && (
          <div className="mb-3 flex items-center gap-2">
            <span className="font-mono font-semibold text-[11px] uppercase tracking-[0.1em] text-muted">{ta("tone")}</span>
            {SKIN_TONES.map((t) => (
              <button
                key={t.id}
                type="button"
                title={ta(`tones.${t.id}`)}
                aria-label={ta(`tones.${t.id}`)}
                onClick={() => setTone(t.id)}
                className={`h-6 w-6 rounded-full border-2 ${t.id === tone ? "border-gold-bright" : "border-line"}`}
                style={{ background: TONE_SWATCH[t.id] }}
              />
            ))}
          </div>
        )}

        <div className="grid max-h-[340px] grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4 lg:grid-cols-5">
          {current.characters.map((c) => {
            const v = `${avatarImageId(group, c.id, tone)}:${bg}`;
            const selected = c.id === characterId;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCharacterId(c.id)}
                aria-label={ta("pickAria", { name: tn(c.id) })}
                className={`flex flex-col items-center gap-1 rounded-lg border p-2 transition hover:border-gold/60 ${
                  selected ? "border-gold bg-gold/10 shadow-[var(--shadow-gold)]" : "border-line bg-panel-2/60"
                }`}
              >
                <Avatar value={v} size={56} />
                <span className="line-clamp-2 text-center text-[11px] leading-tight text-ink/85">{tn(c.id)}</span>
              </button>
            );
          })}
        </div>
      </div>
      <input type="hidden" name={name} value={value} />
    </div>
  );
}
