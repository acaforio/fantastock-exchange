// FOTO PROVVISORIA DEI PREZZI
// Durante la giornata (orari scelti dal Master) prende gli ultimi prezzi da Yahoo e calcola una classifica provvisoria
// della sessione in gara. Non tocca i dati ufficiali: la sera il motore calcola i valori definitivi e la foto non si mostra più.
// Con più stagioni in gara: una sola richiesta a Yahoo per tutti i titoli, poi una foto per stagione.
import { italianText, tx, type StoredText } from "../notice-text";
import { and, asc, eq, inArray } from "drizzle-orm";
import { schema, type DB } from "@/db";
import { addDays, isTradingDay, nyParts, type ClosedDays } from "../calendar";
import { makePriceLookup } from "../scoring";
import {
  PRICE_MARGIN_DAYS,
  addEvent,
  engineLastDay,
  loadPriceRows,
  sessionValues,
  setSetting,
  symbolsOf,
  withRetry,
} from "./engine";
import type { FetchQuotes, LiveQuote } from "./history";
import { benchmarkSymbols, liveBenchmarks } from "./benchmarks";
import { convertPriceAt } from "../fx";
import { currencyMap, fxContextFrom, fxSymbolsOf } from "./fx-context";

export const LIVE_STATE = "live_state"; // chiave unica delle versioni con una sola stagione (ultima foto scattata)
export const liveStateKey = (seasonId: number) => `${LIVE_STATE}:${seasonId}`;

export type LiveState = {
  seasonId: number;
  sessionId: number;
  date: string; // giorno di Borsa USA della foto
  takenAt: string; // istante ISO
  label: string; // es. "18:00" (orario della foto, ora italiana)
};

/** Esito della foto: `message` in italiano come sempre, `text` la stessa frase come chiave + valori (pannello del Master nella sua lingua) */
export type LivePhotoResult = { ok: boolean; taken: boolean; message: string; text?: StoredText };

const photoSay = (text: StoredText) => ({ message: italianText(text), text });
const nested = (t: StoredText) => ({ k: t.key, p: t.params });
const joined = (list: StoredText[]) => tx("photoLog.list", { list: { join: list.map(nested) } });

type Season = typeof schema.seasons.$inferSelect;
type Session = typeof schema.sessions.$inferSelect;
type Job = { season: Season; sessions: Session[]; session: Session; symbols: string[]; benchSyms: string[]; fxSyms: string[] };

export async function takeLivePhoto(opts: { db: DB; now: Date; fetchQuotes: FetchQuotes; label: string; extra?: ClosedDays }): Promise<LivePhotoResult> {
  const { db, now, extra, label } = opts;
  const skip = (text: StoredText): LivePhotoResult => ({ ok: true, taken: false, ...photoSay(text) });
  try {
    const seasons = await db.select().from(schema.seasons).where(eq(schema.seasons.status, "active")).orderBy(asc(schema.seasons.id));
    if (!seasons.length) return skip(tx("photoLog.noSeason"));
    const day = nyParts(now).date;
    if (!isTradingDay(day, extra)) return skip(tx("photoLog.usClosed"));
    const named = (season: Season, text: StoredText) => (seasons.length > 1 ? tx("photoLog.part", { name: season.name, msg: nested(text) }) : text);

    const jobs: Job[] = [];
    const skipped: StoredText[] = [];
    for (const season of seasons) {
      const job = await planPhoto(db, season, day);
      if ("key" in job) skipped.push(named(season, job));
      else jobs.push(job);
    }
    if (!jobs.length) return skip(joined(skipped));

    // ultimi prezzi; un titolo che sta già trattando il giorno dopo (Asia di notte) resta all'ultima chiusura salvata
    const wanted = [...new Set(jobs.flatMap((j) => [...j.symbols, ...j.benchSyms, ...j.fxSyms]))];
    const quotes = (await withRetry(() => opts.fetchQuotes(wanted))).filter((q) => q.date && q.date <= day);

    const shots = [];
    for (const job of jobs) shots.push(await photoValues(db, job, quotes, day, now, extra));
    await db.delete(schema.livePrices);
    if (quotes.length) {
      await db.insert(schema.livePrices).values(quotes.map((q) => ({ symbol: q.symbol, date: day, price: q.price, marketTime: q.marketTime, takenAt: now })));
    }

    const messages: StoredText[] = [];
    for (const { job, rows } of shots) {
      const { season, sessions, session, symbols } = job;
      await liveBenchmarks(db, season, sessions, day, quotes, extra).catch(() => 0);
      const state: LiveState = { seasonId: season.id, sessionId: session.id, date: day, takenAt: now.toISOString(), label };
      await setSetting(db, liveStateKey(season.id), state);
      await setSetting(db, LIVE_STATE, state);

      // una sola notizia per la foto più recente
      const leader = rows.filter((r) => r.portfolio.status === "live").sort((a, b) => b.v.cumReturn - a.v.cumReturn)[0];
      await db.delete(schema.events).where(and(inArray(schema.events.type, ["live"]), eq(schema.events.seasonId, season.id)));
      if (leader) {
        const [u] = await db.select({ nickname: schema.users.nickname }).from(schema.users).where(eq(schema.users.id, leader.portfolio.userId));
        await addEvent(db, season.id, "live", tx("news.live", { label, nick: u?.nickname ?? "?", pct: { pct: leader.v.cumReturn } }));
      }
      const missing = symbols.filter((s) => !quotes.some((q) => q.symbol === s)); // solo i titoli dei giocatori
      messages.push(
        named(
          season,
          tx("photoLog.taken", {
            label,
            rows: rows.length,
            quotes: quotes.length,
            missing: missing.length ? { k: "photoLog.missing", p: { list: missing.join(", ") } } : "",
          }),
        ),
      );
    }
    return { ok: true, taken: true, ...photoSay(joined([...messages, ...skipped])) };
  } catch (err) {
    return { ok: false, taken: false, ...photoSay(tx("photoLog.error", { msg: (err as Error).message })) };
  }
}

