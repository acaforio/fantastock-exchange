// «Prezzi senza vantaggio» (parametro della stagione `fairTiming`): regole pure, usate dal server e mostrate dal browser.
// Principio: ogni prezzo usato come base di un acquisto, di una vendita o dell'effetto di una carta si forma DOPO la decisione.
// - Ribilanciamento: i titoli di una Borsa si cambiano solo fino alla chiusura di quella Borsa nel giorno di scadenza.
// - Carte e opzioni: partono dalla prima chiusura della Borsa del titolo dopo la giocata e valgono dal giorno dopo.

import { nextTradingDay, prevTradingDay, type ClosedDays, type ISODate } from "./calendar";
import {
  EXCHANGE_NAMES,
  exchangeLabel,
  exchangeName,
  exchangeOf,
  firstFormedUsDay,
  nyseCloseInstant,
  priceFormedAt,
  priceSessionFor,
  sessionCloseInstant,
  suffixesOf,
} from "./exchanges";
import { toCents, type DraftItem, type LockedStock } from "./portfolio-rules";
import { translator } from "@/i18n/messages";
import { DEFAULT_LOCALE, LOCALE_INFO, type Locale } from "@/i18n/locales";
import { makeFormat } from "./format";

const dayFormats = new Map<Locale, Intl.DateTimeFormat>();

/** La regola in due frasi (Informativa, Guida, modulo del Master) */
export function fairTimingRule(locale: Locale = DEFAULT_LOCALE): string {
  return translator(locale, "fairTiming")("rule");
}

/** «lun 2/11» in ora italiana (in inglese «Mon 2/11») */
export function romeDay(at: Date, locale: Locale = DEFAULT_LOCALE): string {
  let fmt = dayFormats.get(locale);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(LOCALE_INFO[locale].intl, { weekday: "short", day: "numeric", month: "numeric", timeZone: "Europe/Rome" });
    dayFormats.set(locale, fmt);
  }
  const p = Object.fromEntries(fmt.formatToParts(at).map((x) => [x.type, x.value]));
  return `${p.weekday} ${Number(p.day)}/${Number(p.month)}`;
}

/** «lun 2/11 alle 07:30» (giorno e ora italiana di un blocco) */
export function romeDayAt(at: Date, locale: Locale = DEFAULT_LOCALE): string {
  return translator(locale, "fairTiming")("dayAt", { day: romeDay(at, locale), time: makeFormat(locale).fmtTimeRome(at) });
}

/** «alle 07:30» se è il giorno di scadenza, altrimenti «lun 2/11 alle 07:30»; `until`: «fino alle 07:30» */
function when(at: Date, deadline: Date, locale: Locale, mode: "at" | "until" | "bare" = "at"): string {
  const t = translator(locale, "fairTiming");
  const time = makeFormat(locale).fmtTimeRome(at);
  const day = romeDay(at, locale);
  const sameDay = romeDay(at) === romeDay(deadline);
  if (mode === "until") return sameDay ? t("untilAt", { time }) : t("untilDayAt", { day, time });
  if (mode === "bare") return sameDay ? time : t("dayAt", { day, time });
  return sameDay ? t("at", { time }) : t("dayAt", { day, time });
}

/** Scadenza vera del ribilanciamento: chiusura di Wall Street del giorno d'acquisto (13:00 New York nelle mezze sedute) */
export function fairDeadline(entryDate: ISODate): Date {
  return nyseCloseInstant(entryDate);
}

export type ExchangeLock = {
  mic: string;
  name: string;
  /** seduta della Borsa usata come prezzo d'acquisto (diversa da entryDate se quel giorno la Borsa è chiusa) */
  session: ISODate;
  /** da quando i titoli di questa Borsa non si toccano più */
  at: Date;
  locked: boolean;
};

/** Blocchi per Borsa dei titoli indicati. `unknown` = titoli di Borse senza calendario (in questa stagione non si usano) */
export function exchangeLocks(symbols: string[], entryDate: ISODate, now: Date): { locks: ExchangeLock[]; unknown: string[] } {
  const locks = new Map<string, ExchangeLock>();
  const unknown: string[] = [];
  for (const symbol of symbols) {
    const mic = exchangeOf(symbol);
    const at = mic ? priceFormedAt(mic, entryDate) : null;
    const session = mic ? priceSessionFor(mic, entryDate) : null;
    if (!mic || !at || !session) {
      unknown.push(symbol);
      continue;
    }
    if (!locks.has(mic)) locks.set(mic, { mic, name: exchangeName(mic), session, at, locked: now.getTime() >= at.getTime() });
  }
  return { locks: [...locks.values()].sort((a, b) => a.at.getTime() - b.at.getTime()), unknown };
}

