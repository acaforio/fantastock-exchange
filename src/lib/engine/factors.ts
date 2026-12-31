// PREPARAZIONE DEL FACTOR TEAM
// La notte prima di ogni scadenza (dai risultati del giorno di Borsa precedente alle 05:00 italiane, prima che chiuda qualsiasi Borsa)
// si scaricano i dati delle aziende e si congela la composizione dei fattori per la sessione che sta per essere comprata: così decidono
// senza sapere nulla più dei giocatori. Se Yahoo non risponde si riprova alla bussata dopo, poi valgono gli ultimi dati salvati; se una
// composizione manca del tutto, all'acquisto il motore tiene gli stessi titoli. Niente «server-only»: gira anche su GitHub Actions.
import { and, asc, eq, gte, inArray, ne } from "drizzle-orm";
import { schema, type DB } from "@/db";
import { FACTOR_UNIVERSE } from "@/data/factor-universe";
import { marketCloseInstant, prevTradingDay, type ClosedDays, type ISODate } from "../calendar";
import { covers, exchangeOf } from "../exchanges";
import { FACTOR_KEYS, type FactorKey } from "../factor-catalog";
import { areaOf, factorLineup, type FactorLineup, type FactorStock } from "../factors";
import { fxSupported } from "../fx";
import { romeParts } from "../schedule";
import { masterIds, notify } from "../messages";
import { tx } from "../notice-text";
import type { FetchFactorStocks } from "./factor-data";

type Season = typeof schema.seasons.$inferSelect;
type Session = typeof schema.sessions.$inferSelect;

const ATTEMPTS = "factor_prep_attempts"; // { [idSessione + fase]: tentativi }
const MAX_ATTEMPTS = 12;
const PATIENT_ATTEMPTS = 3; // prima di accontentarsi dei dati salvati
const GOOD_COVERAGE = 0.9;
const MIN_STOCKS = 50; // sotto, i dati non bastano per una classifica sensata
const MAX_AGE_DAYS = 45;
const DAY = 86_400_000;

/** Quando si preparano le composizioni della sessione che si compra alla chiusura di `entryDate` */
export function factorWindow(entryDate: ISODate, extra?: ClosedDays): { from: Date; until: Date } {
  const from = new Date(marketCloseInstant(prevTradingDay(entryDate, extra)).getTime() + 15 * 60_000);
  const five = new Date(`${entryDate}T04:00:00Z`); // le 05:00 italiane con l'ora solare
  return { from, until: romeParts(five).minutes === 5 * 60 ? five : new Date(five.getTime() - 3_600_000) };
}

export type FactorPlan = { season: Season; session: Session; keys: FactorKey[]; previous: Map<string, string[]> };

/** Prossima sessione da comprare di una stagione col Factor Team, fattori da preparare e titoli che hanno in gara */
export async function factorPlan(db: DB, season: Season): Promise<FactorPlan | null> {
  if (season.factorTeam === "off" || season.mode === "arena") return null;
  const [session] = await db
    .select()
    .from(schema.sessions)
    .where(and(eq(schema.sessions.seasonId, season.id), eq(schema.sessions.status, "upcoming")))
    .orderBy(asc(schema.sessions.number))
    .limit(1);
  if (!session) return null;
  const previous = new Map<string, string[]>();
  if (session.number > 1) {
    const frozen = (await db.select().from(schema.seasonBenchmarks).where(eq(schema.seasonBenchmarks.seasonId, season.id))).filter((b) => b.factorKey);
    const legs = frozen.length
      ? await db.select().from(schema.seasonBenchmarkLegs).where(inArray(schema.seasonBenchmarkLegs.seasonBenchmarkId, frozen.map((b) => b.id))).orderBy(asc(schema.seasonBenchmarkLegs.entryDate))
      : [];
    for (const b of frozen) previous.set(b.factorKey!, (legs.filter((l) => l.seasonBenchmarkId === b.id).at(-1) ?? b).items.map((i) => i.symbol));
  }
  // in Buy & hold un fattore già comprato non si tocca più
  const keys = FACTOR_KEYS.filter((k) => season.factorTeam === "rebalance" || !previous.has(k));
  return keys.length ? { season, session, keys, previous } : null;
}

