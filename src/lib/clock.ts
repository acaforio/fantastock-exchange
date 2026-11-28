import "server-only";
import { nyParts } from "./calendar";
import { getSetting } from "./settings";

export function timeMachineEnabled() {
  return process.env.ENABLE_TIME_MACHINE === "true";
}

/** Ora del gioco: quella reale, oppure quella impostata con la macchina del tempo (solo prove) */
export async function getNow(): Promise<Date> {
  if (timeMachineEnabled()) {
    const simulated = await getSetting("simulated_now", null);
    if (simulated) return new Date(simulated);
  }
  return new Date();
}

/** Data di oggi a New York (YYYY-MM-DD) */
export async function getTodayNY(): Promise<string> {
  return nyParts(await getNow()).date;
}
