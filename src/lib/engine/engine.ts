// MOTORE SERALE
// Elabora, uno dopo l'altro, tutti i giorni di Borsa non ancora elaborati fino all'ultimo giorno concluso.
// Se una sera non parte, la volta successiva scarica lo storico mancante e recupera i giorni saltati
// nell'ordine giusto (acquisti, valori, chiusure di sessione, reward, carte).
import { and, asc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { schema, type DB } from "@/db";
import {
  addDays,
  isTradingDay,
  marketCloseInstant,
  nextTradingDay,
  nyParts,
  prevTradingDay,
  tradingDaysBetween,
  type ClosedDays,
} from "../calendar";
import {
  assignCards,
  buyHoldings,
  computeSessionValues,
  dailyAwards,
  makePriceLookup,
  paidPlaces,
  penaltyValues,
  rankSession,
  rankStocks,
  type DayValue,
  type Holding,
  type PriceAt,
  type PriceRow,
} from "../scoring";
import type { FetchHistory } from "./history";
import { AWARD_CARDS, MAX_CARDS_IN_HAND, type AwardCard } from "../cards-catalog";
import { italianText, newsRow, tx, type StoredText, type TextValue } from "../notice-text";
import { cardOptions, cardsTouching, composeAfterSwaps, type OptionRefs } from "../card-effects";
import { lockedErrors } from "../portfolio-rules";
import { translator } from "../../i18n/messages";
import { asTr } from "../../i18n/tr";
import { lockedBeforeDeadline, realCloseCheck, repairLocked } from "../fair-timing";
import { covers, exchangeOf, isSession } from "../exchanges";
import { SPIKE_LOOKBACK_DAYS } from "../spikes";
import { awardRobinHoods, spikeCardsOn, syncSpikes } from "./spikes";
import { benchmarkSymbols, lockBenchmarks, recomputeBenchmarks } from "./benchmarks";
import { baseEntryPrice, convertPriceAt, storedEntry, toBaseHolding } from "../fx";
import { currencyMap, fxContextFrom, fxSymbolsOf } from "./fx-context";
import { awardOptionCards, optionCardsOn } from "./options";
import { notify, seasonLink } from "../messages";
import { announceArenaWinner, arenaKickoff } from "./arena";

type Season = typeof schema.seasons.$inferSelect;
type Session = typeof schema.sessions.$inferSelect;

export type EngineOptions = {
  db: DB;
  now: Date;
  fetchHistory: FetchHistory;
  extra?: ClosedDays; // chiusure straordinarie
  log?: (msg: string) => void;
  // Chiusura di sessione: se Yahoo non ha ancora i prezzi dell'ultimo giorno per tutti i titoli,
  // si rimanda fino a queste ore dopo la chiusura di Wall Street (0 = non si aspetta: prove e macchina del tempo)
  closeWaitHours?: number;
};

export type EngineReport = {
  ok: boolean;
  message: string; // in italiano, come sempre (registri e GitHub Actions)
  text?: StoredText; // la stessa frase come chiave + valori: il pannello del Master la mostra nella sua lingua
  processedDays: string[];
  lockedSessions: number[];
  closedSessions: number[];
  priceRows: number;
  priceErrors: string[];
  seasons?: SeasonRun[]; // solo con più stagioni aperte: il resoconto di ognuna
};

export type SeasonRun = Omit<EngineReport, "seasons"> & { seasonId: number; name: string };

const ENGINE_STATE = "engine_state"; // { seasonId, lastDay }: chiave unica delle versioni con una sola stagione
const engineStateKey = (seasonId: number) => `${ENGINE_STATE}:${seasonId}`; // una per stagione
const ENGINE_LOCK = "engine_lock"; // istante ISO dell'esecuzione in corso
const ENGINE_LAST_RUN = "engine_last_run";
export const PRICE_MARGIN_DAYS = 10; // margine per avere sempre una chiusura precedente
const SETTLE_MINUTES = 16 * 60 + 20; // dati della giornata considerati definitivi dalle 16:20 di New York

/** Ultimo giorno di Borsa concluso rispetto a `now` */
export function lastCompletedTradingDay(now: Date, extra?: ClosedDays): string {
  const { date, minutes } = nyParts(now);
  if (isTradingDay(date, extra) && minutes >= SETTLE_MINUTES) return date;
  return prevTradingDay(date, extra);
}

export async function getSetting<T>(db: DB, key: string): Promise<T | null> {
  const [row] = await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, key));
  return row ? (row.value as T) : null;
}

export async function setSetting(db: DB, key: string, value: unknown) {
  if (value === null) {
    await db.delete(schema.appSettings).where(eq(schema.appSettings.key, key));
    return;
  }
  await db
    .insert(schema.appSettings)
    .values({ key, value })
    .onConflictDoUpdate({ target: schema.appSettings.key, set: { value } });
}

/** Notizia del floor: meglio una frase del dizionario (`tx("news.…", {…})`), che ognuno legge nella sua lingua */
export async function addEvent(db: DB, seasonId: number, type: string, message: string | StoredText) {
  await db.insert(schema.events).values(newsRow(seasonId, type, message));
}

export const pct = (v: number) => `${v >= 0 ? "+" : ""}${(v * 100).toLocaleString("it-IT", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}%`;

export async function runEngine(opts: EngineOptions): Promise<EngineReport> {
  const { db, now } = opts;
  const log = opts.log ?? (() => {});
  const report: EngineReport = { ok: true, message: "", processedDays: [], lockedSessions: [], closedSessions: [], priceRows: 0, priceErrors: [] };

  // Una sola esecuzione alla volta (es. pulsante del Master e GitHub Actions insieme)
  const lock = await getSetting<string>(db, ENGINE_LOCK);
  if (lock && Date.now() - Date.parse(lock) < 10 * 60_000) {
    return { ...report, ok: false, ...say(tx("engineLog.busy")) };
  }
  await setSetting(db, ENGINE_LOCK, new Date().toISOString());

  try {
    // tutte le stagioni aperte (anche in parallelo), una dopo l'altra: ognuna con i suoi giorni, prezzi e risultati
    const open = await db
      .select()
      .from(schema.seasons)
      .where(inArray(schema.seasons.status, ["scheduled", "active"]))
      .orderBy(asc(schema.seasons.id));
    if (!open.length) {
      Object.assign(report, say(tx("engineLog.noSeason")));
      return report;
    }
    const parts: SeasonRun[] = [];
    // ogni titolo si chiede a Yahoo una volta sola per esecuzione, anche se è in più stagioni
    const fetched: Downloaded = new Map();
    for (const season of open) {
      if (open.length > 1) log(`— Stagione «${season.name}»`);
      const part = emptyReport();
      // un errore in una stagione non ferma le altre (ma l'esecuzione risulta comunque in errore)
      try {
        await runSeason(db, season, opts, part, log, fetched);
      } catch (err) {
        part.ok = false;
        Object.assign(part, say(tx("engineLog.error", { msg: (err as Error).message })));
        log(part.message);
      }
      parts.push({ seasonId: season.id, name: season.name, ...part });
    }
    mergeReports(report, parts);
    return report;
  } catch (err) {
    report.ok = false;
    Object.assign(report, say(tx("engineLog.error", { msg: (err as Error).message })));
    log(report.message);
    return report;
  } finally {
    await setSetting(db, ENGINE_LOCK, null);
    await setSetting(db, ENGINE_LAST_RUN, { at: new Date().toISOString(), simulatedNow: now.toISOString(), ...report });
  }
}

