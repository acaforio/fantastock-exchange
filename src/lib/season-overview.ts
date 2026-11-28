import "server-only";
// LE STAGIONI DI UN GIOCATORE: per ogni stagione aperta, se partecipa, cosa può fare e cosa lo aspetta.
// Serve alla Dashboard («Stagioni attive») e alle schede in cima a Portafoglio, Carte e Classifiche.
import { cache } from "react";
import { getGameContext } from "./game-context";
import { getSessions, type Season, type Session } from "./season";
import { seasonState } from "./season-state";
import { countReadyCards } from "./cards";
import type { CurrentUser } from "./auth";

export type SeasonOverview = {
  season: Season;
  sessions: Session[];
  shown: boolean; // è la stagione scelta (quella di Portafoglio, Carte, Classifiche)
  plays: boolean; // partecipa (stagioni senza iscrizione: tutti i giocatori)
  started: boolean; // almeno una sessione comprata
  canJoin: boolean; // può premere «Partecipa»
  canLeave: boolean; // può ritirarsi (iscritto e gara non ancora partita)
  joinFrom: number | null; // sessione da cui entrerebbe iscrivendosi adesso
  deadline: { number: number; at: Date } | null; // portafoglio da registrare adesso (ribilanciamento aperto)
  racing: number | null; // sessione in gara oggi
  readyCards: number; // carte da giocare
};

export const getSeasonOverview = cache(async (user: CurrentUser): Promise<SeasonOverview[]> => {
  const ctx = await getGameContext();
  const master = user.role === "master";
  return Promise.all(
    ctx.openSeasons.map(async (season) => {
      const sessions = season.id === ctx.season?.id ? ctx.sessions : await getSessions(season.id);
      const state = seasonState(sessions, ctx.now, { fairTiming: season.fairTiming });
      const plays = !master && (!season.enrollment || ctx.enrolledIn.includes(season.id));
      const started = sessions.some((s) => s.status !== "upcoming");
      const next = [...sessions].filter((s) => s.status === "upcoming").sort((a, b) => a.number - b.number)[0] ?? null;
      const open = season.status !== "noquorum";
      return {
        season,
        sessions,
        shown: season.id === ctx.season?.id,
        plays,
        started,
        canJoin: !master && open && season.enrollment && season.mode !== "arena" && !plays && !!next,
        canLeave: plays && season.enrollment && season.mode !== "arena" && !started,
        joinFrom: next?.number ?? null,
        deadline: state.rebalance ? { number: state.rebalance.session.number, at: state.rebalance.deadline } : null,
        racing: state.current?.number ?? null,
        readyCards: plays ? await countReadyCards(user.id, season.id, sessions, ctx.now, ctx.extra, season.fairTiming) : 0,
      };
    }),
  );
});
