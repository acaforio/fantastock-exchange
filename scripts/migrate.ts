// Applica le migrazioni al database online (Supabase). Uso: npm run db:migrate
import "dotenv/config";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

const url = process.env.DATABASE_URL;
if (!url) {
  console.log("DATABASE_URL non impostato: niente da migrare (in locale PGlite si migra da solo).");
  process.exit(0);
}

const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
const client = postgres(url, { prepare: false, max: 1, ssl: local ? false : "require", onnotice: () => {} });
await migrate(drizzle(client), { migrationsFolder: "drizzle" });

// Supabase pubblica le tabelle dello schema "public" anche tramite la sua API web: attivando la
// Row Level Security senza regole, quell'accesso resta chiuso. Il gioco si collega come proprietario
// delle tabelle e quindi non ne è toccato. Si ripete a ogni avvio, così vale anche per le tabelle nuove.
await client.unsafe(`
  DO $$
  DECLARE t record;
  BEGIN
    FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity LOOP
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
    END LOOP;
  END $$;
`);
const [{ n }] = await client`SELECT count(*)::int AS n FROM pg_tables WHERE schemaname = 'public' AND rowsecurity`;
await client.end();
console.log(`Migrazioni applicate. Tabelle protette (Row Level Security): ${n}.`);
