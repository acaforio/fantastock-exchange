import "server-only";
import { translator } from "@/i18n/messages";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";
// FUND DEI CLAN (Take Profit Arena): nessuna scrittura nel database, tutto calcolato dai valori dei portafogli.
// Fondo = somma dei portafogli della rosa del clan, penalità comprese (scelta dell'utente); in una sessione vale la somma
// dei valori giornalieri; la performance di stagione è il prodotto dei rendimenti di sessione (come il Fondo).
import { fundSessionPoints } from "./fund-math";
import { getSessionSeries } from "./standings";
import { arenaPlayerRanking, clanContributions, topContributors, type ClanSessionMember } from "./arena";
import { getSeasonClans, type Clan, type ClanMember } from "./clans";
import type { LiveState } from "./engine/live";
import type { Season, Session } from "./season";

/** «Fondo Hermanos» / «Hermanos Fund» */
export const clanFundName = (clan: Pick<Clan, "name">, locale: Locale = DEFAULT_LOCALE) => translator(locale, "fund")("clanFund", { name: clan.name });

/** Una sessione di un giocatore dell'Arena: rendimento del suo portafoglio (penalità comprese) */
export type ArenaMemberSession = { number: number; ret: number; status: "live" | "penalty"; provisional: boolean };

export type ArenaMember = ClanMember & {
  ownReturn: number; // performance di stagione (rendimenti di sessione concatenati)
  contribution: number;
  status: "live" | "penalty" | null;
  sessions: ArenaMemberSession[]; // una riga per sessione comprata (la sessione in corso: fino all'ultimo giorno, anche provvisorio)
  points: { date: string; cum: number }[]; // andamento di stagione giorno per giorno (0% all'acquisto della 1ª sessione)
  sessionReturn: number | null; // sessione in corso (l'ultima comprata)
  dailyReturn: number | null; // ultimo giorno
  value: number | null; // valore del portafoglio all'ultimo giorno
};

export type ClanStanding = {
  clan: Clan;
  roster: ArenaMember[];
  start: number; // capitale del Fondo a inizio stagione (somma dei capitali iniziali della rosa)
  value: number; // valore del Fondo all'ultimo giorno
  cumReturn: number; // performance di stagione del Fondo
  dailyReturn: number | null; // variazione dell'ultimo giorno
  points: { date: string; cum: number }[]; // andamento di stagione (per il grafico della gara)
  provisional: boolean; // ultimo valore dalla foto provvisoria
  date: string | null;
};

/**
 * Classifica dell'Arena: un Fondo per clan iscritto (non escluso), dalla performance migliore.
 * Una lettura di getSessionSeries per ogni sessione comprata (poche).
 */