/** Messaggio del resoconto: testo italiano di sempre + chiave per le altre lingue */
const say = (text: StoredText) => ({ message: italianText(text), text });

const emptyReport = (): EngineReport => ({ ok: true, message: "", processedDays: [], lockedSessions: [], closedSessions: [], priceRows: 0, priceErrors: [] });

/** Con una sola stagione aperta il resoconto è quello della stagione, esattamente come prima; con più stagioni si mettono insieme */
function mergeReports(report: EngineReport, parts: SeasonRun[]) {
  if (parts.length === 1) {
    const only: EngineReport = { ...parts[0] };
    delete (only as Partial<SeasonRun>).seasonId;
    delete (only as Partial<SeasonRun>).name;
    Object.assign(report, only);
    return;
  }
  report.ok = parts.every((p) => p.ok);
  Object.assign(
    report,
    say(tx("engineLog.parts", { list: { join: parts.map((p) => ({ k: "engineLog.part", p: { name: p.name, msg: p.text ? { k: p.text.key, p: p.text.params } : p.message } })) } })),
  );
  report.processedDays = [...new Set(parts.flatMap((p) => p.processedDays))].sort();
  report.lockedSessions = parts.flatMap((p) => p.lockedSessions);
  report.closedSessions = parts.flatMap((p) => p.closedSessions);
  report.priceRows = parts.reduce((s, p) => s + p.priceRows, 0);
  report.priceErrors = parts.flatMap((p) => p.priceErrors.map((e) => `«${p.name}»: ${e}`));
  report.seasons = parts;
}