const GRACE = 3_600_000; // un'ora (qualche bussata) prima di dire che i portafogli sono in ritardo

/** Portafogli pronti per la prossima scadenza. `late` = il momento di prepararli è passato e ne manca qualcuno */
export type FactorReadiness = { session: number; total: number; ready: number; preparedAt: Date | null; from: Date; until: Date; late: boolean };

export async function factorReadiness(db: DB, season: Season, now: Date, extra?: ClosedDays): Promise<FactorReadiness | null> {
  if (season.status !== "scheduled" && season.status !== "active") return null;
  const plan = await factorPlan(db, season);
  if (!plan) return null;
  const { from, until } = factorWindow(plan.session.entryDate, extra);
  const have = (await db.select().from(schema.factorLineups).where(eq(schema.factorLineups.sessionId, plan.session.id))).filter((l) => plan.keys.some((k) => k === l.factorKey));
  // la 1ª sessione si prepara appena la stagione esiste, le altre la notte prima della scadenza
  const due = plan.session.number === 1 ? season.createdAt : from;
  return {
    session: plan.session.number,
    total: plan.keys.length,
    ready: have.length,
    preparedAt: have.reduce<Date | null>((m, l) => (!m || l.preparedAt > m ? l.preparedAt : m), null),
    from,
    until,
    late: have.length < plan.keys.length && now.getTime() > due.getTime() + GRACE,
  };
}

/** Dopo tre tentativi andati male il Master riceve un messaggio, uno solo per sessione */
async function warnMaster(db: DB, plans: FactorPlan[]) {
  for (const { season, session, keys } of plans) {
    const have = await db.select({ key: schema.factorLineups.factorKey }).from(schema.factorLineups).where(eq(schema.factorLineups.sessionId, session.id));
    const missing = keys.filter((k) => !have.some((h) => h.key === k)).length;
    if (!missing) continue;
    const [first] = await db.insert(schema.appSettings).values({ key: `factor_warning:${session.id}`, value: missing }).onConflictDoNothing().returning({ key: schema.appSettings.key });
    if (!first) continue;
    await notify(db, await masterIds(db), {
      kind: "stagione",
      seasonId: season.id,
      text: tx(session.number === 1 ? "notices.factorsMissingFirst" : "notices.factorsMissing", { season: season.name, n: session.number, missing, date: { date: session.entryDate } }),
      link: session.number === 1 ? "/master/benchmark" : `/master?aperta=${season.id}`,
    });
  }
}

type LineupSeason = Pick<Season, "numStocks" | "maxChanges" | "minMarketCap" | "fxEnabled" | "fairTiming">;

/** Composizioni con le regole della stagione: numero di azioni, capitalizzazione minima, valute, calendari delle Borse, cambi */
export function computeLineups(
  season: LineupSeason,
  keys: readonly FactorKey[],
  stocks: FactorStock[],
  opts: { entryDate?: ISODate; previous?: Map<string, string[]>; onlyUs?: boolean } = {},
): Map<FactorKey, FactorLineup> {
  const allowed = (s: FactorStock) => {
    const mic = exchangeOf(s.symbol);
    if (!mic || !s.currency) return false;
    if (season.minMarketCap && !(s.capUsd != null && s.capUsd >= season.minMarketCap)) return false;
    if (season.fxEnabled && !fxSupported(s.currency)) return false;
    if (season.fairTiming && opts.entryDate && !covers(mic, opts.entryDate)) return false;
    return !opts.onlyUs || areaOf(s.symbol) === "US";
  };
  return new Map(keys.map((key) => [key, factorLineup({ key, stocks, numStocks: season.numStocks, allowed, previous: opts.previous?.get(key), maxChanges: season.maxChanges })]));
}

