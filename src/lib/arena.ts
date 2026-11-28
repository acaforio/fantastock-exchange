// TAKE PROFIT ARENA: regole pure (nessuna lettura dal database).
// Gareggiano i Fondi dei Clan (somma dei portafogli dei giocatori della rosa, penalità comprese); vince solo il primo.

export const CLAN_MAX_MEMBERS = 20;
export const QUORUM_MIN = 2; // ogni clan iscritto ha almeno 2 giocatori
export const DEFAULT_QUORUM_PCT = 40; // tabella di equità: Q = 40% del clan più numeroso (scelta dell'utente, il Master può cambiarla)
export const DEFAULT_VISIBLE_PCT = 50; // quota del Fondo avversario visibile (titoli più pesanti fino a coprire X% del valore)

/** Giocatori minimi per ogni clan, dato il clan più numeroso: Q = max(2, ⌈M × pct / 100⌉) */
export function arenaQuorum(largest: number, pct: number): number {
  return Math.max(QUORUM_MIN, Math.ceil((largest * pct) / 100 - 1e-9));
}

/** Tabella di equità da mostrare: per ogni gruppo di M (clan più numeroso) il minimo Q per gli altri */
export function quorumTable(pct: number, max = CLAN_MAX_MEMBERS): { from: number; to: number; quorum: number }[] {
  const rows: { from: number; to: number; quorum: number }[] = [];
  for (let m = QUORUM_MIN; m <= max; m++) {
    const q = arenaQuorum(m, pct);
    const last = rows.at(-1);
    if (last && last.quorum === q) last.to = m;
    else rows.push({ from: m, to: m, quorum: q });
  }
  return rows;
}

export type RosterCheck = { ok: boolean; need: number; largest: number; missing: number };

/** Un clan con `size` giocatori in rosa rispetta il quorum? (`others` = rose degli altri clan iscritti) */
export function rosterCheck(size: number, others: number[], pct: number): RosterCheck {
  const largest = Math.max(size, ...others, 0);
  const need = arenaQuorum(largest, pct);
  return { ok: size >= need, need, largest, missing: Math.max(0, need - size) };
}

/** Un giocatore della rosa si può ritirare solo se il clan resta nel quorum (anche il più numeroso: col ritiro cambia M) */
export function canWithdraw(size: number, others: number[], pct: number): RosterCheck {
  return rosterCheck(size - 1, others, pct);
}

/**
 * Alla scadenza del 1° portafoglio: i clan sotto il quorum restano fuori (senza penalità);
 * l'Arena parte solo se restano almeno 2 clan.
 */
export function clansAtStart<T extends { clanId: number; size: number }>(rosters: T[], pct: number): { valid: T[]; excluded: T[]; starts: boolean } {
  const largest = Math.max(0, ...rosters.map((r) => r.size));
  const need = arenaQuorum(largest, pct);
  const valid = rosters.filter((r) => r.size >= need);
  const excluded = rosters.filter((r) => r.size < need);
  return { valid, excluded, starts: valid.length >= 2 };
}

/**
 * Parte visibile del Fondo avversario: titoli dal più pesante in giù finché coprono `pct`% del valore
 * (si aggiunge un titolo se prima di lui la copertura è sotto `pct`); il resto è «Altri titoli nascosti».
 */
export function visibleHoldings<T extends { weight: number }>(lines: T[], pct: number): { shown: T[]; hiddenWeight: number; hiddenCount: number } {
  const sorted = [...lines].sort((a, b) => b.weight - a.weight);
  const shown: T[] = [];
  let covered = 0;
  for (const line of sorted) {
    if (covered >= pct - 1e-9) break;
    shown.push(line);
    covered += line.weight;
  }
  const total = sorted.reduce((s, l) => s + l.weight, 0);
  return { shown, hiddenWeight: Math.max(0, total - covered), hiddenCount: sorted.length - shown.length };
}

export type ClanSessionMember = { userId: number; startValue: number; endValue: number };

/**
 * Contributo di ogni membro alla performance del Fondo, in frazione (0,012 = 1,2 punti):
 * nella sessione s = (fine − inizio) del membro ÷ capitale del Fondo a inizio sessione, moltiplicato per la crescita
 * del Fondo nelle sessioni prima. Così la somma dei contributi è esattamente la performance di stagione del Fondo
 * (prodotto dei rendimenti di sessione). La penalità è un contributo negativo.
 */