/** Il lavoro del motore su una stagione: identico per ogni stagione aperta */
async function runSeason(db: DB, season: Season, opts: EngineOptions, report: EngineReport, log: (m: string) => void, fetched: Downloaded) {
  const { now, extra } = opts;
  const sessions = await db.select().from(schema.sessions).where(eq(schema.sessions.seasonId, season.id)).orderBy(asc(schema.sessions.number));
  const last = sessions.at(-1)!;

  const lastDay = await readEngineState(db, season.id);
  const target = lastCompletedTradingDay(now, extra);
  const firstDay = sessions[0].entryDate;
  const start = lastDay ? nextTradingDay(lastDay, extra) : firstDay;
  const end = target < last.endDate ? target : last.endDate;
  let days = start <= end ? tradingDaysBetween(start, end, extra) : [];

  // Anche senza giorni nuovi si riscaricano i prezzi e si ricalcola la sessione in gara:
  // così si correggono le chiusure che Yahoo non aveva ancora pubblicato all'esecuzione precedente.
  const inPlay = lastDay ? sessions.find((s) => s.status === "active" && s.entryDate <= lastDay && lastDay <= s.endDate) : undefined;
  if (!days.length && !inPlay) {
    Object.assign(report, say(tx(target < firstDay ? "engineLog.notStarted" : "engineLog.noNewDays")));
    return;
  }
  if (days.length) log(`Giorni da elaborare: ${days[0]} → ${days.at(-1)} (${days.length})`);
  const rangeStart = days[0] ?? lastDay!;
  const rangeEnd = days.at(-1) ?? lastDay!;

  // 1. Prezzi: storico di tutti i titoli coinvolti, dal più vecchio giorno che serve fino all'ultimo
  const involved = sessions.filter((s) => s.entryDate <= rangeEnd && s.endDate >= rangeStart);
  const involvedIds = involved.map((s) => s.id);
  const prevIds = sessions.filter((s) => involved.some((x) => x.number === s.number + 1)).map((s) => s.id);
  // (+ i titoli dei benchmark della stagione: fuori gara, scaricati insieme a quelli dei giocatori)
  const benchSyms = await benchmarkStep(report, log, "titoli", () => benchmarkSymbols(db, season, { withPrevious: true }));
  const symbols = [...new Set([...(await symbolsOf(db, [...new Set([...involvedIds, ...prevIds])])), ...(benchSyms ?? [])])].sort();
  const earliestEntry = involved.reduce((m, s) => (s.entryDate < m ? s.entryDate : m), rangeEnd);
  // con le carte degli scatti o delle opzioni serve anche lo storico dei 3 mesi prima (deviazione standard dei rendimenti)
  const priceFrom = addDays(earliestEntry, -(spikeCardsOn(season) || optionCardsOn(season) ? SPIKE_LOOKBACK_DAYS : PRICE_MARGIN_DAYS));
  // effetto cambio: anche i fixing dei cambi delle valute dei titoli (e della valuta base), scaricati come i prezzi
  const fxSyms = await fxSymbolsOf(db, season, symbols);
  await syncPrices(db, [...symbols, ...fxSyms], priceFrom, rangeEnd, opts.fetchHistory, report, log, fetched);
  const priceRows = await loadPriceRows(db, [...symbols, ...fxSyms], priceFrom, rangeEnd);
  // prezzi locali (scatti, chiusure vere delle Borse) e prezzi nella valuta base (tutto il resto); senza effetto cambio coincidono
  const localAt = makePriceLookup(priceRows);
  const priceAt = convertPriceAt(localAt, fxContextFrom(season, await currencyMap(db, symbols), priceRows));
  const quoted = new Set(priceRows.map((r) => `${r.symbol}|${r.date}`));
  // titoli di una Borsa estera chiusa per festa quel giorno (calendario delle Borse): nessun prezzo da aspettare, vale l'ultima chiusura
  // (il 3/11/2026, festa in Giappone, la chiusura di una sessione è rimasta in attesa di un titolo di Tokyo per 12 ore)
  const closedAbroad = (sym: string, day: string) => {
    const mic = exchangeOf(sym);
    return !!mic && mic !== "XNYS" && covers(mic, day) && !isSession(mic, day);
  };
  const missingOn = async (sessionId: number, day: string) =>
    (await symbolsOf(db, [sessionId])).filter((sym) => !quoted.has(`${sym}|${day}`) && !closedAbroad(sym, day));

  // Una sessione si chiude (premi e carte diventano definitivi) solo con i prezzi dell'ultimo giorno per tutti i titoli,
  // oppure, se ne mancano ancora, passate `closeWaitHours` ore dalla chiusura (un titolo estero può essere fermo per festa).
  const waitHours = opts.closeWaitHours ?? 0;
  for (let i = 0; i < days.length && waitHours > 0; i++) {
    const closing = sessions.find((s) => s.endDate === days[i] && s.status === "active");
    if (!closing) continue;
    const missing = await missingOn(closing.id, days[i]);
    if (!missing.length) continue;
    if (now.getTime() < marketCloseInstant(days[i]).getTime() + waitHours * 3_600_000) {
      log(`Chiusura della sessione ${closing.number} rimandata: Yahoo non ha ancora i prezzi del ${days[i]} per ${missing.join(", ")}`);
      report.priceErrors.push(`Chiusura della sessione ${closing.number} rimandata, prezzi mancanti: ${missing.join(", ")}`);
      days = days.slice(0, i);
      break;
    }
    log(`Sessione ${closing.number}: prezzi del ${days[i]} ancora mancanti per ${missing.join(", ")} (vale l'ultima chiusura disponibile)`);
  }

  // 2. Giorno per giorno, nell'ordine: chiusura della sessione in corso → acquisto della successiva
  for (const day of days) {
    // i valori si ricalcolano sempre da capo: basta farlo a fine sessione (serve per chiuderla) e alla fine (punto 3)
    const closing = sessions.find((s) => s.endDate === day && s.status === "active");
    if (closing) {
      await recomputeSession(db, season, closing, day, priceAt, extra);
      await syncSpikes(db, season, sessions, closing, day, priceRows, localAt, extra);
      await closeSession(db, season, sessions, closing, priceAt, extra);
      closing.status = "closed";
      report.closedSessions.push(closing.number);
    }

    const locking = sessions.find((s) => s.entryDate === day && s.status === "upcoming");
    if (locking) {
      // Take Profit Arena: alla 1ª scadenza i clan sotto il quorum restano fuori; senza almeno 2 clan l'Arena non parte
      if (locking.number === 1 && season.mode === "arena" && !(await arenaKickoff(db, season, marketCloseInstant(day)))) {
        Object.assign(report, say(tx("engineLog.arenaNoQuorum", { name: season.name })));
        log(report.message);
        return;
      }
      await lockSession(db, season, sessions, locking, day, priceAt);
      locking.status = "active";
      // benchmark: comprati con la 1ª sessione e poi una tappa per sessione (il Factor Team può anche ribilanciare)
      await benchmarkStep(report, log, "acquisto", () => lockBenchmarks(db, season, sessions, locking, day, priceAt, extra));
      // opzioni (Airbag e Autostop) dopo l'acquisto: un errore si registra ma non ferma il motore (la sessione è già comprata)
      try {
        await awardOptionCards(db, season, sessions, locking, day, priceAt, extra);
      } catch (err) {
        const msg = `Opzioni della sessione ${locking.number}: ${(err as Error).message}`;
        report.priceErrors.push(msg);
        log(msg);
      }
      report.lockedSessions.push(locking.number);
    }

    await writeEngineState(db, season.id, day);
    report.processedDays.push(day);
  }

  // la foto provvisoria è superata dai valori ufficiali: via la sua notizia (solo in questa stagione)
  if (report.processedDays.length) await db.delete(schema.events).where(and(eq(schema.events.type, "live"), eq(schema.events.seasonId, season.id)));

  // 3. Sessione in gara: prezzi d'acquisto allineati e valori ricalcolati fino all'ultimo giorno elaborato
  const upTo = report.processedDays.at(-1) ?? lastDay;
  const active = upTo ? sessions.find((s) => s.status === "active" && s.entryDate <= upTo && upTo <= s.endDate) : undefined;
  if (active && upTo) {
    if (upTo >= active.startDate) await enforceRealCloses(db, season, sessions, active, priceRows, priceAt);
    await recomputeSession(db, season, active, upTo, priceAt, extra);
    await syncSpikes(db, season, sessions, active, upTo, priceRows, localAt, extra);
    const missing = upTo >= active.startDate ? await missingOn(active.id, upTo) : [];
    if (missing.length) log(`Prezzi del ${upTo} non ancora pubblicati da Yahoo per: ${missing.join(", ")} (vale l'ultima chiusura; la prossima esecuzione ricontrolla)`);
  }
  if (upTo) await benchmarkStep(report, log, "valori", () => recomputeBenchmarks(db, season, sessions, upTo, extra));

  Object.assign(
    report,
    say(
      days.length
        ? tx("engineLog.processed", { n: days.length, from: days[0], to: days.at(-1)! })
        : start <= end
          ? tx("engineLog.waitPrices")
          : tx("engineLog.rechecked", { day: upTo ?? "" }),
    ),
  );
}

/** I benchmark sono fuori gara: un loro errore si registra ma non ferma mai il motore dei giocatori */
async function benchmarkStep<T>(report: EngineReport, log: (m: string) => void, what: string, fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch (err) {
    const msg = `Benchmark (${what}): ${(err as Error).message}`;
    report.priceErrors.push(msg);
    log(msg);
    return null;
  }
}

// ---------------------------------------------------------------- prezzi

export async function symbolsOf(db: DB, sessionIds: number[]): Promise<string[]> {
  if (!sessionIds.length) return [];
  const [rows, swaps] = await Promise.all([
    db
      .selectDistinct({ symbol: schema.portfolioItems.symbol })
      .from(schema.portfolioItems)
      .innerJoin(schema.portfolios, eq(schema.portfolios.id, schema.portfolioItems.portfolioId))
      .where(inArray(schema.portfolios.sessionId, sessionIds)),
    // titoli comprati durante la sessione con il Mercato di riparazione
    db
      .selectDistinct({ symbol: schema.powerCards.swapSymbol })
      .from(schema.powerCards)
      .where(and(inArray(schema.powerCards.usableSessionId, sessionIds), eq(schema.powerCards.type, "mercato"), eq(schema.powerCards.status, "used"))),
  ]);
  return [...new Set([...rows.map((r) => r.symbol), ...swaps.flatMap((r) => (r.symbol ? [r.symbol] : []))])].sort();
}

const DOWNLOAD_PARALLEL = 6; // titoli scaricati insieme (online il motore ha al massimo 5 minuti)

/**
 * Scarica da Yahoo lo storico di ogni titolo per tutto il periodo che serve (una sola richiesta per titolo).
 * Si riscarica sempre tutto: così i giorni che Yahoo non aveva ancora pubblicato (o ha corretto, es. dopo uno split) si sistemano da soli.
 * I prezzi inseriti a mano dal Master non vengono mai sovrascritti.
 */
