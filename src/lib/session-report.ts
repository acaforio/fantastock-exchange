// Report sessione per sessione di un giocatore (funzioni pure): ogni titolo con prezzi, cambio, guadagno e contributo al risultato.
// Valori con le carte, come la colonna SSTD del Portafoglio; ciò che non riguarda un solo titolo (Virus, opzioni) va nella riga «Carte».
import { cashInterest, cashPctOf } from "./portfolio-rules";
import { computePositions, positionValue, type PriceAt, type SessionValueInput } from "./scoring";

export type ReportItem = { symbol: string; weight: number; entryPrice: number | null; shares: number | null; entryFx?: number | null };

export type ReportSessionInput = {
  number: number;
  entryDate: string;
  startDate: string;
  endDate: string;
  status: "live" | "penalty";
  copied: boolean;
  startValue: number;
  items: ReportItem[]; // prezzi d'acquisto nella valuta della Borsa + cambio d'acquisto
  values: { date: string; value: number; provisional?: boolean }[]; // valore del portafoglio di ogni giorno (ufficiale o foto provvisoria)
  cards: Partial<SessionValueInput>; // effetti delle carte (cardOptions)
  cashRatePct: number;
  sessionDays: number; // giorni di gara dell'intera sessione (interesse della liquidità)
};

export type ReportDay = { ret: number; gain: number } | null;

export type ReportLine = {
  symbol: string;
  weight: number;
  entryLocal: number | null; // prezzo d'ingresso nella valuta della Borsa
  lastLocal: number | null; // ultimo prezzo nella valuta della Borsa
  localRet: number | null; // variazione vera del titolo nella sua valuta
  fxRet: number | null; // effetto cambio dall'ingresso (null senza effetto cambio o in valuta base)
  ret: number; // variazione in valuta base, con le carte (= SSTD)
  v0: number; // valore all'ingresso
  v1: number; // valore all'ultimo giorno (o alla vendita col Mercato)
  gain: number;
  contribution: number; // guadagno ÷ valore del portafoglio all'acquisto
  isNew: boolean; // non c'era nella sessione prima
  weightBefore: number | null; // peso nella sessione prima, se diverso
  boughtOn: string | null; // comprata col Mercato
  soldOn: string | null; // venduta col Mercato
  cards: string[]; // carte che toccano il titolo
  daily: ReportDay[]; // un valore per giorno di `days` (null = il titolo quel giorno non c'era)
};

export type ReportSession = {
  number: number;
  entryDate: string;
  startDate: string;
  endDate: string;
  status: "live" | "penalty";
  copied: boolean;
  provisional: boolean; // l'ultimo valore è della foto provvisoria
  days: string[];
  startValue: number;
  endValue: number;
  ret: number;
  cum: number; // da inizio stagione (rendimenti di sessione concatenati)
  lines: ReportLine[];
  removed: { symbol: string; weight: number }[]; // titoli usciti rispetto alla sessione prima
  cashPct: number;
  cashPctBefore: number | null; // liquidità della sessione prima, se diversa
  cash: number;
  interest: number;
  cardsEffect: number; // effetto delle carte che non riguarda un solo titolo (Virus, opzioni), in valuta base
  daily: { date: string; value: number; ret: number; provisional: boolean }[];
};

const EPS = 0.005; // mezzo centesimo

/** Composizione dopo le sostituzioni del Mercato (per confrontare con la sessione dopo) */
function afterSwaps(items: { symbol: string; weight: number }[], swaps: SessionValueInput["swaps"] = []) {
  return items.map((i) => {
    const sw = swaps.find((s) => s.sell === i.symbol);
    return { symbol: sw ? sw.buy : i.symbol, weight: i.weight };
  });
}

function cardMarks(cards: Partial<SessionValueInput>, symbol: string): string[] {
  const out: string[] = [];
  if (cards.jollies?.some((c) => c.symbol === symbol)) out.push("jolly");
  if (cards.parachutes?.some((c) => c.symbol === symbol)) out.push("paracadute");
  if (cards.freezes?.some((c) => c.symbol === symbol)) out.push("congelamento");
  if (cards.bonuses?.some((c) => c.symbol === symbol)) out.push("robinhood");
  if (cards.swaps?.some((c) => c.sell === symbol || c.buy === symbol)) out.push("mercato");
  return out;
}

/**
 * Report delle sessioni (in ordine). `priceAt` restituisce i prezzi nella valuta base (con `fx`/`local` se c'è l'effetto cambio).
 * Le sessioni senza giorni di gara restano fuori (comprate ma non ancora partite).
 */