export function unknownExchangeErrors(unknown: string[], locale: Locale = DEFAULT_LOCALE): string[] {
  const t = translator(locale, "fairTiming");
  return unknown.map((symbol) => t("unknown", { symbol }));
}

/**
 * Errori dei titoli bloccati: per ogni Borsa già chiusa i suoi titoli devono restare identici al riferimento
 * (stessi simboli, stessi pesi al centesimo). Riferimento = la bozza salvata, o il portafoglio che verrebbe copiato, o nessun titolo.
 */
export function frozenErrors(items: DraftItem[], reference: DraftItem[], locks: ExchangeLock[], deadline: Date, locale: Locale = DEFAULT_LOCALE): string[] {
  const tr = translator(locale, "fairTiming");
  const errors: string[] = [];
  const closed = locks.filter((l) => l.locked);
  for (const lock of closed) {
    const on = (i: DraftItem) => exchangeOf(i.symbol) === lock.mic;
    const before = reference.filter(on);
    const after = items.filter(on);
    const exchange = exchangeName(lock.mic, locale);
    const w = when(lock.at, deadline, locale);
    for (const old of before) {
      const now = after.find((i) => i.symbol === old.symbol);
      if (!now) errors.push(tr("cantRemove", { symbol: old.symbol, exchange, when: w }));
      else if (toCents(now.weight) !== toCents(old.weight)) errors.push(tr("weightFixed", { exchange, when: w, symbol: old.symbol, weight: old.weight }));
    }
    for (const added of after.filter((i) => !before.some((b) => b.symbol === i.symbol))) errors.push(tr("cantAdd", { symbol: added.symbol, exchange, when: w }));
  }
  if (errors.length) {
    const open = locks.filter((l) => !l.locked);
    if (open.length)
      errors.push(tr("stillOpen", { list: open.map((l) => tr("openItem", { exchange: exchangeName(l.mic, locale), until: when(l.at, deadline, locale, "until") })).join(", ") }));
  }
  return errors;
}

// ---------- orologio delle Borse (tabellone e Portafoglio) ----------

/** Borse mostrate nel tabellone della Dashboard (le altre nel Portafoglio, con «Mostra tutte le Borse») */
export const MAIN_EXCHANGES = new Set(["XASX", "XKRX", "XTKS", "XSHG", "XHKG", "XBOM", "XLON", "XMIL", "XETR", "XPAR", "XNYS"]);
/** Borse europee che chiudono insieme (17:30 italiane): nel tabellone diventano «Europa» */
const EUROPE = ["XMIL", "XPAR", "XETR", "XLON", "XAMS", "XMAD", "XSWX", "XBRU", "XLIS", "XFRA", "XWBO", "XSTO", "XHEL"];

export type ScheduleExchange = {
  mic: string;
  /** «Tokyo (.T)» */
  label: string;
  /** seduta usata come prezzo d'acquisto (diversa dal giorno di scadenza se quel giorno la Borsa è chiusa) */
  session: ISODate;
  /** «chiusa per festa il giorno della scadenza: conta la seduta di ven 13/11» */
  note: string | null;
};

export type ScheduleGroup = {
  /** istante del blocco (ISO): da qui i titoli di queste Borse non si toccano più */
  at: string;
  /** «Tokyo», «Europa», «Wall Street» */
  title: string;
  /** per il tabellone: «Tokyo (.T)», «Europa (.MI .PA .DE .L …)», «Wall Street (es. AAPL)» */
  short: string;
  /** ora italiana con il giorno: «lun 16/11 alle 07:30» */
  when: string;
  main: boolean;
  wallStreet: boolean;
  /** gruppo delle Borse europee che chiudono insieme («Europa») */
  europe: boolean;
  exchanges: ScheduleExchange[];
};

/**
 * Fino a quando si possono cambiare i titoli di ogni Borsa nel ribilanciamento con scadenza `entryDate`:
 * tutte le Borse di cui il gioco conosce gli orari, raggruppate per istante di blocco (in ordine di tempo).
 */