async function syncPrices(
  db: DB,
  symbols: string[],
  from: string,
  to: string,
  fetchHistory: FetchHistory,
  report: EngineReport,
  log: (m: string) => void,
  fetched: Downloaded,
) {
  // un titolo già scaricato in questa esecuzione per un periodo che copre quello che serve (stagioni in parallelo con titoli in comune)
  // non si richiede di nuovo a Yahoo: i suoi prezzi sono già nel database
  const queue = symbols.filter((symbol) => {
    const done = fetched.get(symbol);
    if (done && done.from <= from && done.to >= to) {
      log(`${symbol}: già scaricato in questa esecuzione (${done.from} → ${done.to})`);
      return false;
    }
    return true;
  });
  const worker = async () => {
    for (let symbol = queue.shift(); symbol; symbol = queue.shift()) {
      // se era già stato scaricato per un periodo più corto, si scarica il periodo unito (una richiesta sola)
      const done = fetched.get(symbol);
      const start = done && done.from < from ? done.from : from;
      const end = done && done.to > to ? done.to : to;
      try {
        const rows = await withRetry(() => fetchHistory(symbol, start, end));
        if (rows.length) await savePrices(db, rows);
        fetched.set(symbol, { from: start, to: end });
        report.priceRows += rows.length;
        log(`${symbol}: ${rows.length} chiusure (${start} → ${end})`);
      } catch (err) {
        report.priceErrors.push(`${symbol}: ${(err as Error).message}`);
        log(`${symbol}: ERRORE ${(err as Error).message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(DOWNLOAD_PARALLEL, queue.length) }, worker));
}

/** Titoli scaricati in questa esecuzione del motore e periodo coperto (vale per tutte le stagioni aperte) */
type Downloaded = Map<string, { from: string; to: string }>;

/** Salva prezzi scaricati (senza toccare quelli inseriti a mano dal Master) */
export async function savePrices(db: DB, rows: PriceRow[]) {
  await db
    .insert(schema.prices)
    .values(rows.map((r) => ({ symbol: r.symbol, date: r.date, close: r.close, source: r.source ?? "yahoo" })))
    .onConflictDoUpdate({
      target: [schema.prices.symbol, schema.prices.date],
      set: { close: sqlExcluded("close"), source: sqlExcluded("source") },
      setWhere: sql`${schema.prices.source} <> 'manual'`,
    });
}

const sqlExcluded = (col: string) => sql.raw(`excluded."${col}"`);

export async function withRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }
  throw lastErr;
}

export async function loadPriceRows(db: DB, symbols: string[], from: string, to: string) {
  if (!symbols.length) return [];
  return db
    .select()
    .from(schema.prices)
    .where(and(inArray(schema.prices.symbol, symbols), gte(schema.prices.date, from), lte(schema.prices.date, to)));
}

// ---------------------------------------------------------------- acquisto (inizio sessione)

type PortfolioRow = typeof schema.portfolios.$inferSelect;
type ItemRow = typeof schema.portfolioItems.$inferSelect;

async function portfoliosWithItems(db: DB, sessionId: number): Promise<(PortfolioRow & { items: ItemRow[] })[]> {
  const ps = await db.select().from(schema.portfolios).where(eq(schema.portfolios.sessionId, sessionId));
  if (!ps.length) return [];
  const items = await db
    .select()
    .from(schema.portfolioItems)
    .where(
      inArray(
        schema.portfolioItems.portfolioId,
        ps.map((p) => p.id),
      ),
    );
  return ps.map((p) => ({ ...p, items: items.filter((i) => i.portfolioId === p.id) }));
}

/**
 * Alla chiusura del giorno di ingresso: le bozze diventano portafogli in gara (acquisto ai prezzi di chiusura).
 * Chi non ha consegnato: copia del portafoglio precedente, oppure penalità (1ª sessione o nulla da copiare).
 */
async function lockSession(db: DB, season: Season, sessions: Session[], session: Session, day: string, priceAt: PriceAt) {
  const prev = sessions.find((s) => s.number === session.number - 1) ?? null;
  const drafts = await portfoliosWithItems(db, session.id);
  const prevPortfolios = prev ? await portfoliosWithItems(db, prev.id) : [];
  const prevResults = prev ? await db.select().from(schema.sessionResults).where(eq(schema.sessionResults.sessionId, prev.id)) : [];
  const prevSwaps = prev
    ? await db
        .select()
        .from(schema.powerCards)
        .where(and(eq(schema.powerCards.usableSessionId, prev.id), eq(schema.powerCards.type, "mercato"), eq(schema.powerCards.status, "used")))
    : [];
  const capitalOf = (userId: number) => prevResults.find((r) => r.userId === userId)?.endValue ?? season.initialCapital;
  // Colpo di K.: azioni da tenere (con peso non inferiore a quello della sessione precedente)
  const colpi = await db
    .select()
    .from(schema.powerCards)
    .where(and(eq(schema.powerCards.usableSessionId, session.id), eq(schema.powerCards.type, "colpo"), eq(schema.powerCards.status, "available")));
  const lockedOf = (userId: number) => {
    const previous = prevPortfolios.find((p) => p.userId === userId);
    const items = previous ? composeAfterSwaps(previous.items, prevSwaps.filter((c) => c.userId === userId)) : [];
    return colpi
      .filter((c) => c.userId === userId && c.targetSymbol)
      .map((c) => ({ symbol: c.targetSymbol!, minWeight: items.find((i) => i.symbol === c.targetSymbol)?.weight ?? 1 }));
  };
  const broken: string[] = [];
  const repaired: string[] = [];

  const users = await db.select().from(schema.users);
  // fuori dalla gara: account bloccati e il Master (organizza, non gioca)
  const excluded = new Set(users.filter((u) => u.blocked || u.role === "master").map((u) => u.id));
  const closeAt = marketCloseInstant(day);

  // Partecipanti: chi ha consegnato, chi era in gara nella sessione precedente,
  // e alla 1ª sessione tutti gli iscritti prima della scadenza.
  const participants = new Set<number>([...drafts.map((d) => d.userId), ...prevPortfolios.map((p) => p.userId)]);
  if (season.enrollment) {
    // stagione con iscrizione: giocano solo gli iscritti prima della scadenza (anche quelli entrati dopo la 1ª sessione:
    // senza bozza e senza nulla da copiare prendono la penalità, come ogni giocatore che non consegna)
    const entries = await db.select().from(schema.seasonEntries).where(eq(schema.seasonEntries.seasonId, season.id));
    const enrolled = new Set(entries.filter((e) => e.joinedAt <= closeAt).map((e) => e.userId));
    enrolled.forEach((id) => participants.add(id));
    const racedBefore = (id: number) => prevPortfolios.some((p) => p.userId === id && p.status !== "draft");
    for (const id of participants) if (!enrolled.has(id) && !racedBefore(id)) participants.delete(id);
  } else if (session.number === 1) users.filter((u) => u.createdAt <= closeAt).forEach((u) => participants.add(u.id));

  const penalties: string[] = [];
  const penaltyIds: number[] = [];
  const copiedIds: number[] = [];
  let live = 0;
  for (const userId of participants) {
    if (excluded.has(userId)) continue;
    const capital = capitalOf(userId);
    let draft = drafts.find((d) => d.userId === userId && d.items.length > 0);
    // bozza che toglie (o alleggerisce) un'azione bloccata dal Colpo di K.: non vale, si copia il portafoglio precedente
    if (draft && lockedErrors(draft.items, lockedOf(userId), asTr(translator("it", "portfolioRules"))).length) {
      // «Prezzi senza vantaggio»: invece della copia, correzione automatica (prima dai titoli di Wall Street, ancora modificabili fino alla scadenza)
      const fixed = season.fairTiming ? repairLocked(draft.items, lockedOf(userId), lockedBeforeDeadline(draft.items.map((i) => i.symbol), day)) : null;
      if (fixed && draft) {
        for (const item of draft.items) {
          item.weight = fixed.find((f) => f.symbol === item.symbol)!.weight;
          await db.update(schema.portfolioItems).set({ weight: item.weight }).where(eq(schema.portfolioItems.id, item.id));
        }
        await db.insert(schema.portfolioVersions).values({ sessionId: session.id, userId, savedAt: closeAt, name: draft.name, items: fixed, origin: "repaired" });
        repaired.push(users.find((u) => u.id === userId)?.nickname ?? `#${userId}`);
      } else {
        broken.push(users.find((u) => u.id === userId)?.nickname ?? `#${userId}`);
        draft = undefined;
      }
    }
    const previous = prevPortfolios.find((p) => p.userId === userId && p.status === "live" && p.items.length > 0);
    const nickname = users.find((u) => u.id === userId)?.nickname ?? `#${userId}`;

    if (draft) {
      const holdings = buyHoldings(capital, draft.items, priceAt, day);
      await db
        .update(schema.portfolios)
        .set({ status: "live", origin: "submitted", startValue: capital, lockedAt: new Date() })
        .where(eq(schema.portfolios.id, draft.id));
      for (const item of draft.items) {
        const h = holdings.find((x) => x.symbol === item.symbol)!;
        await db.update(schema.portfolioItems).set({ ...storedEntry(priceAt, h.symbol, day, h.entryPrice), shares: h.shares }).where(eq(schema.portfolioItems.id, item.id));
      }
      live++;
      continue;
    }

    // nessuna consegna: si elimina un'eventuale bozza vuota e si decide tra copia e penalità
    await db.delete(schema.portfolios).where(and(eq(schema.portfolios.sessionId, session.id), eq(schema.portfolios.userId, userId)));
    if (previous && session.number > 1) {
      // copia della composizione di fine sessione: con il titolo comprato al posto di quello venduto col Mercato
      const holdings = buyHoldings(capital, composeAfterSwaps(previous.items, prevSwaps.filter((c) => c.userId === userId)), priceAt, day);
      const [p] = await db
        .insert(schema.portfolios)
        .values({ sessionId: session.id, userId, name: previous.name, status: "live", origin: "copied", startValue: capital, lockedAt: new Date() })
        .returning({ id: schema.portfolios.id });
      await db
        .insert(schema.portfolioItems)
        .values(holdings.map((h) => ({ portfolioId: p.id, symbol: h.symbol, weight: h.weight, ...storedEntry(priceAt, h.symbol, day, h.entryPrice), shares: h.shares })));
      live++;
      copiedIds.push(userId);
    } else {
      await db.insert(schema.portfolios).values({
        sessionId: session.id,
        userId,
        name: "Nessun portafoglio",
        status: "penalty",
        origin: "penalty",
        startValue: capital,
        lockedAt: new Date(),
      });
      penalties.push(nickname);
      penaltyIds.push(userId);
    }
  }

  if (colpi.length) {
    await db
      .update(schema.powerCards)
      .set({ status: "used", usedAt: new Date() })
      .where(
        inArray(
          schema.powerCards.id,
          colpi.map((c) => c.id),
        ),
      );
  }
  await db.update(schema.sessions).set({ status: "active" }).where(eq(schema.sessions.id, session.id));
  await db.update(schema.seasons).set({ status: "active" }).where(eq(schema.seasons.id, season.id));
  await addEvent(db, season.id, "lock", tx("news.lock", { n: session.number, live }));
  // messaggi personali (mai bloccanti): copia del portafoglio precedente o penalità
  await notify(db, copiedIds, {
    kind: "portafoglio",
    seasonId: season.id,
    text: tx("notices.copied", { season: season.name, n: session.number }),
    link: seasonLink(season.id, "/portafoglio"),
  });
  await notify(db, penaltyIds, {
    kind: "portafoglio",
    seasonId: season.id,
    text: tx("notices.penalty", { season: season.name, n: session.number, pct: { num: season.missingPenaltyPct } }),
    link: seasonLink(season.id, "/portafoglio"),
  });
  if (repaired.length) {
    await addEvent(db, season.id, "penalty", tx("news.colpoRepaired", { list: repaired.join(", ") }));
  }
  if (broken.length) {
    await addEvent(db, season.id, "penalty", tx("news.colpoBroken", { list: broken.join(", ") }));
  }
  if (penalties.length) {
    await addEvent(db, season.id, "penalty", tx("news.missing", { n: session.number, pct: { num: season.missingPenaltyPct }, list: penalties.join(", ") }));
  }
}

// ---------------------------------------------------------------- valori giornalieri

/** Titoli pronti per i calcoli: prezzo d'acquisto nella valuta base (con l'effetto cambio) */
function toHoldings(items: ItemRow[]): Holding[] {
  return items.map(toBaseHolding);
}

/**
 * Valori giornalieri di tutti i portafogli di una sessione fino a `upTo`, con l'effetto delle carte usate.
 * Per la contabilità calcola anche l'effetto di ogni singola carta (valore con tutte le carte − valore senza quella carta).
 */
export async function sessionValues(db: DB, season: Season, session: Session, upTo: string, priceAt: PriceAt, extra?: ClosedDays) {
  const until = upTo < session.endDate ? upTo : session.endDate;
  const days = until >= session.startDate ? tradingDaysBetween(session.startDate, until, extra) : [];
  // liquidità remunerata: interesse sui giorni di gara dell'intera sessione, accreditato l'ultimo giorno
  const cash = season.cashMaxPct > 0 ? { ratePct: season.cashRatePct, sessionDays: tradingDaysBetween(session.startDate, session.endDate, extra).length, on: session.endDate } : undefined;
  const portfolios = (await portfoliosWithItems(db, session.id)).filter((p) => p.status === "live" || p.status === "penalty");
  const cards = await db
    .select()
    .from(schema.powerCards)
    .where(and(eq(schema.powerCards.usableSessionId, session.id), eq(schema.powerCards.status, "used"), eq(schema.powerCards.blocked, false)));

  // Autostop: portafogli di riferimento (prezzi veri, senza carte)
  const refs: OptionRefs = new Map(
    portfolios.filter((p) => p.status === "live").map((p) => [p.userId, { startValue: p.startValue ?? season.initialCapital, holdings: toHoldings(p.items) }]),
  );
  return portfolios.map((p) => {
    const startValue = p.startValue ?? season.initialCapital;
    const cardEffects = new Map<number, number>();
    if (p.status === "penalty") return { portfolio: p, startValue, values: penaltyValues(startValue, season.missingPenaltyPct, days), cardEffects };
    const holdings = toHoldings(p.items);
    const mine = cardsTouching(cards, p.userId);
    const build = (list: typeof mine) => cardOptions(list, session, season, extra, refs);
    const values: DayValue[] = computeSessionValues({ startValue, holdings, days, priceAt, cash, ...build(mine) });
    const finalCum = values.at(-1)?.cumReturn ?? 0;
    for (const c of mine) {
      const without = computeSessionValues({ startValue, holdings, days, priceAt, cash, ...build(mine.filter((x) => x.id !== c.id)) });
      cardEffects.set(c.id, finalCum - (without.at(-1)?.cumReturn ?? 0));
    }
    return { portfolio: p, startValue, values, cardEffects };
  });
}

/**
 * Prezzi d'acquisto = chiusure del giorno di ingresso. Se all'acquisto Yahoo non aveva ancora la chiusura
 * di quel giorno (o l'ha corretta dopo), prezzo e numero di azioni si allineano al dato giusto.
 */
async function repairEntryPrices(db: DB, session: Session, priceAt: PriceAt) {
  for (const p of await portfoliosWithItems(db, session.id)) {
    if (p.status !== "live" || p.startValue == null) continue;
    for (const item of p.items) {
      // nella valuta base (con l'effetto cambio anche il cambio d'acquisto si allinea)
      const price = priceAt(item.symbol, session.entryDate);
      if (!price || !(price > 0)) continue;
      const current = baseEntryPrice(item);
      if (current != null && Math.abs(price - current) <= price * 1e-9) continue;
      const shares = (p.startValue * item.weight) / 100 / price;
      await db.update(schema.portfolioItems).set({ ...storedEntry(priceAt, item.symbol, session.entryDate, price), shares }).where(eq(schema.portfolioItems.id, item.id));
    }
  }
}

/**
 * «Prezzi senza vantaggio»: se una Borsa non ha aperto nel giorno d'acquisto anche se il calendario lo prevedeva (es. tifone a Hong Kong),
 * il suo prezzo si è formato prima del blocco: i titoli di quella Borsa cambiati dopo la chiusura vera tornano all'ultima versione registrata prima.
 * Si controlla solo quando ci sono già prezzi dopo il giorno d'acquisto (un ritardo di Yahoo non è una chiusura).
 */
async function enforceRealCloses(db: DB, season: Season, sessions: Session[], session: Session, rows: PriceRow[], priceAt: PriceAt) {
  if (!season.fairTiming || session.status !== "active") return;
  const versions = await db.select().from(schema.portfolioVersions).where(eq(schema.portfolioVersions.sessionId, session.id));
  if (!versions.length) return;
  const dates = new Map<string, string[]>();
  for (const r of rows) dates.set(r.symbol, [...(dates.get(r.symbol) ?? []), r.date]);
  const prev = sessions.find((s) => s.number === session.number - 1) ?? null;
  const prevPortfolios = prev ? await portfoliosWithItems(db, prev.id) : [];
  const prevSwaps = prev
    ? await db.select().from(schema.powerCards).where(and(eq(schema.powerCards.usableSessionId, prev.id), eq(schema.powerCards.type, "mercato"), eq(schema.powerCards.status, "used")))
    : [];
  const users = await db.select({ id: schema.users.id, nickname: schema.users.nickname }).from(schema.users);
  for (const p of await portfoliosWithItems(db, session.id)) {
    if (p.status !== "live" || p.origin !== "submitted" || p.startValue == null) continue;
    const mine = versions.filter((v) => v.userId === p.userId).map((v) => ({ savedAt: v.savedAt, items: v.items }));
    const previous = prevPortfolios.find((x) => x.userId === p.userId && x.status === "live" && x.items.length > 0);
    const fallback = previous ? composeAfterSwaps(previous.items, prevSwaps.filter((c) => c.userId === p.userId)).map((i) => ({ symbol: i.symbol, weight: i.weight })) : [];
    const check = realCloseCheck(p.items, mine, fallback, session.entryDate, (s) => dates.get(s) ?? []);
    if (!check) continue;
    const nickname = users.find((u) => u.id === p.userId)?.nickname ?? `#${p.userId}`;
    const where: TextValue = { join: check.mics.map((m) => ({ ex: m })), sep: ", " };
    if (!check.items) {
      await addEvent(db, season.id, "penalty", tx("news.closeNoVersion", { where, nick: nickname }));
      continue;
    }
    const holdings = buyHoldings(p.startValue, check.items, priceAt, session.entryDate);
    await db.delete(schema.portfolioItems).where(eq(schema.portfolioItems.portfolioId, p.id));
    await db
      .insert(schema.portfolioItems)
      .values(holdings.map((h) => ({ portfolioId: p.id, symbol: h.symbol, weight: h.weight, ...storedEntry(priceAt, h.symbol, session.entryDate, h.entryPrice), shares: h.shares })));
    await db.insert(schema.portfolioVersions).values({ sessionId: session.id, userId: p.userId, savedAt: marketCloseInstant(session.entryDate), name: p.name, items: check.items, origin: "repaired" });
    await addEvent(db, season.id, "penalty", tx("news.closeVersion", { where, nick: nickname }));
  }
}

async function recomputeSession(db: DB, season: Season, session: Session, upTo: string, priceAt: PriceAt, extra?: ClosedDays) {
  if (session.status === "active") await repairEntryPrices(db, session, priceAt);
  const all = await sessionValues(db, season, session, upTo, priceAt, extra);
  for (const { portfolio, values, cardEffects } of all) {
    await db.delete(schema.dailySnapshots).where(eq(schema.dailySnapshots.portfolioId, portfolio.id));
    if (values.length) await db.insert(schema.dailySnapshots).values(values.map((v) => ({ portfolioId: portfolio.id, ...v })));
    for (const [cardId, effect] of cardEffects) {
      await db.update(schema.powerCards).set({ effectPct: effect }).where(eq(schema.powerCards.id, cardId));
    }
  }
}

/** Ricalcolo della sessione in corso fino all'ultimo giorno elaborato (es. subito dopo l'uso di una carta) */
export async function refreshCurrentSession(db: DB, sessionId: number, extra?: ClosedDays) {
  const [session] = await db.select().from(schema.sessions).where(eq(schema.sessions.id, sessionId));
  if (!session || session.status !== "active") return;
  const [season] = await db.select().from(schema.seasons).where(eq(schema.seasons.id, session.seasonId));
  const lastDay = await readEngineState(db, season.id);
  // anche prima del primo giorno di gara: una correzione del prezzo d'acquisto va applicata subito
  if (!lastDay || lastDay < session.entryDate) return;
  const state = { lastDay };
  const symbols = await symbolsOf(db, [session.id]);
  const spikes = spikeCardsOn(season);
  const fxSyms = await fxSymbolsOf(db, season, symbols);
  const rows = await loadPriceRows(db, [...symbols, ...fxSyms], addDays(session.entryDate, -(spikes ? SPIKE_LOOKBACK_DAYS : PRICE_MARGIN_DAYS)), state.lastDay);
  const localAt = makePriceLookup(rows);
  const priceAt = convertPriceAt(localAt, fxContextFrom(season, await currencyMap(db, symbols), rows));
  await recomputeSession(db, season, session, state.lastDay, priceAt, extra);
  // scatti subito aggiornati (correzione di un prezzo del Master, sostituzione col Mercato)
  if (spikes) {
    const sessions = await db.select().from(schema.sessions).where(eq(schema.sessions.seasonId, season.id));
    await syncSpikes(db, season, sessions, session, state.lastDay, rows, localAt, extra);
  }
}

/** Ultimo giorno elaborato dal motore per la stagione (null se non ha ancora elaborato nulla) */
export async function engineLastDay(db: DB, seasonId: number): Promise<string | null> {
  return readEngineState(db, seasonId);
}

type EngineState = { seasonId: number; lastDay: string };

/** Chiave della stagione; se manca, quella unica di prima (stagione elaborata dalla versione con una sola stagione) */
async function readEngineState(db: DB, seasonId: number): Promise<string | null> {
  const own = await getSetting<EngineState>(db, engineStateKey(seasonId));
  if (own) return own.lastDay;
  const legacy = await getSetting<EngineState>(db, ENGINE_STATE);
  return legacy?.seasonId === seasonId ? legacy.lastDay : null;
}

async function writeEngineState(db: DB, seasonId: number, lastDay: string) {
  await setSetting(db, engineStateKey(seasonId), { seasonId, lastDay });
  // anche la chiave unica per la stagione più recente (quella che leggerebbe la versione precedente):
  // un eventuale ritorno a quella versione riparte dal giorno giusto
  const legacy = await getSetting<EngineState>(db, ENGINE_STATE);
  if (!legacy || legacy.seasonId <= seasonId) await setSetting(db, ENGINE_STATE, { seasonId, lastDay });
}

/** Stagione eliminata: via anche il suo stato del motore e della foto provvisoria */
export async function forgetSeasonState(db: DB, seasonId: number) {
  await db.delete(schema.appSettings).where(inArray(schema.appSettings.key, [engineStateKey(seasonId), `live_state:${seasonId}`]));
  const legacy = await getSetting<EngineState>(db, ENGINE_STATE);
  if (legacy?.seasonId === seasonId) await setSetting(db, ENGINE_STATE, null);
}

// ---------------------------------------------------------------- chiusura di sessione

async function closeSession(db: DB, season: Season, sessions: Session[], session: Session, priceAt: PriceAt, extra?: ClosedDays) {
  const all = await sessionValues(db, season, session, session.endDate, priceAt, extra);
  for (const { cardEffects } of all) {
    for (const [cardId, effect] of cardEffects) await db.update(schema.powerCards).set({ effectPct: effect }).where(eq(schema.powerCards.id, cardId));
  }
  const results = all.map(({ portfolio, startValue, values }) => {
    const last = values.at(-1);
    const endValue = last?.value ?? startValue;
    const rawEndValue = portfolio.status === "penalty" ? endValue : (last?.rawValue ?? startValue);
    return { portfolio, startValue, endValue, rawEndValue, returnPct: endValue / startValue - 1 };
  });
  const live = results.filter((r) => r.portfolio.status === "live");
  const paid = paidPlaces(live.length, season.rewardSharePct, season.rewards.length);
  const ranking = rankSession(
    results.map((r) => ({ userId: r.portfolio.userId, returnPct: r.returnPct, eligible: r.portfolio.status === "live" })),
    season.rewards,
    paid,
  );

  // "Toro del giorno": premio intero al miglior risultato di ogni giornata (solo portafogli in gara)
  const awards = season.dailyReward > 0 ? dailyAwards(all.filter((x) => x.portfolio.status === "live").map((x) => ({ userId: x.portfolio.userId, values: x.values }))) : [];
  await db.delete(schema.dailyAwards).where(eq(schema.dailyAwards.sessionId, session.id));
  if (awards.length) {
    await db.insert(schema.dailyAwards).values(awards.map((a) => ({ sessionId: session.id, date: a.date, userId: a.userId, dailyReturn: a.dailyReturn, amount: season.dailyReward })));
  }
  const dailyOf = (userId: number) => awards.filter((a) => a.userId === userId).length * season.dailyReward;

  await db.delete(schema.sessionResults).where(eq(schema.sessionResults.sessionId, session.id));
  if (results.length) {
    await db.insert(schema.sessionResults).values(
      results.map((r) => {
        const rk = ranking.find((x) => x.userId === r.portfolio.userId)!;
        return {
          sessionId: session.id,
          userId: r.portfolio.userId,
          portfolioId: r.portfolio.id,
          startValue: r.startValue,
          endValue: r.endValue,
          rawEndValue: r.rawEndValue,
          returnPct: r.returnPct,
          rank: rk.rank,
          reward: rk.reward,
          dailyReward: dailyOf(r.portfolio.userId),
        };
      }),
    );
  }

  const next = sessions.find((s) => s.number === session.number + 1);

  // carte non usate di questa sessione: scadute
  await db
    .update(schema.powerCards)
    .set({ status: "expired" })
    .where(and(eq(schema.powerCards.usableSessionId, session.id), eq(schema.powerCards.status, "available")));

  const users = await db.select({ id: schema.users.id, nickname: schema.users.nickname, createdAt: schema.users.createdAt }).from(schema.users);
  const nick = (id: number) => users.find((u) => u.id === id)?.nickname ?? `#${id}`;
  const resultOf = (userId: number) => results.find((x) => x.portfolio.userId === userId)!;
  const podium = ranking
    .filter((r) => resultOf(r.userId).portfolio.status === "live")
    .slice(0, 3)
    .map((r) => ({ k: "noticeParts.podium", p: { medal: ["🥇", "🥈", "🥉"][r.rank - 1] ?? `${r.rank}°`, nick: nick(r.userId), pct: { pct: resultOf(r.userId).returnPct } } }));
  await addEvent(db, season.id, "results", tx("news.results", { n: session.number, podium: podium.length ? { join: podium } : { k: "noticeParts.noneInRace" } }));
  const bulls = new Map<number, number>();
  for (const a of awards) bulls.set(a.userId, (bulls.get(a.userId) ?? 0) + 1);
  if (bulls.size) {
    const list = [...bulls.entries()].sort((a, b) => b[1] - a[1]).map(([u, n]) => `${nick(u)} ×${n}`);
    await addEvent(db, season.id, "daily", tx("news.daily", { n: session.number, list: list.join(", ") }));
  }

  // classifica azioni → carte per la sessione successiva
  const liveValues = all.filter((x) => x.portfolio.status === "live");
  const swaps = await db
    .select()
    .from(schema.powerCards)
    .where(and(eq(schema.powerCards.usableSessionId, session.id), eq(schema.powerCards.type, "mercato"), eq(schema.powerCards.status, "used")));
  const stocks = rankStocks(
    liveValues.map((x) => ({
      userId: x.portfolio.userId,
      holdings: [
        ...toHoldings(x.portfolio.items),
        ...swaps
          .filter((c) => c.userId === x.portfolio.userId && c.swapSymbol)
          .map((c) => {
            const sold = x.portfolio.items.find((i) => i.symbol === c.targetSymbol);
            const entryPrice = priceAt(c.swapSymbol!, session.entryDate);
            return { symbol: c.swapSymbol!, weight: sold?.weight ?? 0, entryPrice, shares: entryPrice ? 1 : null };
          }),
      ],
    })),
    priceAt,
    session.endDate,
  );
  if (stocks.length) {
    const best = stocks[0];
    const worst = stocks.at(-1)!;
    await addEvent(db, season.id, "stocks", tx("news.stocks", { best: best.symbol, bestPct: { pct: best.returnPct }, worst: worst.symbol, worstPct: { pct: worst.returnPct } }));
  }
  if (next) {
    const finalOrder = ranking.filter((r) => resultOf(r.userId).portfolio.status === "live").map((r) => r.userId);
    const firstDayOrder = [...liveValues]
      .sort((a, b) => (b.values[0]?.cumReturn ?? 0) - (a.values[0]?.cumReturn ?? 0))
      .map((x) => x.portfolio.userId);
    const seniority = [...users].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id - b.id).map((u) => u.id);
    const enabled = (season.enabledCards ?? []).filter((t): t is AwardCard => (AWARD_CARDS as readonly string[]).includes(t));
    const cardAwards = assignCards({ stocks, finalOrder, firstDayOrder, seniority, enabled, maxInHand: MAX_CARDS_IN_HAND });
    // (i Colpi di K. guadagnati nella sessione restano: nascono dagli scatti, non dalla classifica)
    await db.delete(schema.powerCards).where(and(eq(schema.powerCards.earnedSessionId, session.id), inArray(schema.powerCards.type, [...AWARD_CARDS])));
    if (cardAwards.length) {
      await db.insert(schema.powerCards).values(
        cardAwards.map((a) => ({ seasonId: season.id, userId: a.userId, type: a.type, earnedSessionId: session.id, usableSessionId: next.id, sourceSymbol: a.sourceSymbol })),
      );
      const list = cardAwards.map((a) => ({ k: "noticeParts.cardTo", p: { card: { card: a.type }, nick: nick(a.userId) } }));
      await addEvent(db, season.id, "cards", tx("news.cards", { n: next.number, list: { join: list } }));
      for (const a of cardAwards) {
        await notify(db, [a.userId], {
          kind: "carta",
          seasonId: season.id,
          text: tx("notices.cardWon", { season: season.name, card: { card: a.type }, n: next.number }),
          link: seasonLink(season.id, "/carte"),
        });
      }
    }
    await awardRobinHoods(db, season, session, next, nick);
  }

  await db.update(schema.sessions).set({ status: "closed" }).where(eq(schema.sessions.id, session.id));

  if (!next) {
    await db.update(schema.seasons).set({ status: "finished" }).where(eq(schema.seasons.id, season.id));
    if (season.mode === "arena") await announceArenaWinner(db, season, sessions, nick);
    else await announceChampions(db, season, nick);
  }
}

