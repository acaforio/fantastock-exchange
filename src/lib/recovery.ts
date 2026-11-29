// PASSWORD DIMENTICATA (puro, provato in tests/recovery.test.ts).
// Il sito non ha email né telefono e il Master non conosce i giocatori: la prova di chi è il padrone dell'account
// è la domanda segreta scelta alla registrazione (o nel Profilo). La risposta si salva solo cifrata, dopo averla
// «normalizzata»: maiuscole, accenti e spazi in più non contano.

/** Risposte sbagliate di fila prima del blocco del recupero */
export const MAX_RECOVERY_ATTEMPTS = 5;
/** Durata del blocco del recupero (minuti) */
export const RECOVERY_LOCK_MINUTES = 60;

export const QUESTION_MIN = 8;
export const QUESTION_MAX = 120;
export const ANSWER_MIN = 3;
export const ANSWER_MAX = 80;

/** Risposta confrontabile: minuscole, senza accenti, spazi in testa e in coda tolti, spazi doppi ridotti a uno */
export function normalizeAnswer(answer: string): string {
  return answer
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Domanda pulita (spazi in più tolti) */
export function cleanQuestion(question: string): string {
  return question.replace(/\s+/g, " ").trim();
}

/**
 * Controlla domanda e risposta: restituisce la chiave dell'errore (area «auth») oppure null.
 * La risposta non può coincidere con la password (chi indovina l'una avrebbe anche l'altra).
 */
export function secretProblem(question: string, answer: string, password?: string): string | null {
  const q = cleanQuestion(question);
  const a = normalizeAnswer(answer);
  if (q.length < QUESTION_MIN) return "errors.questionMin";
  if (q.length > QUESTION_MAX) return "errors.questionMax";
  if (a.length < ANSWER_MIN) return "errors.answerMin";
  if (answer.length > ANSWER_MAX) return "errors.answerMax";
  if (password && normalizeAnswer(password) === a) return "errors.answerIsPassword";
  return null;
}

/** Esito di una risposta sbagliata: nuovo contatore e, se si arriva al limite, fine del blocco */
export function failedRecovery(failed: number, now: Date): { failed: number; lockedUntil: Date | null } {
  const next = failed + 1;
  if (next >= MAX_RECOVERY_ATTEMPTS) return { failed: 0, lockedUntil: new Date(now.getTime() + RECOVERY_LOCK_MINUTES * 60_000) };
  return { failed: next, lockedUntil: null };
}

/** Minuti di blocco rimasti (0 = si può provare) */
export function recoveryWait(lockedUntil: Date | null, now: Date): number {
  if (!lockedUntil || lockedUntil <= now) return 0;
  return Math.ceil((lockedUntil.getTime() - now.getTime()) / 60_000);
}