export function exchangeSchedule(entryDate: ISODate, locale: Locale = DEFAULT_LOCALE): ScheduleGroup[] {
  const tr = translator(locale, "fairTiming");
  const groups = new Map<number, ScheduleExchange[]>();
  for (const mic of Object.keys(EXCHANGE_NAMES)) {
    const at = priceFormedAt(mic, entryDate);
    const session = priceSessionFor(mic, entryDate);
    if (!at || !session) continue;
    const note = session === entryDate ? null : tr("scheduleNote", { day: romeDay(sessionCloseInstant(mic, session), locale) });
    const list = groups.get(at.getTime()) ?? [];
    list.push({ mic, label: exchangeLabel(mic, locale), session, note });
    groups.set(at.getTime(), list);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a - b)
    .map(([t, exchanges]) => {
      const at = new Date(t);
      const mics = exchanges.map((e) => e.mic);
      const wallStreet = mics.includes("XNYS");
      const european = EUROPE.filter((m) => mics.includes(m));
      // Wall Street in testa al suo gruppo, poi le principali, poi le altre
      exchanges.sort((a, b) => rank(a.mic) - rank(b.mic) || a.label.localeCompare(b.label, "it"));
      let title: string;
      let short: string;
      if (wallStreet) {
        title = "Wall Street";
        short = tr("wallStreetShort");
      } else if (european.length >= 3) {
        title = tr("europe");
        short = tr("europeShort", { list: european.slice(0, 4).map((m) => suffixesOf(m)[0]).join(" ") });
      } else {
        title = exchanges.map((e) => exchangeName(e.mic, locale)).join(" · ");
        short = exchanges.length <= 2 ? exchanges.map((e) => e.label).join(" · ") : tr("andOthers", { first: exchanges[0].label, count: exchanges.length - 1 });
      }
      return {
        at: at.toISOString(),
        title,
        short,
        when: romeDayAt(at, locale),
        main: mics.some((m) => MAIN_EXCHANGES.has(m)),
        wallStreet,
        europe: !wallStreet && european.length >= 3,
        exchanges,
      };
    });
}

function rank(mic: string): number {
  if (mic === "XNYS") return 0;
  return MAIN_EXCHANGES.has(mic) ? 1 : 2;
}

/** Testo per una Borsa chiusa nel giorno di scadenza: «conta la sua ultima seduta, lun 2/11» */
export function closedOnDeadlineNote(lock: ExchangeLock, entryDate: ISODate, deadline: Date, locale: Locale = DEFAULT_LOCALE): string | null {
  if (lock.session === entryDate) return null;
  return translator(locale, "fairTiming")("closedNote", { exchange: exchangeName(lock.mic, locale), when: when(lock.at, deadline, locale, "bare") });
}

// ---------- carte e opzioni ----------

/**
 * Giorno base di una carta giocata adesso sui titoli indicati: il più tardo tra i primi giorni USA il cui prezzo
 * si forma dopo la giocata. La carta vale dal giorno di Borsa successivo (`start`). null se una Borsa non ha calendario.
 */
export function fairCardStart(symbols: string[], at: Date, extra?: ClosedDays): { base: ISODate; start: ISODate } | null {
  let base: ISODate | null = null;
  for (const symbol of new Set(symbols)) {
    const mic = exchangeOf(symbol);
    const d = mic ? firstFormedUsDay(mic, at, extra) : null;
    if (!d) return null;
    if (!base || d > base) base = d;
  }
  return base ? { base, start: nextTradingDay(base, extra) } : null;
}

/**
 * Al più tardi una carta si gioca fino alla chiusura di Wall Street del penultimo giorno della sessione
 * (per i titoli di Borse che chiudono prima vale la loro chiusura: lo controlla il server titolo per titolo).
 */
export function fairLatestPlay(session: { endDate: ISODate }, extra?: ClosedDays): Date {
  return nyseCloseInstant(prevTradingDay(session.endDate, extra));
}

/** Da quando varrebbe adesso una carta su un titolo di Wall Street (per i testi generali) */
export function wallStreetCardStart(at: Date, extra?: ClosedDays): ISODate | null {
  const base = firstFormedUsDay("XNYS", at, extra);
  return base ? nextTradingDay(base, extra) : null;
}

/** Ultimo istante per giocare una carta su questi titoli e farla valere almeno l'ultimo giorno della sessione */
export function fairCardDeadline(symbols: string[], session: { endDate: ISODate }, extra?: ClosedDays): Date | null {
  const lastBase = prevTradingDay(session.endDate, extra);
  let min: Date | null = null;
  for (const symbol of new Set(symbols)) {
    const mic = exchangeOf(symbol);
    const at = mic ? priceFormedAt(mic, lastBase) : null;
    if (!at) return null;
    if (!min || at < min) min = at;
  }
  return min;
}

// ---------- Colpo di K. ----------

/**
 * Corregge una bozza che viola il Colpo di K.: riporta le azioni bloccate al peso minimo togliendo in proporzione
 * prima dai titoli ancora modificabili (non in `frozen`), poi dagli altri, senza scendere sotto l'1%.
 * Deterministico: così nessuno sceglie, dopo una chiusura, tra «correggo io» e «lascio scattare la copia».
 * null se non si può (azione bloccata assente dalla bozza o pesi insufficienti): resta la regola della copia.
 */