/** Salva le composizioni della sessione e registra i loro titoli nell'anagrafica (servono a valute, nomi e pagine) */
export async function saveLineups(db: DB, sessionId: number, lineups: Map<FactorKey, FactorLineup>, stocks: FactorStock[], preparedAt: Date) {
  const good = [...lineups].filter(([, l]) => l.items.length > 0);
  if (!good.length) return;
  const used = new Set(good.flatMap(([, l]) => l.items.map((i) => i.symbol)));
  const rows = stocks.filter((s) => used.has(s.symbol));
  await db.transaction(async (t) => {
    if (rows.length) {
      await t
        .insert(schema.stocks)
        .values(rows.map((s) => ({ symbol: s.symbol, name: s.name, exchange: (s.exchange ?? "").slice(0, 40), currency: s.currency ?? "", sector: s.sector, ...(s.timezone ? { timezone: s.timezone } : {}) })))
        .onConflictDoNothing();
    }
    for (const [factorKey, l] of good) {
      const values = { items: l.items, moves: { sells: l.sells, buys: l.buys }, preparedAt };
      await t
        .insert(schema.factorLineups)
        .values({ sessionId, factorKey, ...values })
        .onConflictDoUpdate({ target: [schema.factorLineups.sessionId, schema.factorLineups.factorKey], set: values });
    }
  });
}

/** Dati salvati negli ultimi 45 giorni */
export async function savedFactorStocks(db: DB, clock: Date) {
  return db.select().from(schema.factorStocks).where(gte(schema.factorStocks.fetchedAt, new Date(clock.getTime() - MAX_AGE_DAYS * DAY)));
}

/** Scarica le aziende con dati più vecchi di `since`, salvando a gruppi: un'interruzione non butta via il lavoro fatto */
export async function refreshFactorStocks(db: DB, fetchStocks: FetchFactorStocks, since: Date, clock: Date): Promise<{ stocks: FactorStock[]; coverage: number }> {
  const known = new Set<string>(FACTOR_UNIVERSE);
  const fresh = new Set((await savedFactorStocks(db, clock)).filter((r) => r.fetchedAt >= since && known.has(r.symbol)).map((r) => r.symbol));
  const todo = FACTOR_UNIVERSE.filter((s) => !fresh.has(s));
  let buffer: FactorStock[] = [];
  const flush = async () => {
    const list = buffer;
    buffer = [];
    for (const s of list) fresh.add(s.symbol);
    if (!list.length) return;
    await db.transaction(async (t) => {
      for (const data of list) await t.insert(schema.factorStocks).values({ symbol: data.symbol, data, fetchedAt: clock }).onConflictDoUpdate({ target: schema.factorStocks.symbol, set: { data, fetchedAt: clock } });
    });
  };
  let saving: Promise<unknown> = Promise.resolve();
  if (todo.length) {
    try {
      await fetchStocks(todo, (s) => {
        buffer.push(s);
        if (buffer.length >= 60) saving = saving.then(flush);
      });
    } catch {
      // Yahoo irraggiungibile: restano i dati salvati
    }
    await saving.then(flush);
  }
  const stocks = (await savedFactorStocks(db, clock)).filter((r) => known.has(r.symbol)).map((r) => r.data);
  return { stocks, coverage: fresh.size / FACTOR_UNIVERSE.length };
}

export type PrepareOptions = {
  db: DB;
  now: Date;
  fetchStocks: FetchFactorStocks;
  extra?: ClosedDays;
  /** macchina del tempo: prepara adesso ciò che manca, senza guardare l'orario */
  force?: boolean;
  log?: (m: string) => void;
};

