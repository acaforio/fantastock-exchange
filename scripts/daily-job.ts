// Motore serale per GitHub Actions (online). Uso: npm run job
// Richiede DATABASE_URL (Supabase). Esce con codice 1 se qualcosa va storto, così GitHub manda un avviso.
import "dotenv/config";
import { eq } from "drizzle-orm";
import { getDb, schema } from "../src/db";
import { runEngine } from "../src/lib/engine/engine";
import { DEFAULT_SCHEDULE, type MarketSchedule } from "../src/lib/schedule";
import { fetchFactorStocks } from "../src/lib/engine/factor-data";
import { prepareFactorTeam } from "../src/lib/engine/factors";
import { fetchYahooHistory } from "../src/lib/engine/history";

const db = await getDb();
const [row] = await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, "extra_closed_days"));
const extra = (row?.value as string[] | undefined) ?? [];
const [sched] = await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, "market_schedule"));
const schedule: MarketSchedule = { ...DEFAULT_SCHEDULE, ...((sched?.value as Partial<MarketSchedule> | undefined) ?? {}) };

const report = await runEngine({ db, now: new Date(), extra, fetchHistory: fetchYahooHistory, closeWaitHours: schedule.closeWaitHours, log: (m) => console.log(m) });
console.log(report.message);
if (report.priceErrors.length) console.warn("Errori prezzi:", report.priceErrors.join(" | "));
// riserva della sveglia: composizioni del Factor Team per la prossima scadenza, solo se è il momento e non sono già pronte
try {
  await prepareFactorTeam({ db, now: new Date(), extra, fetchStocks: fetchFactorStocks, log: (m) => console.log(m) });
} catch (err) {
  console.warn("Factor Team:", (err as Error).message);
}
process.exit(report.ok ? 0 : 1);
