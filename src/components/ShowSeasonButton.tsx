"use client";

import { useTransition } from "react";
import { goToSeason } from "@/app/(game)/stagioni/actions";

/** Sceglie la stagione per tutte le pagine e apre la pagina indicata (es. «Portafoglio →») */
export function ShowSeasonButton({ seasonId, path = "/", label = "Mostra →", className = "btn-ghost px-3 py-1.5 text-xs" }: { seasonId: number; path?: string; label?: string; className?: string }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" className={className} disabled={pending} onClick={() => start(() => goToSeason(seasonId, path))}>
      {pending ? "..." : label}
    </button>
  );
}