export function clanContributions(sessions: ClanSessionMember[][]): { byUser: Map<number, number>; fundReturn: number } {
  const byUser = new Map<number, number>();
  let growth = 1;
  for (const members of sessions) {
    const start = members.reduce((s, m) => s + m.startValue, 0);
    if (!(start > 0)) continue;
    const end = members.reduce((s, m) => s + m.endValue, 0);
    for (const m of members) byUser.set(m.userId, (byUser.get(m.userId) ?? 0) + (growth * (m.endValue - m.startValue)) / start);
    growth *= end / start;
  }
  return { byUser, fundReturn: growth - 1 };
}

export type Contributor = { userId: number; contribution: number; ownReturn: number; joinedAt: number };

/** I primi N contributori: contributo maggiore, a parità rendimento individuale maggiore, poi chi si è iscritto prima */
export function topContributors<T extends Contributor>(rows: T[], n = 3): T[] {
  return [...rows].sort((a, b) => b.contribution - a.contribution || b.ownReturn - a.ownReturn || a.joinedAt - b.joinedAt).slice(0, n);
}

/**
 * Classifica individuale dell'Arena (solo performance, come i Fondi): tutti i giocatori in gara, ognuno col suo clan.
 * Ordine: rendimento di stagione; a parità contributo al Fondo, poi chi si è iscritto prima.
 * Chi è in penalità (nessun portafoglio nell'ultima sessione comprata) va in fondo e non può vincere.
 * Un solo vincitore (il primo), nessun 2° né 3° posto: `pos` serve solo a leggere la tabella.
 */
export function arenaPlayerRanking<T extends Contributor & { penalty: boolean }>(rows: T[]): (T & { pos: number; gap: number })[] {
  const sorted = [...rows].sort(
    (a, b) => Number(a.penalty) - Number(b.penalty) || b.ownReturn - a.ownReturn || b.contribution - a.contribution || a.joinedAt - b.joinedAt,
  );
  const best = sorted[0]?.ownReturn ?? 0;
  return sorted.map((r, i) => ({ ...r, pos: i + 1, gap: r.ownReturn - best }));
}

/** Il vincitore della classifica individuale (null se nessuno ha un portafoglio vero) */
export function arenaPlayerWinner<T extends Contributor & { penalty: boolean }>(rows: T[]): T | null {
  const first = arenaPlayerRanking(rows)[0];
  return first && !first.penalty ? first : null;
}

/**
 * Si vedono i titoli di un altro giocatore? Stagione classica: dal 1° giorno di gara (regola di sempre).
 * Arena: i compagni di clan come sempre, gli altri clan mai; il Master (organizza, non gioca) vede tutto.
 */
export function canSeeHoldings(o: { arena: boolean; isMe: boolean; isMaster: boolean; sameClan: boolean; started: boolean }): boolean {
  if (o.isMe) return true;
  if (!o.started) return false;
  if (!o.arena || o.isMaster) return true;
  return o.sameClan;
}

/**
 * Portafoglio e Dashboard di un'Arena per chi NON è nella rosa: quale messaggio mostrare (richiesta dell'utente del 7/11/2026).
 * - closed: la rosa è chiusa (dopo la scadenza del 1° portafoglio) → giocherà la prossima Arena
 * - noclan: senza clan → entra in un clan o creane uno
 * - enroll: il Leader non ha ancora iscritto il clan (lui deve farlo) · waitleader: lo stesso, visto da un membro
 * - notinroster: clan iscritto ma il giocatore è fuori dalla rosa → chiedere al Leader
 */
export type ArenaHintCase = "closed" | "noclan" | "enroll" | "waitleader" | "notinroster";
export function arenaHintCase(p: { enrollOpen: boolean; clanStatus: string | null; isLeader: boolean; clanEnrolled: boolean }): ArenaHintCase {
  if (!p.enrollOpen) return "closed";
  // i clan nascono attivi (niente più approvazione del Master dalla 2.3); «rejected» solo nei dati di prima
  if (!p.clanStatus || p.clanStatus === "dissolved" || p.clanStatus === "rejected") return "noclan";
  if (!p.clanEnrolled) return p.isLeader ? "enroll" : "waitleader";
  return "notinroster";
}