export function repairLocked(items: DraftItem[], locked: LockedStock[], frozen: ReadonlySet<string> = new Set()): DraftItem[] | null {
  const cents = new Map(items.map((i) => [i.symbol, toCents(i.weight)]));
  const lockedSet = new Set(locked.map((l) => l.symbol));
  let deficit = 0;
  for (const l of locked) {
    const w = cents.get(l.symbol);
    if (w == null) return null;
    const min = toCents(l.minWeight);
    if (w < min) {
      deficit += min - w;
      cents.set(l.symbol, min);
    }
  }
  if (deficit === 0) return items;
  for (const pass of [false, true]) {
    if (deficit === 0) break;
    const donors = items.filter((i) => !lockedSet.has(i.symbol) && frozen.has(i.symbol) === pass).map((i) => i.symbol);
    const room = donors.map((s) => Math.max(0, cents.get(s)! - 100));
    const total = room.reduce((a, b) => a + b, 0);
    if (total === 0) continue;
    const take = Math.min(deficit, total);
    // quote proporzionali in centesimi; il resto ai primi con spazio
    const parts = room.map((r) => Math.floor((take * r) / total));
    let rest = take - parts.reduce((a, b) => a + b, 0);
    for (let i = 0; rest > 0 && i < donors.length; i++) {
      if (parts[i] < room[i]) {
        parts[i]++;
        rest--;
      }
    }
    donors.forEach((s, i) => cents.set(s, cents.get(s)! - parts[i]));
    deficit -= take;
  }
  if (deficit > 0) return null;
  return items.map((i) => ({ symbol: i.symbol, weight: cents.get(i.symbol)! / 100 }));
}

/** Titoli la cui Borsa chiude prima della scadenza nel giorno d'acquisto (bloccati prima di Wall Street) */
export function lockedBeforeDeadline(symbols: string[], entryDate: ISODate): Set<string> {
  const deadline = nyseCloseInstant(entryDate).getTime();
  return new Set(
    symbols.filter((s) => {
      const mic = exchangeOf(s);
      const at = mic ? priceFormedAt(mic, entryDate) : null;
      return !at || at.getTime() < deadline;
    }),
  );
}

// ---------- difesa contro le chiusure impreviste (es. tifone a Hong Kong) ----------

export type SavedVersion = { savedAt: Date; items: DraftItem[] };

const sameItems = (a: DraftItem[], b: DraftItem[]) =>
  a.length === b.length && a.every((x) => b.some((y) => y.symbol === x.symbol && toCents(y.weight) === toCents(x.weight)));

/**
 * Se una Borsa non ha aperto nel giorno d'acquisto anche se il calendario lo prevedeva, il suo prezzo d'acquisto si è formato
 * PRIMA del blocco calcolato: i titoli di quella Borsa cambiati dopo la sua chiusura vera non valgono.
 * Si controlla solo quando i dati sono andati avanti (c'è già una riga di prezzo dopo il giorno d'acquisto), così un ritardo di Yahoo
 * non viene scambiato per una chiusura.
 * Risultato: null se va tutto bene; altrimenti le Borse coinvolte e la versione da usare (l'ultima registrata prima della chiusura vera,
 * o il riferimento `fallback` se non ce n'erano; null se non c'è nulla a cui tornare).
 */
export function realCloseCheck(
  draft: DraftItem[],
  versions: SavedVersion[],
  fallback: DraftItem[],
  entryDate: ISODate,
  rowDates: (symbol: string) => ISODate[],
): { mics: string[]; items: DraftItem[] | null } | null {
  if (!versions.length) return null;
  const sorted = [...versions].sort((a, b) => a.savedAt.getTime() - b.savedAt.getTime());
  const symbols = [...new Set([...draft, ...sorted.flatMap((v) => v.items)].map((i) => i.symbol))];
  const byMic = new Map<string, string[]>();
  for (const s of symbols) {
    const mic = exchangeOf(s);
    if (mic) byMic.set(mic, [...(byMic.get(mic) ?? []), s]);
  }
  const violated: { mic: string; at: Date }[] = [];
  for (const [mic, syms] of byMic) {
    const expected = priceSessionFor(mic, entryDate);
    const dates = syms.flatMap(rowDates);
    if (!expected || !dates.some((d) => d > entryDate)) continue; // dati non ancora andati avanti
    const actual = dates.filter((d) => d <= entryDate).sort().at(-1);
    if (!actual || actual >= expected) continue;
    const at = new Date(Math.min(sessionCloseInstant(mic, actual).getTime(), nyseCloseInstant(entryDate).getTime()));
    const on = (i: DraftItem) => exchangeOf(i.symbol) === mic;
    const before = sorted.filter((v) => v.savedAt.getTime() < at.getTime()).at(-1)?.items ?? fallback;
    if (!sameItems(draft.filter(on), before.filter(on))) violated.push({ mic, at });
  }
  if (!violated.length) return null;
  const first = Math.min(...violated.map((v) => v.at.getTime()));
  const back = sorted.filter((v) => v.savedAt.getTime() < first).at(-1)?.items ?? (fallback.length ? fallback : null);
  return { mics: violated.map((v) => v.mic), items: back };
}
