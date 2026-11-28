// FONDO DELLA STAGIONE (calcoli puri)
// Il Fondo mette insieme i capitali e le scelte di tutti i giocatori in gara (portafogli consegnati o copiati; chi è in
// penalità è escluso), senza nessuna carta: in una sessione vale la somma dei valori "senza carte" dei portafogli.
// La performance di stagione è il prodotto dei rendimenti di sessione, così i nuovi capitali (iscritti in ritardo)
// e i trasferimenti delle carte tra giocatori non la falsano.

export type FundMember = {
  startValue: number; // capitale del giocatore a inizio sessione
  points: { date: string; rawValue: number }[]; // valori senza carte, giorno per giorno
};

export type FundPoint = { date: string; value: number; dailyReturn: number; cumReturn: number; provisional?: boolean };

/** Valori del Fondo in una sessione: somma dei valori senza carte (un giorno mancante vale come il precedente) */
export function fundSessionPoints(members: FundMember[]): { start: number; points: FundPoint[] } {
  const start = members.reduce((s, m) => s + m.startValue, 0);
  const dates = [...new Set(members.flatMap((m) => m.points.map((p) => p.date)))].sort();
  const lastSeen = members.map((m) => m.startValue);
  let prev = start;
  const points = dates.map((date) => {
    members.forEach((m, i) => {
      const p = m.points.find((x) => x.date === date);
      if (p) lastSeen[i] = p.rawValue;
    });
    const value = lastSeen.reduce((s, v) => s + v, 0);
    const point = { date, value, dailyReturn: prev > 0 ? value / prev - 1 : 0, cumReturn: start > 0 ? value / start - 1 : 0 };
    prev = value;
    return point;
  });
  return { start, points };
}

/** Rendimenti uno dopo l'altro: (1 + r1)(1 + r2)… − 1 */
export function chainReturns(returns: number[]): number {
  return returns.reduce((g, r) => g * (1 + r), 1) - 1;
}

export type FundSessionSummary = { number: number; start: number; end: number; ret: number; closed: boolean; members: number };

export type FundSeasonSummary = {
  sessions: FundSessionSummary[];
  cumReturn: number; // performance di stagione (rendimenti di sessione composti)
  value: number; // valore attuale (somma dei capitali dei giocatori in gara, senza carte)
  startCapital: number; // capitale della 1ª sessione
};

/** Riepilogo di stagione dalle sessioni giocate (in ordine qualsiasi) */
export function fundSeason(sessions: FundSessionSummary[]): FundSeasonSummary | null {
  const list = sessions.filter((s) => s.members > 0 && s.start > 0).sort((a, b) => a.number - b.number);
  if (!list.length) return null;
  return {
    sessions: list,
    cumReturn: chainReturns(list.map((s) => s.ret)),
    value: list.at(-1)!.end,
    startCapital: list[0].start,
  };
}

export type FundHolding = { symbol: string; weight: number; shares: number | null; entryPrice: number | null };
export type FundLine = { symbol: string; invested: number; weight: number; shares: number; entryPrice: number | null; holders: number };

/**
 * Composizione del Fondo all'acquisto: per ogni titolo la somma dei capitali investiti dai giocatori (capitale × peso),
 * pesata sul capitale complessivo. I pesi sommano 100%.
 */
export function fundComposition(portfolios: { startValue: number; items: FundHolding[] }[]): FundLine[] {
  const total = portfolios.reduce((s, p) => s + p.startValue, 0);
  const map = new Map<string, FundLine>();
  for (const p of portfolios) {
    for (const h of p.items) {
      const invested = (p.startValue * h.weight) / 100;
      const line = map.get(h.symbol) ?? { symbol: h.symbol, invested: 0, weight: 0, shares: 0, entryPrice: null, holders: 0 };
      line.invested += invested;
      line.shares += h.shares ?? 0;
      line.holders += 1;
      map.set(h.symbol, line);
    }
  }
  return [...map.values()]
    .map((l) => ({ ...l, weight: total > 0 ? (100 * l.invested) / total : 0, entryPrice: l.shares > 0 ? l.invested / l.shares : null }))
    .sort((a, b) => b.invested - a.invested || a.symbol.localeCompare(b.symbol));
}

/** Quanti giocatori il Fondo batte (rendimento strettamente inferiore) */
export function fundBeats(fundReturn: number, playerReturns: number[]): number {
  return playerReturns.filter((r) => r < fundReturn - 1e-12).length;
}
