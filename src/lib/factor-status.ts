// Fattori del Factor Team che non erano pronti alla partenza (dati di mercato non disponibili): cosa è successo e cosa accadrà.
// Puro: la nota compare nelle classifiche e nella pagina del fattore.
import { FACTOR_KEYS, isFactorKey, type FactorKey } from "./factor-catalog";

/**
 * waiting = non ancora in gara, può entrare alla scadenza della sessione indicata ·
 * out = non ci sono altre sessioni in cui entrare · late = in gara, ma solo dalla sessione indicata
 */
export type FactorIssue = { key: FactorKey; kind: "waiting" | "out" | "late"; session: number; date: string; id: number | null };

type SessionLike = { number: number; status: string; entryDate: string };
type FrozenLike = { id: number; factorKey: string | null; entryDate: string };

export function factorIssues(season: { factorTeam: string; mode: string }, sessions: SessionLike[], frozen: FrozenLike[]): FactorIssue[] {
  if (season.factorTeam === "off" || season.mode === "arena") return [];
  const sorted = [...sessions].sort((a, b) => a.number - b.number);
  // prima dell'acquisto della 1ª sessione non manca ancora niente
  if (!sorted.length || sorted[0].status === "upcoming") return [];
  const next = sorted.find((s) => s.status === "upcoming");
  const inRace = new Map(frozen.filter((b) => isFactorKey(b.factorKey)).map((b) => [b.factorKey as FactorKey, b]));
  return FACTOR_KEYS.flatMap((key): FactorIssue[] => {
    const b = inRace.get(key);
    if (!b) return next ? [{ key, kind: "waiting", session: next.number, date: next.entryDate, id: null }] : [{ key, kind: "out", session: 0, date: "", id: null }];
    const entered = sorted.find((s) => s.entryDate === b.entryDate);
    return entered && entered.number > 1 ? [{ key, kind: "late", session: entered.number, date: b.entryDate, id: b.id }] : [];
  });
}

/** Stesso problema e stessa data: una frase sola con tutti i nomi */
export function groupIssues(issues: FactorIssue[]): (Omit<FactorIssue, "key" | "id"> & { factors: { key: FactorKey; id: number | null }[] })[] {
  const out: ReturnType<typeof groupIssues> = [];
  for (const { key, id, ...i } of issues) {
    const g = out.find((x) => x.kind === i.kind && x.session === i.session);
    if (g) g.factors.push({ key, id });
    else out.push({ ...i, factors: [{ key, id }] });
  }
  return out;
}
