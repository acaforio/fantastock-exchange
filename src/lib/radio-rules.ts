// RADIO DEL CLAN: regole pure (senza database), usate da pagine, azioni e test.
// Scelte dell'utente (7/11/2026): un canale per clan e Arena; scrivono tutti i membri del clan; il Master legge tutto e cancella;
// a fine Arena il canale resta in sola lettura (il Master può cancellarlo); se il clan si scioglie i messaggi si cancellano.
// Testi nel dizionario, area «radio» (il nome è «radio.name»): le funzioni ricevono il traduttore di quell'area.
import type { Tr } from "@/i18n/tr";

export const RADIO_MAX_CHARS = 500;
/** Al massimo un messaggio ogni 5 secondi a testa */
export const RADIO_GAP_MS = 5_000;
/** Messaggi mostrati nella pagina (gli ultimi) */
export const RADIO_PAGE = 200;
/** Ogni quanto la pagina aperta chiede i messaggi nuovi */
export const RADIO_POLL_MS = 20_000;

export type RadioMode = "waiting" | "live" | "readonly";

/**
 * Stato del canale (regola dell'utente del 7/11/2026: la Radio si accende solo alla partenza dell'Arena, così prima del via
 * nessuno si passa i portafogli):
 * - «waiting» = Arena in programma o da rilanciare: spenta, non si scrive;
 * - «live» = Arena in corso (1ª sessione comprata) e clan in gara: si scrive;
 * - «readonly» = Arena conclusa, o clan rimasto fuori per il quorum: sola lettura.
 */
export function radioMode(seasonStatus: string, excluded: boolean): RadioMode {
  if (excluded || seasonStatus === "finished") return "readonly";
  return seasonStatus === "active" ? "live" : "waiting";
}

/** Riga che spiega perché non si scrive (traduttore dell'area «radio») */
export function radioClosedNote(mode: RadioMode, master: boolean, t: Tr): string {
  if (master) return t("closedMaster");
  if (mode === "waiting") return t("closedWaiting");
  return t("closedReadonly");
}

/** Testo del messaggio pulito (spazi in fondo, al massimo una riga vuota di fila) oppure l'errore da mostrare */
export function cleanRadioBody(raw: string, t: Tr): { body: string } | { error: string } {
  const body = String(raw ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!body) return { error: t("empty") };
  if ([...body].length > RADIO_MAX_CHARS) return { error: t("tooLong", { max: RADIO_MAX_CHARS, n: [...body].length }) };
  return { body };
}

/** Troppo presto per un altro messaggio? (millisecondi da aspettare, 0 = si può) */
export function radioWait(lastAt: Date | null | undefined, now: Date): number {
  if (!lastAt) return 0;
  return Math.max(0, RADIO_GAP_MS - (now.getTime() - lastAt.getTime()));
}

/** Link alla pagina della Radio di un clan per un'Arena */
export const radioHref = (clanId: number, seasonId: number) => `/clan/${clanId}/radio?arena=${seasonId}`;
