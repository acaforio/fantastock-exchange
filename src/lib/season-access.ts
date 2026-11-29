// Chi può creare e gestire le stagioni (funzioni pure): il Master tutte; un giocatore «Privilege» le sue.
// Dalla 3.2 ogni giocatore nasce «Privilege» (il Master glielo può togliere e ridare).
// Il Privilege resta un giocatore in tutto il resto (gioca, entra nei clan) e non usa le funzioni di amministrazione.

/** Stagioni aperte (non concluse) che un giocatore può avere create da lui nello stesso momento: il sito è pubblico, il motore le calcola tutte */
export const MAX_OPEN_SEASONS_PER_PLAYER = 2;

/** Può aprirne un'altra, contando le sue stagioni ancora aperte (il Master senza limiti) */
export function withinSeasonLimit(user: { role: string }, openCreated: number): boolean {
  return isMaster(user) || openCreated < MAX_OPEN_SEASONS_PER_PLAYER;
}

export type SeasonUser = { id: number; role: string; privileged: boolean };

export function isMaster(user: { role: string }): boolean {
  return user.role === "master";
}

/** Può aprire stagioni nuove: il Master e i giocatori «Privilege» */
export function canCreateSeasons(user: SeasonUser): boolean {
  return isMaster(user) || user.privileged;
}

/** Può modificare (ed eliminare prima della partenza) questa stagione: il Master sempre; il Privilege solo le stagioni create da lui */
export function canManageSeason(user: SeasonUser, season: { createdBy: number | null }): boolean {
  if (isMaster(user)) return true;
  return user.privileged && season.createdBy === user.id;
}

/** Nome dello stato del giocatore nel Profilo */
export function playerStatusLabel(user: { role: string; privileged: boolean }): string {
  return isMaster(user) ? "Master" : user.privileged ? "Privilege" : "Ordinary";
}
