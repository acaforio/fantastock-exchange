"use client";

import { useTransition } from "react";
import { goToSeason } from "@/app/(game)/stagioni/actions";
import { useTranslations } from "@/i18n/client";

export type SeasonTab = { id: number; name: string; arena: boolean; status: string; plays: boolean; cards: number; current: boolean };

/** Schede delle stagioni: un tocco sceglie la stagione per tutto il sito e ricarica la pagina su quella stagione */
export function SeasonTabsClient({ tabs, path }: { tabs: SeasonTab[]; path: string }) {
  const tc = useTranslations("common");
  const [pending, start] = useTransition();
  return (
    <nav className="grid gap-1.5 sm:flex sm:flex-wrap" aria-label={tc("seasonsAria")}>
      {tabs.map((t) => (
        <button
          key={`scheda-${t.id}`}
          type="button"
          aria-current={t.current ? "true" : undefined}
          disabled={pending}
          onClick={() => !t.current && start(() => goToSeason(t.id, path))}
          className={`min-w-0 border px-4 py-2 text-left transition sm:min-w-52 ${
            t.current ? "border-gold bg-tint-warn" : "border-line bg-panel hover:border-gold/60"
          } ${pending ? "opacity-70" : ""}`}
        >
          <span className={`block font-display font-semibold ${t.current ? "text-gold-bright" : "text-ivory"}`}>
            {t.arena ? "🏟️ " : ""}
            {t.name}
            {t.cards > 0 && <span className="ml-2 bg-gold px-1.5 font-mono text-xs font-bold text-bg" title={tc("cardsToPlay")}>🃏 {t.cards}</span>}
          </span>
          <span className={`block text-xs ${t.plays ? "text-gain" : "text-muted"}`}>{t.status}</span>
        </button>
      ))}
    </nav>
  );
}
