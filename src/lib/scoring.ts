// Calcoli del gioco (funzioni pure, senza database): valore dei portafogli, Jolly, Virus, classifiche, carte.
import { cashInterest, cashPctOf } from "./portfolio-rules";

// source: yahoo (chiusura dello storico) | last (ultimo prezzo a mercato chiuso) | manual (inserito dal Master)
export type PriceSource = "yahoo" | "last" | "manual";
export type PriceRow = { symbol: string; date: string; close: number; source?: PriceSource };
export type PriceAt = ((symbol: string, date: string) => number | null) & {
  // con l'effetto cambio (convertPriceAt in fx.ts): fattore del cambio del giorno e prezzi locali di partenza
  fx?: (symbol: string, date: string) => number | null;
  local?: (symbol: string, date: string) => number | null;
};

/**
 * Prezzo di un titolo in un giorno di Borsa USA: l'ultima chiusura disponibile in quel giorno o prima
 * (per i titoli esteri, se la loro Borsa era chiusa vale la chiusura precedente → 0% quel giorno).
 */
export function makePriceLookup(rows: PriceRow[]): PriceAt {
  const bySymbol = new Map<string, { dates: string[]; closes: number[] }>();
  const sorted = [...rows].sort((a, b) => (a.symbol === b.symbol ? a.date.localeCompare(b.date) : a.symbol.localeCompare(b.symbol)));
  for (const r of sorted) {
    let s = bySymbol.get(r.symbol);
    if (!s) bySymbol.set(r.symbol, (s = { dates: [], closes: [] }));
    s.dates.push(r.date);
    s.closes.push(r.close);
  }
  return (symbol, date) => {
    const s = bySymbol.get(symbol);
    if (!s) return null;
    // ricerca binaria dell'ultima data ≤ date
    let lo = 0;
    let hi = s.dates.length - 1;
    let found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (s.dates[mid] <= date) {
        found = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return found >= 0 ? s.closes[found] : null;
  };
}

export type Holding = { symbol: string; weight: number; entryPrice: number | null; shares: number | null };

/** Acquisto alla chiusura del giorno di ingresso (frazioni di azione ammesse) */
export function buyHoldings(startValue: number, items: { symbol: string; weight: number }[], priceAt: PriceAt, entryDate: string): Holding[] {
  return items.map((i) => {
    const entryPrice = priceAt(i.symbol, entryDate);
    return {
      symbol: i.symbol,
      weight: i.weight,
      entryPrice,
      // senza prezzo la quota resta "in contanti" (valore costante)
      shares: entryPrice && entryPrice > 0 ? (startValue * i.weight) / 100 / entryPrice : null,
    };
  });
}

export type DayValue = { date: string; rawValue: number; value: number; dailyReturn: number; cumReturn: number; optionValue?: number; interest?: number };

/** Liquidità del portafoglio: la parte del capitale iniziale non investita in azioni (pesi sotto il 100%), a valore costante */
export function cashAmountOf(startValue: number, holdings: { weight: number }[]): number {
  return (startValue * cashPctOf(holdings)) / 100;
}

// Effetti delle carte: ognuno vale dal giorno di Borsa `from` (il giorno dopo la giocata) fino a fine sessione, mai sul passato.
export type CardWindow = { symbol: string; from: string };
/** Paracadute: dal giorno `from` l'azione non scende più di `floor` (es. 0.02 = −2%) sotto la chiusura del giorno prima */
export type ParachuteCard = CardWindow & { floor: number };
/** Mercato di riparazione: alla chiusura di `tradeDate` si vende `sell` e con tutto il ricavato si compra `buy`, che conta da `from` */
export type Swap = { sell: string; buy: string; from: string; tradeDate: string };
/** Robin Hood: a fine sessione (giorno `on`) la performance del titolo prende `pct` punti in più (sul valore iniziale della posizione) */
export type Bonus = { symbol: string; pct: number; on: string };

export type SessionValueInput = {
  startValue: number;
  holdings: Holding[];
  days: string[]; // giorni di gara già trascorsi, in ordine
  priceAt: PriceAt;
  jollies?: CardWindow[]; // Jolly: variazioni del titolo col segno invertito
  parachutes?: ParachuteCard[]; // Paracadute: pavimento sul prezzo
  freezes?: CardWindow[]; // Congelamento subito: i rialzi del titolo contano 0%, i ribassi contano
  virusFrom?: string | null; // Virus subito: dimezzata la giornata positiva migliore da questo giorno in poi
  swaps?: Swap[]; // Mercato di riparazione
  bonuses?: Bonus[]; // Robin Hood (solo a fine sessione)
  option?: OptionPosition; // Airbag (put) o Autostop (call) comprata per la sessione
  cash?: CashTerms; // liquidità remunerata: interesse accreditato a fine sessione
};

/** Liquidità remunerata: tasso annuo, giorni di gara della sessione (base 252), giorno dell'accredito (fine sessione) */
export type CashTerms = { ratePct: number; sessionDays: number; on: string };

/**
 * Opzione comprata: nozionale = valore a inizio sessione, premio in frazione del nozionale.
 * Put (Airbag) sul proprio portafoglio, call (Autostop) sul portafoglio di riferimento `ref`; sempre sui prezzi veri, senza carte.
 */
export type OptionPosition = {
  kind: "put" | "call";
  premiumPct: number;
  ref?: { startValue: number; holdings: Holding[] };
  // primo giorno in cui vale (partenza differita dei «Prezzi senza vantaggio»): prima nessun importo, strike = valore senza carte del giorno prima
  from?: string;
};

/** Una posizione del portafoglio: un titolo dal giorno in cui conta (`first`) a quello in cui è venduto (`last`), con i prezzi veri e quelli con le carte */
export type Position = {
  symbol: string;
  weight: number; // peso iniziale (per una sostituzione: quello del titolo venduto)
  shares: number | null; // null = senza prezzo, la quota resta in contanti
  entryPrice: number | null; // prezzo d'ingresso della posizione (acquisto o sostituzione)
  first: number; // indice del primo giorno in cui conta
  last: number; // indice dell'ultimo giorno in cui conta (−1 = venduta prima del primo giorno)
  boughtOn: string | null; // comprata con il Mercato alla chiusura di questo giorno
  soldOn: string | null; // venduta con il Mercato alla chiusura di questo giorno
  real: number[]; // prezzo vero per ogni giorno (significativo da first a last)
  eff: number[]; // prezzo con le carte
  cash: number; // valore costante se shares è null
};

/** Indice del primo giorno ≥ `from` (−1 se la carta non vale ancora in nessun giorno trascorso) */
const startIndex = (days: string[], from: string) => days.findIndex((d) => d >= from);

function pricePath(symbol: string, days: string[], priceAt: PriceAt, fallback: number): number[] {
  return days.map((d) => priceAt(symbol, d) ?? fallback);
}

/** Prezzi con le carte di una posizione: Paracadute, poi Jolly, poi Congelamento (che toglie sempre i rialzi a chi lo subisce) */
function applyCards(pos: Position, days: string[], input: SessionValueInput) {
  if (pos.shares == null || pos.entryPrice == null) return;
  const { jollies = [], parachutes = [], freezes = [] } = input;
  const eff = [...pos.real];
  const before = (i: number) => (i - 1 >= pos.first ? eff[i - 1] : pos.entryPrice!); // prezzo della chiusura precedente
  const window = (from: string) => Math.max(pos.first, startIndex(days, from) < 0 ? Infinity : startIndex(days, from));
  for (const p of parachutes.filter((x) => x.symbol === pos.symbol)) {
    const s = window(p.from);
    if (s > pos.last) continue;
    const floor = before(s) * (1 - p.floor);
    for (let i = s; i <= pos.last; i++) eff[i] = Math.max(eff[i], floor);
  }
  for (const j of jollies.filter((x) => x.symbol === pos.symbol)) {
    const s = window(j.from);
    if (s > pos.last) continue;
    const ref = before(s);
    for (let i = s; i <= pos.last; i++) eff[i] = Math.max(0, 2 * ref - eff[i]);
  }
  for (const f of freezes.filter((x) => x.symbol === pos.symbol)) {
    const s = window(f.from);
    if (s > pos.last) continue;
    const path = [...eff];
    for (let i = s; i <= pos.last; i++) {
      const prevPath = i - 1 >= pos.first ? path[i - 1] : pos.entryPrice!;
      const prevEff = i - 1 >= pos.first ? eff[i - 1] : pos.entryPrice!;
      eff[i] = prevPath > 0 ? prevEff * Math.min(1, path[i] / prevPath) : prevEff;
    }
  }
  pos.eff = eff;
}

/**
 * Posizioni del portafoglio nella sessione: i titoli comprati all'inizio e quelli entrati con il Mercato di riparazione,
 * con i prezzi veri e quelli con le carte giorno per giorno. Serve al valore del portafoglio e alla tabella dei titoli.
 */
export function computePositions(input: SessionValueInput): Position[] {
  const { startValue, holdings, days, priceAt, swaps = [] } = input;
  const end = days.length - 1;
  const positions: Position[] = holdings.map((h) => {
    const real = h.entryPrice != null ? pricePath(h.symbol, days, priceAt, h.entryPrice) : days.map(() => 0);
    return {
      symbol: h.symbol,
      weight: h.weight,
      shares: h.shares,
      entryPrice: h.entryPrice,
      first: 0,
      last: end,
      boughtOn: null,
      soldOn: null,
      real,
      eff: [...real],
      cash: (startValue * h.weight) / 100,
    };
  });
  for (const pos of positions) applyCards(pos, days, input);

  for (const sw of swaps) {
    const s = startIndex(days, sw.from);
    if (s < 0) continue; // la sostituzione vale da un giorno non ancora trascorso
    const old = positions.find((p) => p.symbol === sw.sell && p.soldOn == null && p.first <= s);
    if (!old) continue;
    // valore del titolo venduto alla chiusura della sostituzione (giorno prima di `from`)
    const soldValue = old.shares == null || old.entryPrice == null ? old.cash : old.shares * (s - 1 >= old.first ? old.eff[s - 1] : old.entryPrice);
    old.last = s - 1;
    old.soldOn = sw.tradeDate;
    const buyPrice = priceAt(sw.buy, sw.tradeDate);
    const real = buyPrice ? pricePath(sw.buy, days, priceAt, buyPrice) : days.map(() => 0);
    const pos: Position = {
      symbol: sw.buy,
      weight: old.weight,
      shares: buyPrice && buyPrice > 0 ? soldValue / buyPrice : null,
      entryPrice: buyPrice,
      first: s,
      last: end,
      boughtOn: sw.tradeDate,
      soldOn: null,
      real,
      eff: [...real],
      cash: soldValue,
    };
    applyCards(pos, days, input);
    positions.push(pos);
  }
  return positions;
}

/** Robin Hood: guadagno a fine sessione (valore iniziale della posizione × quota); 0 se l'ultimo giorno calcolato non è la fine della sessione */
export function bonusAmount(positions: Position[], days: string[], bonuses: Bonus[] = []): number {
  const end = days.length - 1;
  let amount = 0;
  for (const b of bonuses) {
    if (end < 0 || days[end] !== b.on) continue;
    for (const p of positions) if (p.symbol === b.symbol && p.first <= end && end <= p.last) amount += p.cash * b.pct;
  }
  return amount;
}

/** Valore di una posizione nel giorno `i` (con le carte o con i prezzi veri) */
export function positionValue(pos: Position, i: number, withCards = true): number {
  if (pos.shares == null || pos.entryPrice == null) return pos.cash;
  return pos.shares * (withCards ? pos.eff[i] : pos.real[i]);
}

/**
 * "1D": variazione vera del titolo nel giorno `i` rispetto alla chiusura precedente (o al prezzo d'ingresso nel primo giorno della posizione).
 * null se la posizione quel giorno non c'è più (venduta col Mercato), non c'è ancora o non ha prezzo.
 */
export function dayReturnOf(pos: Position, i: number): number | null {
  if (i < 0 || i < pos.first || i > pos.last || pos.shares == null || pos.entryPrice == null) return null;
  const prev = i - 1 >= pos.first ? pos.real[i - 1] : pos.entryPrice;
  return prev > 0 ? pos.real[i] / prev - 1 : null;
}

export function computeSessionValues(input: SessionValueInput): DayValue[] {
  const { startValue, holdings, days, priceAt, virusFrom = null } = input;
  const positions = computePositions(input);
  const cash = cashAmountOf(startValue, holdings);
  const eff: number[] = days.map((_, i) => cash + positions.filter((p) => p.first <= i && i <= p.last).reduce((s, p) => s + positionValue(p, i), 0));
  // valore "grezzo": il portafoglio comprato a inizio sessione, senza nessuna carta (nemmeno il Mercato)
  const raw = rawValues(startValue, holdings, days, priceAt);

  // rendimenti giornalieri (dopo Jolly, Paracadute, Congelamenti e Mercato)
  const values = eff.map((v) => Math.max(0, v));
  const returns = values.map((v, i) => {
    const prev = i === 0 ? startValue : values[i - 1];
    return prev > 0 ? v / prev - 1 : 0;
  });

  if (virusFrom) {
    const s = startIndex(days, virusFrom);
    const best = s < 0 ? null : returns.map((r, i) => ({ r, i })).filter((x) => x.i >= s && x.r > 0).sort((a, b) => b.r - a.r || a.i - b.i)[0];
    if (best) returns[best.i] = returns[best.i] / 2;
  }

  let value = startValue;
  const out = days.map((date, i): DayValue => {
    value = value * (1 + returns[i]);
    return { date, rawValue: raw[i], value, dailyReturn: returns[i], cumReturn: value / startValue - 1 };
  });

  // Robin Hood: si aggiunge al valore finale della sessione, fuori dal rendimento del giorno (non conta per il Toro né per il Virus)
  const bonus = bonusAmount(positions, days, input.bonuses);
  if (bonus) {
    const last = out[out.length - 1];
    last.value += bonus;
    last.cumReturn = last.value / startValue - 1;
  }

  // Opzione: ogni giorno valore − premio + incasso se la sessione finisse quel giorno; fuori dal rendimento del giorno (Toro e Virus non cambiano)
  const opt = input.option;
  if (opt && startValue > 0) {
    const underlying = opt.kind === "put" ? raw : opt.ref ? rawValues(opt.ref.startValue, opt.ref.holdings, days, priceAt) : null;
    // partenza: dal primo giorno della sessione (strike = valore d'inizio) o da `from` (strike = valore della chiusura prima)
    const s = opt.from ? startIndex(days, opt.from) : 0;
    const strike = s > 0 && underlying ? underlying[s - 1] : opt.kind === "put" ? startValue : (opt.ref?.startValue ?? 0);
    out.forEach((v, i) => {
      if (s < 0 || i < s) {
        v.optionValue = 0;
        return;
      }
      const payoff = underlying ? optionPayoffOf(opt.kind, underlying[i], strike) : 0;
      const amount = startValue * (payoff - opt.premiumPct);
      v.optionValue = amount;
      v.value += amount;
      v.cumReturn = v.value / startValue - 1;
    });
  }

  // Liquidità: l'interesse arriva a fine sessione, nel valore con e senza carte (non è una carta), fuori dal rendimento del giorno
  const last = out.at(-1);
  if (input.cash && last && last.date === input.cash.on) {
    const interest = cashInterest(cash, input.cash.ratePct, input.cash.sessionDays);
    if (interest) {
      last.interest = interest;
      last.value += interest;
      last.rawValue += interest;
      last.cumReturn = last.value / startValue - 1;
    }
  }
  return out;
}

/** Valore "grezzo" giorno per giorno: il portafoglio comprato a inizio sessione con i prezzi veri, senza carte (liquidità compresa, senza interesse) */
export function rawValues(startValue: number, holdings: Holding[], days: string[], priceAt: PriceAt): number[] {
  const cash = cashAmountOf(startValue, holdings);
  return days.map((d) =>
    holdings.reduce((s, h) => s + (h.shares != null && h.entryPrice != null ? h.shares * (priceAt(h.symbol, d) ?? h.entryPrice) : (startValue * h.weight) / 100), cash),
  );
}

/** Incasso di un'opzione per 1 $ di nozionale (stessa regola di `optionPayoff` in options.ts) */
function optionPayoffOf(kind: "put" | "call", value: number, strike: number): number {
  if (!(strike > 0)) return 0;
  return kind === "put" ? Math.max(0, 1 - value / strike) : Math.max(0, value / strike - 1);
}

/** Chi non consegna alla 1ª sessione: perdita fissa, valore costante per tutta la sessione */
export function penaltyValues(startValue: number, penaltyPct: number, days: string[]): DayValue[] {
  const value = startValue * (1 - penaltyPct / 100);
  return days.map((date, i) => ({ date, rawValue: value, value, dailyReturn: i === 0 ? -penaltyPct / 100 : 0, cumReturn: value / startValue - 1 }));
}

export type RankInput = { userId: number; returnPct: number; eligible: boolean };
export type RankOutput = { userId: number; rank: number; reward: number };

/** Quanti giocatori premiare: la percentuale scelta dal Master, almeno 3, al massimo le righe della tabella */
export function paidPlaces(eligibleCount: number, sharePct: number, tableLength: number): number {
  return Math.max(0, Math.min(tableLength, eligibleCount, Math.max(3, Math.round((eligibleCount * sharePct) / 100))));
}

/**
 * Classifica di sessione per performance %. A pari merito stessa posizione e stesso premio (1, 1, 3…).
 * Sono premiate le prime `paid` posizioni. Chi ha la penalità non prende premi ed è in fondo.
 */
export function rankSession(rows: RankInput[], rewards: number[], paid: number = rewards.length): RankOutput[] {
  const eligible = rows.filter((r) => r.eligible).sort((a, b) => b.returnPct - a.returnPct);
  const others = rows.filter((r) => !r.eligible).sort((a, b) => b.returnPct - a.returnPct);
  const out: RankOutput[] = [];
  const same = (a: number, b: number) => Math.abs(a - b) < 1e-12;
  eligible.forEach((r, i) => {
    const rank = i > 0 && same(r.returnPct, eligible[i - 1].returnPct) ? out[i - 1].rank : i + 1;
    out.push({ userId: r.userId, rank, reward: rank <= paid ? (rewards[rank - 1] ?? 0) : 0 });
  });
  others.forEach((r, i) => {
    const prev = out.at(-1);
    const rank = i > 0 && same(r.returnPct, others[i - 1].returnPct) && prev ? prev.rank : out.length + 1;
    out.push({ userId: r.userId, rank, reward: 0 });
  });
  return out;
}

export type DailyAward = { date: string; userId: number; dailyReturn: number };

/** "Toro del giorno": per ogni giornata, chi ha il rendimento giornaliero migliore (a pari merito tutti, premio intero) */
export function dailyAwards(series: { userId: number; values: DayValue[] }[]): DailyAward[] {
  const dates = [...new Set(series.flatMap((x) => x.values.map((v) => v.date)))].sort();
  const out: DailyAward[] = [];
  for (const date of dates) {
    const day = series.flatMap((x) => {
      const v = x.values.find((y) => y.date === date);
      return v ? [{ userId: x.userId, r: v.dailyReturn }] : [];
    });
    if (!day.length) continue;
    const best = Math.max(...day.map((d) => d.r));
    for (const d of day) if (Math.abs(d.r - best) < 1e-12) out.push({ date, userId: d.userId, dailyReturn: d.r });
  }
  return out;
}

export type StockResult = { symbol: string; returnPct: number; holders: number[]; weights: Record<number, number> };

/** Classifica di tutte le azioni in gara nella sessione (performance di prezzo, senza effetto carte) */
export function rankStocks(portfolios: { userId: number; holdings: Holding[] }[], priceAt: PriceAt, endDate: string): StockResult[] {
  const map = new Map<string, StockResult>();
  for (const p of portfolios) {
    for (const h of p.holdings) {
      if (h.entryPrice == null || h.shares == null) continue;
      const end = priceAt(h.symbol, endDate) ?? h.entryPrice;
      const st = map.get(h.symbol) ?? { symbol: h.symbol, returnPct: end / h.entryPrice - 1, holders: [], weights: {} };
      if (!st.holders.includes(p.userId)) st.holders.push(p.userId);
      st.weights[p.userId] = (st.weights[p.userId] ?? 0) + h.weight;
      map.set(h.symbol, st);
    }
  }
  return [...map.values()].sort((a, b) => b.returnPct - a.returnPct || a.symbol.localeCompare(b.symbol));
}

export type CardKind = "jolly" | "virus" | "scudo" | "paracadute" | "mercato" | "congelamento";
export type CardAward = { userId: number; type: CardKind; sourceSymbol: string };

export type CardAssignmentInput = {
  stocks: StockResult[]; // azioni in gara, dalla migliore alla peggiore
  finalOrder: number[]; // giocatori in gara (senza penalità) dal 1° all'ultimo
  firstDayOrder: number[]; // stessi giocatori ordinati per classifica dopo il primo giorno
  seniority: number[]; // giocatori dal primo iscritto all'ultimo (spareggio)
  enabled: CardKind[];
  maxInHand: number;
};

/**
 * Assegnazione delle carte a fine sessione: ogni carta va a un solo giocatore, al massimo `maxInHand` carte a testa
 * (se il candidato ne ha già troppe, la carta passa al candidato successivo). Ordine: Jolly, Virus, Scudo,
 * Paracadute, Mercato di riparazione, Congelamento. Spareggi: peso maggiore, poi chi si è iscritto prima.
 */
export function assignCards(input: CardAssignmentInput): CardAward[] {
  const { stocks, finalOrder, firstDayOrder, seniority, enabled, maxInHand } = input;
  const seniorityRank = (u: number) => {
    const i = seniority.indexOf(u);
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
  };
  const inGame = new Set(finalOrder);
  const count = new Map<number, number>();
  const awards: CardAward[] = [];

  // candidati per azione: dalla migliore (o dalla peggiore) in giù; sulla stessa azione chi ne ha il peso maggiore
  const stockCandidates = (list: StockResult[]) =>
    list.flatMap((st) =>
      st.holders
        .filter((u) => inGame.has(u))
        .sort((a, b) => (st.weights[b] ?? 0) - (st.weights[a] ?? 0) || seniorityRank(a) - seniorityRank(b))
        .map((u) => ({ userId: u, symbol: st.symbol })),
    );
  const climb = new Map(finalOrder.map((u, i) => [u, firstDayOrder.indexOf(u) - i])); // posizioni guadagnate
  const climbers = finalOrder
    .filter((u) => (climb.get(u) ?? 0) > 0)
    .sort((a, b) => (climb.get(b) ?? 0) - (climb.get(a) ?? 0) || seniorityRank(a) - seniorityRank(b));

  const candidates: Record<CardKind, { userId: number; symbol: string }[]> = {
    jolly: stockCandidates(stocks),
    virus: [...finalOrder].reverse().map((u) => ({ userId: u, symbol: "" })),
    scudo: finalOrder.map((u) => ({ userId: u, symbol: "" })),
    paracadute: stockCandidates([...stocks].reverse()),
    mercato: climbers.map((u) => ({ userId: u, symbol: "" })),
    congelamento: finalOrder.slice(3).map((u) => ({ userId: u, symbol: "" })),
  };

  const order: CardKind[] = ["jolly", "virus", "scudo", "paracadute", "mercato", "congelamento"];
  for (const type of order) {
    if (!enabled.includes(type)) continue;
    if ((type === "virus" || type === "congelamento" || type === "scudo") && finalOrder.length < 2) continue;
    const pick = candidates[type].find((c) => (count.get(c.userId) ?? 0) < maxInHand);
    if (!pick) continue;
    count.set(pick.userId, (count.get(pick.userId) ?? 0) + 1);
    awards.push({ userId: pick.userId, type, sourceSymbol: pick.symbol });
  }
  return awards;
}
