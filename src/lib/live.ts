import "server-only";
import { cache } from "react";
import { eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getGameContext } from "./game-context";
import { getSetting } from "./settings";
import { timeMachineEnabled } from "./clock";
import { engineLastDay } from "./engine/engine";
import { LIVE_STATE, liveStateKey, type LiveState } from "./engine/live";

/**
 * Foto provvisoria valida in questo momento (null se non c'è, se è superata dal dato ufficiale
 * o se la macchina del tempo ha spostato l'orologio prima della foto). Letta una sola volta per richiesta.
 */
export async function getLiveInfo(forSeasonId?: number): Promise<LiveState | null> {
  // stagione indicata (pagine aperte con ?stagione=ID, altre stagioni in parallelo), altrimenti quella scelta in alto
  const seasonId = forSeasonId ?? (await getGameContext()).season?.id;
  return seasonId ? liveInfoOf(seasonId) : null;
}

/** Foto valida per la stagione della sessione: senza letture in più quando la sessione è della stagione mostrata */
export const getLiveInfoForSession = cache(async (sessionId: number): Promise<LiveState | null> => {
  const ctx = await getGameContext();
  if (ctx.openSeasons.length <= 1 || ctx.sessions.some((s) => s.id === sessionId)) return getLiveInfo();
  const db = await getDb();
  const [row] = await db.select({ seasonId: schema.sessions.seasonId }).from(schema.sessions).where(eq(schema.sessions.id, sessionId));
  return row ? getLiveInfo(row.seasonId) : null;
});

const liveInfoOf = cache(async (seasonId: number): Promise<LiveState | null> => {
  const ctx = await getGameContext();
  const db = await getDb();
  const [state, last, simulated] = await Promise.all([
    liveStateOf(seasonId),
    engineLastDay(db, seasonId),
    timeMachineEnabled() ? getSetting("simulated_now", null) : null,
  ]);
  if (!state || simulated || state.seasonId !== seasonId) return null;
  if (state.date > ctx.today || (last && last >= state.date)) return null;
  return state;
});

/** Ultima foto della stagione: chiave della stagione oppure, se manca, quella unica delle versioni con una sola stagione */
export async function liveStateOf(seasonId: number): Promise<LiveState | null> {
  const db = await getDb();
  const keys = [liveStateKey(seasonId), LIVE_STATE];
  const rows = await db.select().from(schema.appSettings).where(inArray(schema.appSettings.key, keys));
  const states = keys.map((k) => rows.find((r) => r.key === k)?.value as LiveState | undefined);
  return states.find((s) => s?.seasonId === seasonId) ?? null;
}

/** Valori provvisori della foto per alcuni portafogli */
export async function getLiveSnapshots(portfolioIds: number[]) {
  if (!portfolioIds.length) return [];
  const db = await getDb();
  return db.select().from(schema.liveSnapshots).where(inArray(schema.liveSnapshots.portfolioId, portfolioIds));
}

/** Prezzi live della foto per alcuni titoli */
export async function getLivePrices(symbols: string[]) {
  if (!symbols.length) return [];
  const db = await getDb();
  return db.select().from(schema.livePrices).where(inArray(schema.livePrices.symbol, symbols));
}

const timeFmt = new Intl.DateTimeFormat("it-IT", { weekday: "short", day: "numeric", month: "numeric", timeZone: "Europe/Rome" });

/** Testo dell'etichetta, es. "foto delle 18:00 di mar 14/10" */
export function liveCaption(info: LiveState): string {
  return `foto delle ${info.label} di ${timeFmt.format(new Date(info.takenAt))}`;
}
