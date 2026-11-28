// STATISTICHE DI CARRIERA (Albo d'oro → Players): calcolo puro dalle righe già lette.
// Gruppi scelti dall'utente il 1/11/2026: «Palmarès e risultati» e «Rendimento e rischio» (senza benchmark).
// Solo dati ufficiali (sessioni chiuse) delle stagioni vere (niente stagioni di prova).

export type StatSession = {
  userId: number;
  seasonId: number;
  sessionNumber: number;
  rank: number;
  players: number; // giocatori in classifica in quella sessione
  returnPct: number; // performance della sessione (con le carte)
  reward: number; // premio di posizione
  dailyReward: number; // Toro del giorno
  currency: string; // valuta degli importi della stagione (USD, EUR)
  fundReturn: number | null; // rendimento del Fondo della stagione nella stessa sessione
};

export type StatDay = { userId: number; date: string; dailyReturn: number };

export type PlayerStats = {
  userId: number;
  seasons: number;
  sessions: number;
  wins: number; // sessioni vinte
  podiums: number; // sessioni sul podio
  bestRank: number | null;
  avgRankShare: number | null; // media di posizione ÷ giocatori (0,2 = in media tra i primi 20%)
  rewards: Record<string, number>; // premi totali (posizione + Toro) per valuta
  dailyWins: number; // Tori del giorno
  championReward: number;
  championPerformance: number;
  arenaWins: number; // Arene vinte con il clan (tutta la rosa del clan vincitore)
  arenaChampion: number; // classifiche individuali delle Arene vinte (solo performance, un solo vincitore)
  avgSessionReturn: number | null;
  bestSession: { seasonId: number; sessionNumber: number; returnPct: number } | null;
  worstSession: { seasonId: number; sessionNumber: number; returnPct: number } | null;
  bestDay: { date: string; dailyReturn: number } | null;
  worstDay: { date: string; dailyReturn: number } | null;
  beatFund: number; // sessioni sopra il Fondo della stagione
  fundSessions: number; // sessioni con un Fondo da battere
  volatility: number | null; // deviazione standard dei rendimenti giornalieri
  maxDrawdown: number | null; // perdita massima dal picco (negativa) sulla catena dei rendimenti giornalieri
};

export function playerStats(
  userIds: number[],
  input: {
    sessions: StatSession[];
    days: StatDay[];
    dailyWins: { userId: number; n: number }[];
    champions: { userId: number; kind: "reward" | "performance" }[];
    arenaWins?: { userId: number; n: number }[];
    arenaChampions?: number[]; // un id per ogni Arena vinta nella classifica individuale
  },
): PlayerStats[] {
  return userIds.map((userId) => {
    const ss = input.sessions.filter((s) => s.userId === userId);
    const days = input.days.filter((d) => d.userId === userId).sort((a, b) => a.date.localeCompare(b.date));
    const rewards: Record<string, number> = {};
    for (const s of ss) rewards[s.currency] = (rewards[s.currency] ?? 0) + s.reward + s.dailyReward;
    const byReturn = [...ss].sort((a, b) => b.returnPct - a.returnPct);
    const byDay = [...days].sort((a, b) => b.dailyReturn - a.dailyReturn);
    const withFund = ss.filter((s) => s.fundReturn != null);
    const pick = (s: StatSession | undefined) => (s ? { seasonId: s.seasonId, sessionNumber: s.sessionNumber, returnPct: s.returnPct } : null);
    return {
      userId,
      seasons: new Set(ss.map((s) => s.seasonId)).size,
      sessions: ss.length,
      wins: ss.filter((s) => s.rank === 1).length,
      podiums: ss.filter((s) => s.rank <= 3).length,
      bestRank: ss.length ? Math.min(...ss.map((s) => s.rank)) : null,
      avgRankShare: ss.length ? mean(ss.map((s) => s.rank / Math.max(1, s.players))) : null,
      rewards,
      dailyWins: input.dailyWins.find((d) => d.userId === userId)?.n ?? 0,
      championReward: input.champions.filter((c) => c.userId === userId && c.kind === "reward").length,
      championPerformance: input.champions.filter((c) => c.userId === userId && c.kind === "performance").length,
      arenaWins: input.arenaWins?.find((a) => a.userId === userId)?.n ?? 0,
      arenaChampion: input.arenaChampions?.filter((id) => id === userId).length ?? 0,
      avgSessionReturn: ss.length ? mean(ss.map((s) => s.returnPct)) : null,
      bestSession: pick(byReturn[0]),
      worstSession: pick(byReturn.at(-1)),
      bestDay: byDay[0] ? { date: byDay[0].date, dailyReturn: byDay[0].dailyReturn } : null,
      worstDay: byDay.at(-1) ? { date: byDay.at(-1)!.date, dailyReturn: byDay.at(-1)!.dailyReturn } : null,
      beatFund: withFund.filter((s) => s.returnPct > s.fundReturn!).length,
      fundSessions: withFund.length,
      volatility: days.length >= 2 ? stdev(days.map((d) => d.dailyReturn)) : null,
      maxDrawdown: days.length ? maxDrawdown(days.map((d) => d.dailyReturn)) : null,
    };
  });
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Deviazione standard campionaria */
export function stdev(xs: number[]): number {
  const m = mean(xs);
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
}

/** Perdita massima dal picco (0 o negativa) su un valore che cresce di (1 + r) ogni giorno */
export function maxDrawdown(returns: number[]): number {
  let value = 1;
  let peak = 1;
  let worst = 0;
  for (const r of returns) {
    value *= 1 + r;
    peak = Math.max(peak, value);
    worst = Math.min(worst, value / peak - 1);
  }
  return worst;
}
