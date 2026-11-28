// Registro dei ribilanciamenti di un giocatore (funzioni pure, senza database).
// Contributi SENZA carte: solo prezzi veri; il Mercato di riparazione conta come vendita e acquisto.
import { computePositions, type Holding, type PriceAt, type Swap } from "./scoring";
import { cashPctOf } from "./portfolio-rules";

/** Riga della liquidità remunerata (pesi sotto il 100%): solo il cambio di peso, nessun guadagno di prezzo */
export const CASH_SYMBOL = "Liquidità";

export type LogSession = {
  number: number;
  entryDate: string; // acquisto alla chiusura di questo giorno
  days: string[]; // giorni di gara già trascorsi (ufficiali)
  live: boolean; // portafoglio in gara e già comprato (false: penalità, assente o non ancora comprato)
  copied: boolean; // portafoglio copiato dalla sessione precedente (non consegnato)
  startValue: number;
  holdings: Holding[];
  swaps: Swap[]; // Mercato di riparazione giocato nella sessione
};

export type LogRowKind = "scartata" | "ridotta" | "aumentata" | "nuova" | "venduta" | "comprata";
export type LogRow = {
  symbol: string;
  before: number; // peso registrato prima (%)
  after: number; // peso registrato dopo (%)
  kind: LogRowKind;
  contribution: number | null; // punti della performance di stagione della parte uscente (0.012 = +1,2 punti); null se non esce nulla
};
export type LogEvent = { kind: "sessione" | "mercato"; session: number; date: string; copied: boolean; rows: LogRow[] };

const ORDER: Record<LogRowKind, number> = { scartata: 0, venduta: 0, ridotta: 1, aumentata: 2, nuova: 3, comprata: 3 };

/**
 * Per ogni azione si tiene il guadagno accumulato (in $) da quando è entrata nel portafoglio.
 * A un calo di peso esce la quota (prima − dopo) ÷ prima di quel guadagno: è il contributo della parte uscente
 * (÷ capitale iniziale della stagione) e il guadagno accumulato si riduce di altrettanto. Scartata o venduta = tutto.
 */
export function rebalanceLog(sessions: LogSession[], priceAt: PriceAt, initialCapital: number): LogEvent[] {
  const events: LogEvent[] = [];
  let acc = new Map<string, number>(); // guadagno accumulato delle azioni possedute
  let prevWeights: Map<string, number> | null = null; // composizione registrata alla fine della sessione precedente (dopo il Mercato)
  const pts = (gain: number) => (initialCapital > 0 ? gain / initialCapital : 0);

  for (const s of [...sessions].sort((a, b) => a.number - b.number)) {
    if (!s.live) {
      acc = new Map();
      prevWeights = null;
      continue;
    }
    const weights = new Map<string, number>();
    for (const h of s.holdings) weights.set(h.symbol, (weights.get(h.symbol) ?? 0) + h.weight);
    const cash = cashPctOf(s.holdings);
    if (cash > 0) weights.set(CASH_SYMBOL, cash);

    // 1. ribilanciamento all'inizio della sessione (solo se c'era un portafoglio in gara nella sessione prima)
    if (prevWeights) {
      const rows: LogRow[] = [];
      for (const [symbol, before] of prevWeights) {
        const after = weights.get(symbol) ?? 0;
        const gain = acc.get(symbol) ?? 0;
        if (symbol === CASH_SYMBOL) {
          if (Math.abs(after - before) > 1e-9) rows.push({ symbol, before, after, kind: after === 0 ? "scartata" : after < before ? "ridotta" : "aumentata", contribution: null });
        } else if (after === 0) {
          rows.push({ symbol, before, after, kind: "scartata", contribution: pts(gain) });
          acc.delete(symbol);
        } else if (after < before - 1e-9) {
          const out = (gain * (before - after)) / before;
          rows.push({ symbol, before, after, kind: "ridotta", contribution: pts(out) });
          acc.set(symbol, gain - out);
        } else if (after > before + 1e-9) rows.push({ symbol, before, after, kind: "aumentata", contribution: null });
      }
      for (const [symbol, after] of weights) if (!prevWeights.has(symbol)) rows.push({ symbol, before: 0, after, kind: "nuova", contribution: null });
      rows.sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || b.before - a.before || a.symbol.localeCompare(b.symbol));
      if (rows.length || s.copied) events.push({ kind: "sessione", session: s.number, date: s.entryDate, copied: s.copied, rows });
    } else acc = new Map();

    // 2. guadagni della sessione con i prezzi veri (Mercato compreso, nessun'altra carta)
    const positions = computePositions({ startValue: s.startValue, holdings: s.holdings, days: s.days, priceAt, swaps: s.swaps });
    const lastIdx = s.days.length - 1;
    const gainOf = (i: number) => {
      const p = positions[i];
      const end = Math.min(p.last, lastIdx);
      if (p.shares == null || p.entryPrice == null || end < p.first) return 0;
      return p.shares * (p.real[end] - p.entryPrice);
    };
    positions.forEach((p, i) => {
      if (p.boughtOn) return; // comprata col Mercato: gestita con la vendita
      if (!p.soldOn) acc.set(p.symbol, (acc.get(p.symbol) ?? 0) + gainOf(i));
    });
    // 3. sostituzioni del Mercato avvenute
    positions.forEach((p, i) => {
      if (!p.soldOn) return;
      const sw = s.swaps.find((x) => x.sell === p.symbol && x.tradeDate === p.soldOn);
      const bought = sw ? positions.findIndex((q) => q.symbol === sw.buy && q.boughtOn === p.soldOn) : -1;
      const sold = (acc.get(p.symbol) ?? 0) + gainOf(i);
      acc.delete(p.symbol);
      const rows: LogRow[] = [{ symbol: p.symbol, before: p.weight, after: 0, kind: "venduta", contribution: pts(sold) }];
      if (bought >= 0) {
        const q = positions[bought];
        rows.push({ symbol: q.symbol, before: 0, after: q.weight, kind: "comprata", contribution: null });
        acc.set(q.symbol, (acc.get(q.symbol) ?? 0) + gainOf(bought));
      }
      events.push({ kind: "mercato", session: s.number, date: p.soldOn, copied: false, rows });
    });

    // composizione registrata per il confronto con la sessione dopo: il titolo comprato col Mercato prende il peso di quello venduto
    prevWeights = new Map();
    for (const p of positions) if (!p.soldOn) prevWeights.set(p.symbol, (prevWeights.get(p.symbol) ?? 0) + p.weight);
    if (cash > 0) prevWeights.set(CASH_SYMBOL, cash);
  }
  return events;
}
