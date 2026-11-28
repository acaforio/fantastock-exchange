"use server";

import { revalidatePath } from "next/cache";
import { requireMaster } from "@/lib/auth";
import { getNow, timeMachineEnabled } from "@/lib/clock";
import { getExtraClosedDays, setSetting } from "@/lib/settings";
import { runEngineNow } from "@/lib/engine/run";
import { addTradingDays, isTradingDay, nextTradingDay, nyInstant, nyParts } from "@/lib/calendar";
import type { EngineReport } from "@/lib/engine/engine";
import { getLocale, getTranslations } from "@/i18n/server";
import { renderText } from "@/lib/notice-text";

/** Il resoconto nella lingua del Master (il testo italiano resta la riserva) */
async function localized(report: EngineReport): Promise<EngineReport> {
  const locale = await getLocale();
  return report.text ? { ...report, message: renderText(locale, report.text) ?? report.message } : report;
}

export async function runEngineAction(): Promise<EngineReport> {
  await requireMaster();
  const report = await runEngineNow();
  revalidatePath("/", "layout");
  return localized(report);
}

const EVENING = 18 * 60; // 18:00 New York: Borsa chiusa e dati definitivi

/** Macchina del tempo: avanza alla sera del giorno di Borsa successivo (×N) ed esegue il motore */
export async function advanceDays(n: number): Promise<{ now: string; report: EngineReport }> {
  await requireMaster();
  if (!timeMachineEnabled()) throw new Error((await getTranslations("masterEngine"))("tmDisabled"));
  const [now, extra] = await Promise.all([getNow(), getExtraClosedDays()]);
  const { date, minutes } = nyParts(now);
  // se oggi è giorno di Borsa e non è ancora sera, il primo passo è "stasera"
  const first = isTradingDay(date, extra) && minutes < EVENING ? date : nextTradingDay(date, extra);
  const target = addTradingDays(first, Math.max(0, n - 1), extra);
  const next = nyInstant(target, EVENING);
  await setSetting("simulated_now", next.toISOString());
  const report = await runEngineNow();
  revalidatePath("/", "layout");
  return { now: next.toISOString(), report: await localized(report) };
}

export async function setSimulatedDate(_prev: unknown, formData: FormData): Promise<{ error?: string; ok?: boolean }> {
  await requireMaster();
  const t = await getTranslations("masterEngine");
  if (!timeMachineEnabled()) return { error: t("tmDisabled") };
  const date = String(formData.get("date") ?? "");
  const time = String(formData.get("time") ?? "12:00");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return { error: t("badDate") };
  const [h, m] = time.split(":").map(Number);
  await setSetting("simulated_now", nyInstant(date, h * 60 + m).toISOString());
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function resetClock() {
  await requireMaster();
  await setSetting("simulated_now", null);
  revalidatePath("/", "layout");
}

/** Giocatori finti con portafogli casuali per la sessione in ribilanciamento (solo prove) */
export async function addBots(count: number): Promise<{ error?: string; message?: string }> {
  await requireMaster();
  const t = await getTranslations("masterEngine");
  if (!timeMachineEnabled()) return { error: t("onlyTm") };
  const { getSessions } = await import("@/lib/season");
  const { getGameContext } = await import("@/lib/game-context");
  const { seasonState } = await import("@/lib/season-state");
  const { createBots } = await import("@/lib/bots");
  // stagione scelta in alto (con più stagioni aperte)
  const { season } = await getGameContext();
  if (!season || season.status === "finished") return { error: t("noSeason") };
  const state = seasonState(await getSessions(season.id), await getNow(), { fairTiming: season.fairTiming });
  if (!state.rebalance) return { error: t("rebalanceClosed") };
  const names = await createBots(state.rebalance.session.id, count, season.numStocks);
  revalidatePath("/", "layout");
  return { message: t("botsCreated", { list: names.join(", ") }) };
}

export async function removeBots(): Promise<{ message: string }> {
  await requireMaster();
  const { deleteBots } = await import("@/lib/bots");
  const n = await deleteBots();
  revalidatePath("/", "layout");
  return { message: (await getTranslations("masterEngine"))("botsRemoved", { n }) };
}