async function announceChampions(db: DB, season: Season, nick: (id: number) => string) {
  const rows = await db
    .select({
      userId: schema.sessionResults.userId,
      reward: schema.sessionResults.reward,
      dailyReward: schema.sessionResults.dailyReward,
      endValue: schema.sessionResults.endValue,
      number: schema.sessions.number,
    })
    .from(schema.sessionResults)
    .innerJoin(schema.sessions, eq(schema.sessions.id, schema.sessionResults.sessionId))
    .where(eq(schema.sessions.seasonId, season.id));
  const byUser = new Map<number, { rewards: number; lastValue: number; lastNumber: number }>();
  for (const r of rows) {
    const u = byUser.get(r.userId) ?? { rewards: 0, lastValue: season.initialCapital, lastNumber: 0 };
    u.rewards += r.reward + r.dailyReward;
    if (r.number > u.lastNumber) {
      u.lastNumber = r.number;
      u.lastValue = r.endValue;
    }
    byUser.set(r.userId, u);
  }
  const list = [...byUser.entries()];
  if (!list.length) return;
  const rewardChamp = [...list].sort((a, b) => b[1].rewards - a[1].rewards || b[1].lastValue - a[1].lastValue)[0];
  const perfChamp = [...list].sort((a, b) => b[1].lastValue - a[1].lastValue)[0];
  await addEvent(
    db,
    season.id,
    "champion",
    tx("news.seasonEnd", {
      reward: nick(rewardChamp[0]),
      amount: { num: rewardChamp[1].rewards },
      perf: nick(perfChamp[0]),
      pct: { pct: perfChamp[1].lastValue / season.initialCapital - 1 },
    }),
  );
}