export async function getArenaStandings(season: Season, sessions: Session[], upTo: string, live: LiveState | null): Promise<ClanStanding[]> {
  const clans = (await getSeasonClans(season.id)).filter((c) => !c.excluded);
  if (!clans.length) return [];
  const bought = sessions.filter((s) => s.status !== "upcoming").sort((a, b) => a.number - b.number);
  const series = await Promise.all(bought.map((s) => getSessionSeries(s, upTo, live && live.sessionId === s.id ? live : null)));

  return clans
    .map(({ clan, roster }) => {
      const ids = new Set(roster.map((m) => m.userId));
      const perSession: ClanSessionMember[][] = [];
      const points: { date: string; cum: number }[] = [];
      let growth = 1;
      let lastDaily: number | null = null;
      let provisional = false;
      let date: string | null = null;
      let value = 0;
      const statusOf = new Map<number, "live" | "penalty">();
      // andamento di ogni giocatore: sessioni, punti giorno per giorno, ultimo giorno
      const track = new Map<number, { growth: number; sessions: ArenaMemberSession[]; points: { date: string; cum: number }[]; daily: number | null; value: number | null; sessionReturn: number | null }>(
        roster.map((m) => [m.userId, { growth: 1, sessions: [], points: [], daily: null, value: null, sessionReturn: null }]),
      );
      series.forEach((ser, i) => {
        const mine = ser.portfolios.filter((x) => ids.has(x.p.userId));
        mine.forEach((x) => statusOf.set(x.p.userId, x.p.status as "live" | "penalty"));
        if (!mine.length) return;
        const members = mine.map((x) => ({
          userId: x.p.userId,
          startValue: x.p.startValue ?? season.initialCapital,
          points: ser.snaps.filter((s) => s.portfolioId === x.p.id).map((s) => ({ date: s.date, rawValue: s.value })),
        }));
        const fund = fundSessionPoints(members);
        // il grafico parte da 0% per tutti i Fondi il giorno dell'acquisto della 1ª sessione (con il solo primo giorno, anche provvisorio, ci sono già 2 punti)
        if (!points.length) points.push({ date: bought[i].entryDate, cum: 0 });
        perSession.push(members.map((m) => ({ userId: m.userId, startValue: m.startValue, endValue: m.points.at(-1)?.rawValue ?? m.startValue })));
        for (const m of members) {
          const t = track.get(m.userId);
          if (!t) continue;
          if (!t.points.length) t.points.push({ date: bought[i].entryDate, cum: 0 });
          let prev = m.startValue;
          for (const p of m.points) {
            t.points.push({ date: p.date, cum: m.startValue > 0 ? t.growth * (p.rawValue / m.startValue) - 1 : t.growth - 1 });
            t.daily = prev > 0 ? p.rawValue / prev - 1 : null;
            prev = p.rawValue;
          }
          const end = m.points.at(-1)?.rawValue ?? m.startValue;
          const ret = m.startValue > 0 ? end / m.startValue - 1 : 0;
          const last = m.points.at(-1);
          t.sessions.push({ number: bought[i].number, ret, status: (statusOf.get(m.userId) ?? "live"), provisional: !!last && !!ser.liveDate && last.date === ser.liveDate });
          t.sessionReturn = ret;
          t.value = end;
          if (!m.points.length) t.daily = null;
          t.growth *= 1 + ret;
        }
        for (const p of fund.points) points.push({ date: p.date, cum: growth * (1 + p.cumReturn) - 1 });
        const last = fund.points.at(-1);
        if (last) {
          lastDaily = last.dailyReturn;
          date = last.date;
          provisional = !!ser.liveDate && last.date === ser.liveDate;
          value = last.value;
          growth *= fund.start > 0 ? last.value / fund.start : 1;
        } else value = fund.start;
      });
      const { byUser, fundReturn } = clanContributions(perSession);
      const own = (userId: number) =>
        perSession.reduce((g, members) => {
          const m = members.find((x) => x.userId === userId);
          return m && m.startValue > 0 ? g * (m.endValue / m.startValue) : g;
        }, 1) - 1;
      return {
        clan,
        roster: roster.map((m) => {
          const t = track.get(m.userId)!;
          return {
            ...m,
            ownReturn: own(m.userId),
            contribution: byUser.get(m.userId) ?? 0,
            status: statusOf.get(m.userId) ?? null,
            sessions: t.sessions,
            points: t.points,
            sessionReturn: t.sessionReturn,
            dailyReturn: t.daily,
            value: t.value,
          };
        }),
        start: roster.length * season.initialCapital,
        value,
        cumReturn: fundReturn,
        dailyReturn: lastDaily,
        points,
        provisional,
        date,
      };
    })
    .sort((a, b) => b.cumReturn - a.cumReturn);
}

/** I 3 membri che hanno contribuito di più alla performance del Fondo (a parità: rendimento individuale, poi chi è entrato prima) */
export function topThree(standing: ClanStanding) {
  return topContributors(standing.roster.map((m) => ({ ...m, joinedAt: m.joinedAt.getTime() })));
}

/**
 * Classifica individuale dell'Arena: tutti i giocatori dei Fondi in gara, ognuno col suo clan (solo performance, un solo vincitore).
 * Senza letture in più: usa i valori già calcolati per i Fondi. Chi è in penalità nell'ultima sessione comprata va in fondo.
 */
export function arenaPlayers(standings: ClanStanding[]) {
  const rows = standings.flatMap((s) =>
    s.roster.map((m) => ({ ...m, clan: s.clan, provisional: s.provisional, joinedAt: m.joinedAt.getTime(), penalty: m.status !== "live" })),
  );
  return arenaPlayerRanking(rows);
}
