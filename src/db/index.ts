import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;
export type { OptionOffer, OptionQuoteOffer } from "./schema";

const MIGRATIONS = path.join(process.cwd(), "drizzle");

// Un'unica connessione per processo (sopravvive ai ricaricamenti in sviluppo)
const g = globalThis as unknown as { __fantastockDb?: Promise<DB> };

async function connect(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  if (url) {
    // Online: Postgres di Supabase ("Transaction pooler"). Le migrazioni si applicano con `npm run db:migrate`.
    // Driver "pg": una lettura alla volta per connessione. Con postgres.js le letture contemporanee venivano "impilate"
    // sulla stessa connessione e con il pooler di Supabase alcune restavano appese per sempre (pagine congelate).
    const { Pool } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
    // sslmode nell'indirizzo cambierebbe il tipo di controllo del certificato: la connessione cifrata la impostiamo qui
    const clean = new URL(url);
    clean.searchParams.delete("sslmode");
    const pool = new Pool({
      connectionString: clean.toString(),
      ssl: local ? false : { rejectUnauthorized: false }, // sempre cifrata (come sslmode=require)
      max: 5,
      idleTimeoutMillis: 5_000, // connessioni inattive chiuse presto: il server online va in pausa tra le visite
      connectionTimeoutMillis: 10_000, // se Supabase non risponde, errore dopo 10 s invece di attese infinite
      query_timeout: 20_000, // nessuna lettura può restare appesa più di 20 s
      keepAlive: true,
    });
    pool.on("error", () => {}); // una connessione inattiva caduta non deve far cadere il server
    if (process.env.VERCEL) {
      // Vercel chiude bene le connessioni inattive prima di mettere in pausa il server
      const { attachDatabasePool } = await import("@vercel/functions");
      attachDatabasePool(pool);
    }
    return drizzle(pool, { schema }) as unknown as DB;
  }
  // Sul PC: database locale PGlite nella cartella .data, migrato automaticamente.
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const { mkdirSync } = await import("node:fs");
  const dataDir = path.join(process.cwd(), ".data");
  mkdirSync(dataDir, { recursive: true });
  // PGLITE_NAME permette un database separato per i collaudi automatici
  const client = new PGlite(path.join(dataDir, process.env.PGLITE_NAME || "pglite"));
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  return db as unknown as DB;
}

export function getDb(): Promise<DB> {
  if (!g.__fantastockDb) {
    g.__fantastockDb = connect().catch((err) => {
      g.__fantastockDb = undefined;
      throw err;
    });
  }
  return g.__fantastockDb;
}

export { schema };