export function sessionReport(input: ReportSessionInput[], priceAt: PriceAt): ReportSession[] {
  const out: ReportSession[] = [];
  let growth = 1;
  let prev: { items: { symbol: string; weight: number }[]; cashPct: number } | null = null;
  for (const s of [...input].sort((a, b) => a.number - b.number)) {
    const values = s.values.filter((v) => v.date >= s.startDate && v.date <= s.endDate).sort((a, b) => a.date.localeCompare(b.date));
    const days = values.map((v) => v.date);
    const live = s.status === "live" && s.items.some((i) => i.entryPrice != null);
    const holdings = s.items.map((i) => ({
      symbol: i.symbol,
      weight: i.weight,
      shares: i.shares,
      entryPrice: i.entryPrice != null && i.entryFx != null ? i.entryPrice * i.entryFx : i.entryPrice,
    }));
    const cashPct = live ? cashPctOf(s.items) : 0;
    const cash = (s.startValue * cashPct) / 100;
    const end = values.at(-1);
    const endValue = end?.value ?? s.startValue;
    const ret = s.startValue > 0 ? endValue / s.startValue - 1 : 0;
    if (days.length) growth *= 1 + ret;

    const lines: ReportLine[] = [];
    let interest = 0;
    let cardsEffect = 0;
    if (live && days.length) {
      const positions = computePositions({ startValue: s.startValue, holdings, days, priceAt, ...s.cards });
      const lastIdx = days.length - 1;
      const local = priceAt.local ?? priceAt;
      const fxAt = priceAt.fx;
      for (const pos of positions) {
        const idx = Math.min(pos.last, lastIdx);
        const active = idx >= pos.first;
        const item = s.items.find((i) => i.symbol === pos.symbol);
        const tradeDay = pos.boughtOn;
        const entryLocal = tradeDay ? local(pos.symbol, tradeDay) : (item?.entryPrice ?? null);
        const entryFx = fxAt ? (tradeDay ? fxAt(pos.symbol, tradeDay) : (item?.entryFx ?? null)) : null;
        const lastDay = active ? days[idx] : null;
        const lastLocal = lastDay ? (local(pos.symbol, lastDay) ?? entryLocal) : entryLocal;
        const nowFx = fxAt && lastDay ? fxAt(pos.symbol, lastDay) : entryFx;
        const v0 = pos.shares != null && pos.entryPrice != null ? pos.shares * pos.entryPrice : pos.cash;
        // Robin Hood: la quota si aggiunge al titolo l'ultimo giorno della sessione
        const bonus =
          active && idx === lastIdx ? (s.cards.bonuses ?? []).filter((b) => b.symbol === pos.symbol && days[idx] === b.on).reduce((t, b) => t + pos.cash * b.pct, 0) : 0;
        const v1 = (active ? positionValue(pos, idx) : v0) + bonus;
        const daily: ReportDay[] = days.map((_, i) => {
          if (i < pos.first || i > pos.last || pos.shares == null || pos.entryPrice == null) return null;
          const before = i - 1 >= pos.first ? pos.eff[i - 1] : pos.entryPrice;
          const extra = i === lastIdx ? bonus : 0;
          return { ret: before > 0 ? (pos.eff[i] * pos.shares + extra) / (before * pos.shares) - 1 : 0, gain: pos.shares * (pos.eff[i] - before) + extra };
        });
        const was = prev?.items.find((x) => x.symbol === pos.symbol);
        lines.push({
          symbol: pos.symbol,
          weight: pos.weight,
          entryLocal,
          lastLocal,
          localRet: entryLocal && lastLocal ? lastLocal / entryLocal - 1 : null,
          fxRet: entryFx && nowFx && Math.abs(entryFx - 1) + Math.abs(nowFx - 1) > 0 ? nowFx / entryFx - 1 : null,
          ret: v0 > 0 ? v1 / v0 - 1 : 0,
          v0,
          v1,
          gain: v1 - v0,
          contribution: s.startValue > 0 ? (v1 - v0) / s.startValue : 0,
          isNew: !!prev && !was && !pos.boughtOn,
          weightBefore: was && was.weight !== pos.weight && !pos.boughtOn ? was.weight : null,
          boughtOn: pos.boughtOn,
          soldOn: pos.soldOn,
          cards: cardMarks(s.cards, pos.symbol),
          daily,
        });
      }
      // liquidità: interesse accreditato l'ultimo giorno della sessione
      if (days[lastIdx] === s.endDate) interest = cashInterest(cash, s.cashRatePct, s.sessionDays);
      const held = lines.filter((l, k) => positions[k].last >= lastIdx && positions[k].first <= lastIdx).reduce((t, l) => t + l.v1, 0);
      const rest = endValue - held - cash - interest;
      cardsEffect = Math.abs(rest) < EPS ? 0 : rest;
    }

    const daily = values.map((v, i) => {
      const before = i === 0 ? s.startValue : values[i - 1].value;
      return { date: v.date, value: v.value, ret: before > 0 ? v.value / before - 1 : 0, provisional: !!v.provisional };
    });
    const removed = prev && live ? prev.items.filter((x) => !s.items.some((i) => i.symbol === x.symbol)) : [];
    if (days.length)
      out.push({
        number: s.number,
        entryDate: s.entryDate,
        startDate: s.startDate,
        endDate: s.endDate,
        status: s.status,
        copied: s.copied,
        provisional: !!end?.provisional,
        days,
        startValue: s.startValue,
        endValue,
        ret,
        cum: growth - 1,
        lines,
        removed,
        cashPct,
        cashPctBefore: prev && live && prev.cashPct !== cashPct ? prev.cashPct : null,
        cash,
        interest,
        cardsEffect,
        daily,
      });
    prev = live ? { items: afterSwaps(s.items, s.cards.swaps), cashPct } : prev;
  }
  return out;
}
