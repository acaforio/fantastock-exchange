import "server-only";
import { getGameContext } from "./game-context";
import { buildTimers, type Timer } from "./timers";
import { getLocale } from "@/i18n/server";

/** Timer del tabellone per la stagione aperta (vuoto se non c'è stagione) */
export async function getGameClock(): Promise<{ timers: Timer[]; serverNow: string }> {
  // stessi dati già letti per la pagina (una sola lettura dal database per richiesta)
  const [{ season, sessions, now, extra }, locale] = await Promise.all([getGameContext(), getLocale()]);
  const timers = season ? buildTimers(sessions, now, extra, { fairTiming: season.fairTiming, locale }) : [];
  return { timers, serverNow: now.toISOString() };
}
