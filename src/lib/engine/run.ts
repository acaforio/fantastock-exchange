import "server-only";
import { getDb } from "@/db";
import { getNow, timeMachineEnabled } from "../clock";
import { getExtraClosedDays, getMarketSchedule, getSetting, setSetting } from "../settings";
import { dueTasks, romeParts, toHHMM } from "../schedule";
import { runEngine, type EngineReport } from "./engine";
import { fetchYahooHistory, fetchYahooQuotes } from "./history";
import { takeLivePhoto, type LivePhotoResult } from "./live";
import { fetchFactorStocks } from "./factor-data";
import { prepareFactorTeam } from "./factors";
import { REMINDER_FROM_MINUTES, sendDeadlineReminders } from "./reminders";
import { italianText, tx } from "../notice-text";

/** Esecuzione del motore dall'app (pulsante del Master, sveglia esterna o macchina del tempo) */
export async function runEngineNow(): Promise<EngineReport> {
  const [db, now, extra, schedule] = await Promise.all([getDb(), getNow(), getExtraClosedDays(), getMarketSchedule()]);
  // con la macchina del tempo non c'è la sveglia notturna: le composizioni del Factor Team che mancano si preparano adesso
  if (timeMachineEnabled()) await prepareFactors(db, now, extra, true);
  // online si aspettano i prezzi completi prima di chiudere una sessione; con la macchina del tempo no
  return runEngine({ db, now, extra, fetchHistory: fetchYahooHistory, closeWaitHours: timeMachineEnabled() ? 0 : schedule.closeWaitHours });
}

/** Composizioni del Factor Team (se servono): mai bloccante */
async function prepareFactors(db: Awaited<ReturnType<typeof getDb>>, now: Date, extra: Awaited<ReturnType<typeof getExtraClosedDays>>, force = false) {
  try {
    await prepareFactorTeam({ db, now, extra, force, fetchStocks: fetchFactorStocks });
  } catch (err) {
    console.error("Factor Team:", (err as Error).message);
  }
}

/** Foto provvisoria dei prezzi adesso (orario della sveglia o pulsante del Master) */
export async function takeLivePhotoNow(label?: string): Promise<LivePhotoResult> {
  if (timeMachineEnabled() && (await getSetting("simulated_now", null))) {
    const text = tx("photoLog.timeMachine");
    return { ok: false, taken: false, message: italianText(text), text };
  }
  const [db, extra] = await Promise.all([getDb(), getExtraClosedDays()]);
  const now = new Date();
  return takeLivePhoto({ db, now, extra, fetchQuotes: fetchYahooQuotes, label: label ?? toHHMM(romeParts(now).minutes) });
}

export type LastRun = EngineReport & { at: string; simulatedNow: string };

export async function getLastRun(): Promise<LastRun | null> {
  return (await getSetting("engine_last_run", null)) as LastRun | null;
}

/**
 * Una "bussata" della sveglia esterna (cron-job.org): decide cosa fare in base agli orari del Master.
 * Restituisce le attività da fare e la funzione che le esegue (da lanciare dopo aver risposto, con `after`).
 */
export async function planTick(now: Date): Promise<{ tasks: string[]; run: (() => Promise<void>) | null }> {
  if (timeMachineEnabled() && (await getSetting("simulated_now", null))) return { tasks: [], run: null };
  const [schedule, state, extra] = await Promise.all([
    getMarketSchedule(),
    getSetting("scheduler_state", null),
    getExtraClosedDays(),
    setSetting("scheduler_ping", now.toISOString()), // per il pannello Master: la sveglia funziona
  ]);
  const today = romeParts(now).date;
  const done = state?.date === today ? state.done : [];
  const tasks = dueTasks(schedule, now, done, extra);
  // promemoria della scadenza (dalle 12:00 italiane del giorno di scadenza, una volta per sessione): mai bloccante
  const reminders = async () => {
    try {
      await sendDeadlineReminders(await getDb(), now);
    } catch (err) {
      console.error("Promemoria della scadenza:", (err as Error).message);
    }
  };
  if (!tasks.length) {
    const run = async () => {
      if (romeParts(now).minutes >= REMINDER_FROM_MINUTES) await reminders();
      await prepareFactors(await getDb(), now, extra);
    };
    return { tasks: [], run };
  }
  // esecuzioni del motore segnate subito come fatte: una bussata successiva non le ripete (la foto invece si rifà a ogni bussata)
  const engineIds = tasks.filter((t) => t.kind === "engine").map((t) => t.id);
  if (engineIds.length) await setSetting("scheduler_state", { date: today, done: [...done, ...engineIds] });
  const run = async () => {
    // registro per il pannello Master: le esecuzioni del motore (rare) separate dalle foto (ogni 15 minuti)
    if (engineIds.length) {
      const { message, text } = await runEngineNow();
      await setSetting("scheduler_last", { at: new Date().toISOString(), tasks: engineIds, results: [`Motore: ${message}`], texts: text ? [text] : [] });
    }
    const live = tasks.find((t) => t.kind === "live");
    if (live) {
      const photo = await takeLivePhotoNow(live.label);
      await setSetting("scheduler_photo", { at: new Date().toISOString(), result: photo.message, text: photo.text ?? null });
    }
    await reminders();
    // non insieme al motore (il tempo a disposizione è uno solo): ci pensa la bussata dopo
    if (!engineIds.length) await prepareFactors(await getDb(), now, extra);
  };
  return { tasks: tasks.map((t) => (t.kind === "live" ? `foto ${t.label}` : t.id)), run };
}
