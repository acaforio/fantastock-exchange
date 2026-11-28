import { asc, desc, eq, sql } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { getDb, schema } from "@/db";
import { hasCronKey } from "@/lib/cron-auth";
import { getGameContext } from "@/lib/game-context";
import { getPerformance, getPortfolio, getSessionEntries } from "@/lib/portfolio";
import { getDailyWinners, getSeasonSeries, getSeasonStandings, getSessionStandings } from "@/lib/standings";
import { getMyCards } from "@/lib/cards";
import { yahoo } from "@/lib/yahoo";

// Diagnosi della velocità (protetta dalla chiave della sveglia): misura le letture di dashboard e classifiche.
// Restituisce solo tempi e conteggi, nessun dato dei giocatori. Ogni passo viene scritto appena finisce:
// se qualcosa resta appeso, l'ultima riga ricevuta dice dove.
const bootedAt = Date.now();
let calls = 0;

export async function GET(request: NextRequest) {
  if (!hasCronKey(request)) return Response.json({ ok: false, error: "Chiave mancante o sbagliata" }, { status: 401 });
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const write = (line: string) => controller.enqueue(encoder.encode(`${line}\n`));
      try {
        write(`regione ${process.env.VERCEL_REGION ?? "locale"}`);
        await measure(write);
      } catch (err) {
        write(`ERRORE ${(err as Error).message}`);
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

async function measure(write: (line: string) => void) {
  calls++;
  const t: Record<string, number | string> = { istanzaNuova: calls === 1 ? "sì" : "no", etaIstanzaSecondi: Math.round((Date.now() - bootedAt) / 1000) };
  write(`istanza nuova: ${t.istanzaNuova} · età ${t.etaIstanzaSecondi} s`);
  const time = async <T,>(label: string, fn: () => Promise<T>): Promise<T> => {
    const s = performance.now();
    write(`… ${label}`);
    try {
      return await fn();
    } finally {
      t[label] = Math.round(performance.now() - s);
      write(`✓ ${label}: ${t[label]} ms`);
    }
  };

  const db = await time("connessioneDb", () => getDb());
  for (let i = 1; i <= 3; i++) await time(`pingDb${i}`, () => db.execute(sql`select 1`));
  const ctx = await time("contestoGioco", () => getGameContext());
  if (!ctx.season) return write("nessuna stagione");
  const season = ctx.season;
  const [master] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.role, "master")).orderBy(asc(schema.users.id)).limit(1);
  const userId = master?.id ?? 0;
  const shown = ctx.bought;

  const total = performance.now();
  await time("dashboardInParallelo", () =>
    Promise.all([
      shown ? time("portafoglioEPerformance", async () => {
        const p = await getPortfolio(shown.id, userId);
        return p ? getPerformance(p, ctx.upTo, { live: true }) : null;
      }) : null,
      ctx.focus ? time("classificaSessione", () => getSessionStandings(season, ctx.focus!, ctx.upTo, { live: true })) : null,
      time("carte", () => getMyCards(userId, season.id, ctx.sessions, ctx.now, ctx.extra, season.fairTiming)),
      ctx.state?.current && ctx.racing ? time("portafogliInGara", () => getSessionEntries(ctx.racing!.id, userId)) : null,
      time("notizie", () => db.select().from(schema.events).where(eq(schema.events.seasonId, season.id)).orderBy(desc(schema.events.id)).limit(8)),
    ]),
  );
  if (ctx.focus) {
    const rows = await time("classificheSessione", () => getSessionStandings(season, ctx.focus!, ctx.upTo, { live: true }));
    await time("toroDelGiorno", () => getDailyWinners(season, ctx.focus!, ctx.upTo));
    await time("classificaStagione", () => getSeasonStandings(season, ctx.sessions, rows, ctx.racing?.id ?? null));
    await time("graficoStagione", () => getSeasonSeries(season, ctx.sessions, ctx.upTo));
    t.giocatori = rows.length;
  }
  t.totaleLetture = Math.round(performance.now() - total);
  await time("yahooNastroQuotazioni", () => yahoo().quote(["^GSPC", "AAPL", "ENI.MI"], {}, { validateResult: false }).catch(() => null));
  write(`FINE ${JSON.stringify(t)}`);
}
