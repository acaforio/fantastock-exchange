import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

import { DEFAULT_SCHEDULE, type MarketSchedule } from "./schedule";
import type { LiveState } from "./engine/live";
import type { Locale } from "@/i18n/locales";
import type { StoredText } from "./notice-text";

// Impostazioni generali salvate nella tabella app_settings
type Settings = {
  extra_closed_days: string[]; // chiusure straordinarie della Borsa decise dal Master
  simulated_now: string | null; // macchina del tempo (solo prove)
  engine_last_run: unknown; // esito dell'ultima esecuzione del motore (scritto dal motore)
  market_schedule: MarketSchedule | null; // orari dei prezzi scelti dal Master
  scheduler_state: { date: string; done: string[] } | null; // attività della sveglia già fatte oggi
  scheduler_last: { at: string; tasks: string[]; results: string[]; texts?: StoredText[] } | null; // ultima esecuzione del motore chiesta dalla sveglia
  scheduler_photo: { at: string; result: string; text?: StoredText | null } | null; // ultima foto provvisoria chiesta dalla sveglia
  scheduler_ping: string | null; // istante ISO dell'ultima bussata della sveglia esterna
  live_state: LiveState | null; // ultima foto provvisoria dei prezzi (scritta dal motore)
  default_locale: Locale | null; // lingua predefinita del sito scelta dal Master (vuota = italiano)
  languages_enabled: boolean; // lingue accese per tutti (spente: tutti in italiano, il Master può provarle)
};

export async function getSetting<K extends keyof Settings>(key: K, fallback: Settings[K]): Promise<Settings[K]> {
  const db = await getDb();
  const [row] = await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, key));
  return row ? (row.value as Settings[K]) : fallback;
}

export async function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  const db = await getDb();
  // il valore non può essere vuoto: "null" significa togliere l'impostazione
  if (value === null) {
    await db.delete(schema.appSettings).where(eq(schema.appSettings.key, key));
    return;
  }
  await db
    .insert(schema.appSettings)
    .values({ key, value })
    .onConflictDoUpdate({ target: schema.appSettings.key, set: { value } });
}

export function getExtraClosedDays() {
  return getSetting("extra_closed_days", []);
}

/** Orari dei prezzi scelti dal Master (con i valori predefiniti per le voci mancanti) */
export async function getMarketSchedule(): Promise<MarketSchedule> {
  return { ...DEFAULT_SCHEDULE, ...((await getSetting("market_schedule", null)) ?? {}) };
}
