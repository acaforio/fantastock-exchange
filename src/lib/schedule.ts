// Orari dei prezzi scelti dal Master (ora italiana) e cosa fare a ogni "bussata" della sveglia esterna (funzioni pure)
import { isTradingDay, marketCloseInstant, nyParts, type ClosedDays } from "./calendar";
import type { Tr } from "@/i18n/tr";

export type MarketSchedule = {
  officialTime: string; // risultati ufficiali della giornata (mai prima di 15 minuti dopo la chiusura di Wall Street)
  checkTimes: string[]; // ricontrolli dei prezzi (Yahoo a volte pubblica le chiusure in ritardo)
  closeWaitHours: number; // fine sessione: ore massime di attesa dei prezzi completi
};

export const DEFAULT_SCHEDULE: MarketSchedule = {
  officialTime: "22:30",
  checkTimes: ["10:00", "18:00"],
  closeWaitHours: 12,
};

export const MAX_TIMES = 3;
export const AFTER_CLOSE_MINUTES = 15; // risultati ufficiali: almeno 15 minuti dopo la chiusura di Wall Street
// Foto provvisorie: a ogni bussata (ogni 15 minuti) dei giorni di Borsa USA, dalle 09:00 (aprono le Borse europee)
// fino ai risultati ufficiali; tra la chiusura di Wall Street e i risultati ufficiali la foto ha già i prezzi di chiusura
export const LIVE_FROM = "09:00";
const CHECK_WINDOW = 180;

export type TickTask = { id: string; kind: "live" | "engine"; label: string };

const romeFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Rome",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  weekday: "short",
  hourCycle: "h23",
});

/** Data, minuti dalla mezzanotte e giorno della settimana in Italia */
export function romeParts(now: Date): { date: string; minutes: number; sunday: boolean } {
  const p = Object.fromEntries(romeFormatter.formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute), sunday: p.weekday === "Sun" };
}

export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
export const toHHMM = (minutes: number) => `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** Orario effettivo dei risultati ufficiali di oggi: quello del Master, ma non prima di 15 minuti dopo la chiusura di Wall Street */
export function officialMinutes(schedule: MarketSchedule, now: Date): number {
  const close = romeParts(marketCloseInstant(nyParts(now).date)).minutes; // 22:00, oppure 21:00 nelle settimane di cambio ora
  return Math.max(toMinutes(schedule.officialTime), close + AFTER_CLOSE_MINUTES);
}

/**
 * Cosa fare adesso: foto provvisoria (a ogni bussata, solo nei giorni di Borsa USA) ed esecuzioni del motore (risultati ufficiali e ricontrolli).
 * `done` = esecuzioni del motore già fatte oggi (identificativi); la foto non si segna, si rifà ogni volta. La domenica non si fa nulla.
 */
export function dueTasks(schedule: MarketSchedule, now: Date, done: readonly string[], extra?: ClosedDays): TickTask[] {
  const { minutes, sunday } = romeParts(now);
  if (sunday) return [];
  const tasks: TickTask[] = [];
  const add = (t: TickTask) => {
    if (!done.includes(t.id)) tasks.push(t);
  };
  if (isTradingDay(nyParts(now).date, extra)) {
    const official = officialMinutes(schedule, now);
    if (minutes >= official) add({ id: `ufficiale ${schedule.officialTime}`, kind: "engine", label: toHHMM(official) });
    else if (minutes >= toMinutes(LIVE_FROM)) tasks.push({ id: "live", kind: "live", label: toHHMM(minutes) });
  }
  for (const t of schedule.checkTimes) {
    const m = toMinutes(t);
    if (minutes >= m && minutes < m + CHECK_WINDOW) add({ id: `controllo ${t}`, kind: "engine", label: t });
  }
  return tasks;
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Controllo degli orari inseriti dal Master (frasi dal traduttore dell'area «schedule»; senza, la chiave della frase) */
export function validateSchedule(
  input: { officialTime: string; checkTimes: string[]; closeWaitHours: number },
  t?: Tr,
): { schedule: MarketSchedule } | { error: string } {
  const msg = (key: string, values?: Record<string, string | number>) => (t ? t(key, values) : key);
  const clean = (list: string[]) => [...new Set(list.map((t) => t.trim()).filter(Boolean))].sort();
  const checkTimes = clean(input.checkTimes);
  const officialTime = input.officialTime.trim();
  for (const t of [...checkTimes, officialTime]) if (!HHMM.test(t)) return { error: msg("badTime", { time: t }) };
  if (checkTimes.length > MAX_TIMES) return { error: msg("tooMany", { n: MAX_TIMES }) };
  if (toMinutes(officialTime) < 21 * 60) return { error: msg("tooEarly") };
  const hours = Number(input.closeWaitHours);
  if (!Number.isFinite(hours) || hours < 0 || hours > 48) return { error: msg("waitRange") };
  return { schedule: { officialTime, checkTimes, closeWaitHours: hours } };
}