/** Prepara le composizioni che servono adesso; restituisce le sessioni preparate (vuoto = niente da fare o da riprovare) */
export async function prepareFactorTeam(opts: PrepareOptions): Promise<number[]> {
  const { db, now, extra, force = false } = opts;
  const log = opts.log ?? (() => {});
  const seasons = await db
    .select()
    .from(schema.seasons)
    .where(and(ne(schema.seasons.factorTeam, "off"), inArray(schema.seasons.status, ["scheduled", "active"])))
    .orderBy(asc(schema.seasons.id));
  if (!seasons.length) return [];

  const due: (FactorPlan & { since: Date; late: boolean; phase: string })[] = [];
  for (const season of seasons) {
    const plan = await factorPlan(db, season);
    if (!plan) continue;
    const { from, until } = factorWindow(plan.session.entryDate, extra);
    const have = await db.select().from(schema.factorLineups).where(eq(schema.factorLineups.sessionId, plan.session.id));
    const missing = plan.keys.filter((k) => !have.some((l) => l.factorKey === k));
    const dayBefore = new Date(now.getTime() - DAY);
    if (force) {
      if (missing.length) due.push({ ...plan, keys: missing, since: new Date(Date.now() - DAY), late: false, phase: "prova" });
    } else if (now >= from && now < until) {
      const old = plan.keys.filter((k) => !have.some((l) => l.factorKey === k && l.preparedAt >= from));
      if (old.length) due.push({ ...plan, keys: old, since: from, late: false, phase: "notte" });
    } else if (plan.session.number === 1 && missing.length && now < marketCloseInstant(plan.session.entryDate)) {
      // prima versione appena la stagione esiste (riserva se la notte prima Yahoo non risponde). Creata il giorno stesso della
      // scadenza: solo titoli di Wall Street, che chiude per ultima (nessun prezzo è già noto)
      due.push({ ...plan, keys: missing, since: dayBefore, late: now >= until, phase: "riserva" });
    }
  }
  if (!due.length) return [];

  const [row] = await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, ATTEMPTS));
  const before = (row?.value ?? {}) as Record<string, number>;
  const idOf = (p: (typeof due)[number]) => `${p.session.id}:${p.phase}`;
  const work = due.filter((p) => force || (before[idOf(p)] ?? 0) < MAX_ATTEMPTS);
  if (!work.length) return [];
  const attempts = Object.fromEntries(due.map((p) => [idOf(p), (before[idOf(p)] ?? 0) + 1])); // le sessioni passate escono da sole
  await db.insert(schema.appSettings).values({ key: ATTEMPTS, value: attempts }).onConflictDoUpdate({ target: schema.appSettings.key, set: { value: attempts } });

  const clock = force ? new Date() : now;
  const since = work.reduce((m, p) => (p.since > m ? p.since : m), work[0].since);
  const { stocks, coverage } = await refreshFactorStocks(db, opts.fetchStocks, since, clock);
  log(`Factor Team: dati freschi di ${Math.round(coverage * 100)}% delle aziende, ${stocks.length} utilizzabili`);
  const insisted = () => warnMaster(db, force ? [] : work.filter((p) => attempts[idOf(p)] >= PATIENT_ATTEMPTS));
  if (stocks.length < MIN_STOCKS) {
    await insisted();
    return [];
  }

  const done: number[] = [];
  for (const p of work) {
    if (!force && coverage < GOOD_COVERAGE && attempts[idOf(p)] < PATIENT_ATTEMPTS) continue; // si riprova alla prossima bussata
    try {
      const lineups = computeLineups(p.season, p.keys, stocks, { entryDate: p.session.entryDate, previous: p.previous, onlyUs: p.late });
      await saveLineups(db, p.session.id, lineups, stocks, now);
      done.push(p.session.id);
      log(`Factor Team: preparata la sessione ${p.session.number} di «${p.season.name}»`);
    } catch (err) {
      log(`Factor Team, stagione «${p.season.name}»: ${(err as Error).message}`);
    }
  }
  await insisted();
  return done;
}