/** Cosa fotografare in una stagione, oppure il motivo per cui non serve */
async function planPhoto(db: DB, season: Season, day: string): Promise<Job | StoredText> {
  const sessions = await db.select().from(schema.sessions).where(eq(schema.sessions.seasonId, season.id));
  const session = sessions.find((s) => s.status === "active" && s.startDate <= day && day <= s.endDate);
  if (!session) return tx("photoLog.noSession");
  const last = await engineLastDay(db, season.id);
  if (last && last >= day) return tx("photoLog.officialReady");
  const symbols = await symbolsOf(db, [session.id]);
  if (!symbols.length) return tx("photoLog.noStocks");
  // titoli dei benchmark (fuori gara): stessa richiesta a Yahoo, ma un loro problema non ferma la foto
  const benchSyms = await benchmarkSymbols(db, season).catch(() => [] as string[]);
  // effetto cambio: anche i cambi del momento (titoli in gara e benchmark)
  const fxSyms = await fxSymbolsOf(db, season, [...symbols, ...benchSyms]);
  return { season, sessions, session, symbols, benchSyms, fxSyms };
}

/** Valori provvisori della stagione con i prezzi del momento, salvati al posto della foto precedente della stessa stagione */
async function photoValues(db: DB, job: Job, quotes: LiveQuote[], day: string, now: Date, extra?: ClosedDays) {
  const { season, sessions, session, symbols, fxSyms } = job;
  const official = await loadPriceRows(db, [...symbols, ...fxSyms], addDays(session.entryDate, -PRICE_MARGIN_DAYS), addDays(day, -1));
  const rowsNow = [...official, ...quotes.map((q) => ({ symbol: q.symbol, date: day, close: q.price }))];
  const priceAt = convertPriceAt(makePriceLookup(rowsNow), fxContextFrom(season, await currencyMap(db, symbols), rowsNow));
  const all = await sessionValues(db, season, session, day, priceAt, extra);
  const rows = all.flatMap(({ portfolio, values }) => {
    const v = values.at(-1);
    return v && v.date === day ? [{ portfolio, v }] : [];
  });

  const seasonPortfolios = db
    .select({ id: schema.portfolios.id })
    .from(schema.portfolios)
    .where(inArray(schema.portfolios.sessionId, sessions.map((s) => s.id)));
  await db.delete(schema.liveSnapshots).where(inArray(schema.liveSnapshots.portfolioId, seasonPortfolios));
  if (rows.length) {
    await db.insert(schema.liveSnapshots).values(
      rows.map(({ portfolio, v }) => ({ portfolioId: portfolio.id, date: day, rawValue: v.rawValue, value: v.value, dailyReturn: v.dailyReturn, cumReturn: v.cumReturn, optionValue: v.optionValue ?? 0, takenAt: now })),
    );
  }
  return { job, rows };
}
