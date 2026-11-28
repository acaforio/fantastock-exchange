import { after, type NextRequest } from "next/server";
import { planTick } from "@/lib/engine/run";
import { hasCronKey } from "@/lib/cron-auth";

// Sveglia esterna (cron-job.org): bussa ogni 15 minuti con la chiave segreta CRON_SECRET.
// Il sito decide cosa fare in base agli orari scelti dal Master (foto provvisorie, risultati ufficiali, ricontrolli).
export const maxDuration = 300; // il lavoro continua dopo la risposta, fino a 5 minuti

export async function GET(request: NextRequest) {
  if (!hasCronKey(request)) return Response.json({ ok: false, error: "Chiave mancante o sbagliata" }, { status: 401 });
  const { tasks, run } = await planTick(new Date());
  // si risponde subito alla sveglia; il lavoro (anche un minuto) prosegue dopo la risposta
  if (run) after(run);
  return Response.json({ ok: true, tasks: tasks.length ? tasks : ["niente da fare"] });
}
