import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getNow } from "./clock";
import { getLatestSeason, getOpenSeasons, getSessions, type Season, type Session } from "./season";
import { getExtraClosedDays } from "./settings";
import { boughtSession, seasonState } from "./season-state";
import { lastCompletedTradingDay } from "./engine/engine";
import { nyParts } from "./calendar";
import { getCurrentUser } from "./auth";

/** Cookie con la stagione scelta dal selettore in alto (solo quando ci sono più stagioni aperte) */
export const SEASON_COOKIE = "fs-stagione";

/**
 * Stagione da mostrare: quella scelta col selettore, se è ancora aperta; altrimenti, con più stagioni aperte,
 * la più recente a cui il giocatore partecipa; altrimenti la più recente aperta; altrimenti l'ultima (anche conclusa).
 * Con una sola stagione aperta è sempre quella, come prima.
 */
const pickSeason = cache(async (): Promise<{ season: Season | null; open: Season[]; enrolledIn: number[] }> => {
  const [open, user, jar] = await Promise.all([getOpenSeasons(), getCurrentUser(), cookies()]);
  // stagioni aperte con iscrizione a cui l'utente partecipa (quelle senza iscrizione valgono per tutti i giocatori)
  const withEntries = open.filter((s) => s.enrollment);
  let enrolledIn: number[] = [];
  if (user && withEntries.length) {
    const db = await getDb();
    const rows = await db
      .select({ seasonId: schema.seasonEntries.seasonId })
      .from(schema.seasonEntries)
      .where(and(eq(schema.seasonEntries.userId, user.id), inArray(schema.seasonEntries.seasonId, withEntries.map((s) => s.id))));
    enrolledIn = rows.map((r) => r.seasonId);
  }
  const wanted = Number(jar.get(SEASON_COOKIE)?.value);
  let season = open.find((s) => s.id === wanted) ?? null;
  if (!season && open.length > 1 && user?.role !== "master") season = open.find((s) => !s.enrollment || enrolledIn.includes(s.id)) ?? null;
  season ??= open[0] ?? (await getLatestSeason());
  return { season, open, enrolledIn };
});

/** Tutto ciò che serve alle pagine di gioco: stagione, sessioni, ora del gioco, ultimo giorno concluso */
export const getGameContext = cache(async () => {
  const [{ season, open, enrolledIn }, now, extra] = await Promise.all([pickSeason(), getNow(), getExtraClosedDays()]);
  const sessions = season ? await getSessions(season.id) : [];
  const upTo = lastCompletedTradingDay(now, extra);
  const today = nyParts(now).date;
  return { ...seasonView(season, sessions, now, today, enrolledIn), now, extra, upTo, today, openSeasons: open, enrolledIn };
});

/** Fase della stagione per le pagine: sessione in ribilanciamento, in gara, di riferimento */
function seasonView(season: Season | null, sessions: Session[], now: Date, today: string, enrolledIn: number[]) {
  const state = season ? seasonState(sessions, now, { fairTiming: season.fairTiming }) : null;
  // sessione comprata da mostrare (in gara, o comprata e in partenza; se quella di oggi non è ancora comprata, la precedente)
  const bought = boughtSession(state?.current ?? null, sessions);
  // sessione da seguire con i valori del giorno: in gara, oppure iniziata e non ancora chiusa dal motore
  // (dalla chiusura di Wall Street dell'ultimo giorno ai risultati ufficiali `state.current` è già vuota)
  const racing = bought && bought.startDate <= today ? bought : null;
  // sessione "di riferimento" per le classifiche: in gara, altrimenti l'ultima chiusa
  const closed = sessions.filter((s) => s.status === "closed");
  const focus = racing ?? closed.at(-1) ?? null;
  // l'utente gioca nella stagione mostrata? (senza iscrizione: tutti i giocatori, come sempre)
  const enrolled = !!season && (!season.enrollment || enrolledIn.includes(season.id));
  return { season, sessions, state, bought, focus, racing, enrolled };
}

export type GameContext = Awaited<ReturnType<typeof getGameContext>>;

/** Stesso contesto per una stagione qualsiasi (es. `?stagione=ID`), anche se in alto ne è scelta un'altra */
export async function getSeasonContext(season: Season): Promise<GameContext> {
  const ctx = await getGameContext();
  if (ctx.season?.id === season.id) return ctx;
  return { ...ctx, ...seasonView(season, await getSessions(season.id), ctx.now, ctx.today, ctx.enrolledIn) };
}

/** La composizione dei portafogli altrui è visibile solo da quando la sessione è partita */
export function sessionStarted(session: { startDate: string }, today: string) {
  return today >= session.startDate;
}

/** Stagione ancora aperta (in programma o in corso): dati del giorno e foto provvisorie; conclusa = archivio */
export function seasonOpen(season: { status: string }) {
  return season.status !== "finished";
}
