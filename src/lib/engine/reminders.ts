// PROMEMORIA DELLA SCADENZA: il giorno della scadenza del portafoglio, dalle 12:00 italiane, un messaggio
// a chi gioca e non l'ha ancora registrato. Una sola volta per sessione; mai bloccante per la sveglia.
import { tx } from "../notice-text";
import { and, eq, inArray } from "drizzle-orm";
import { schema, type DB } from "@/db";
import { seasonState } from "../season-state";
import { romeParts } from "../schedule";
import { getSetting, setSetting } from "./engine";
import { notify, seasonLink } from "../messages";

export const REMINDER_FROM_MINUTES = 12 * 60;

export async function sendDeadlineReminders(db: DB, now: Date): Promise<number> {
  const today = romeParts(now);
  if (today.minutes < REMINDER_FROM_MINUTES) return 0;
  const seasons = await db.select().from(schema.seasons).where(inArray(schema.seasons.status, ["scheduled", "active"]));
  let sent = 0;
  for (const season of seasons) {
    const sessions = await db.select().from(schema.sessions).where(eq(schema.sessions.seasonId, season.id));
    const rebalance = seasonState(sessions, now, { fairTiming: season.fairTiming }).rebalance;
    if (!rebalance || romeParts(rebalance.deadline).date !== today.date) continue;
    const session = rebalance.session;
    const key = `reminder:${session.id}`;
    if (await getSetting(db, key)) continue;
    await setSetting(db, key, now.toISOString()); // prima di inviare: mai due volte, anche se qualcosa va storto

    // chi gioca: gli iscritti (stagioni con iscrizione), altrimenti alla 1ª sessione tutti i giocatori e poi chi è in gara
    const users = await db.select({ id: schema.users.id, role: schema.users.role, blocked: schema.users.blocked }).from(schema.users);
    const active = new Set(users.filter((u) => u.role !== "master" && !u.blocked).map((u) => u.id));
    let players: number[];
    if (season.enrollment) {
      const entries = await db.select({ userId: schema.seasonEntries.userId }).from(schema.seasonEntries).where(eq(schema.seasonEntries.seasonId, season.id));
      players = entries.map((e) => e.userId);
    } else if (session.number === 1) {
      players = [...active];
    } else {
      const prev = sessions.find((s) => s.number === session.number - 1);
      const racing = prev ? await db.select({ userId: schema.portfolios.userId }).from(schema.portfolios).where(eq(schema.portfolios.sessionId, prev.id)) : [];
      players = racing.map((r) => r.userId);
    }
    const saved = await db
      .selectDistinct({ userId: schema.portfolios.userId })
      .from(schema.portfolios)
      .innerJoin(schema.portfolioItems, eq(schema.portfolioItems.portfolioId, schema.portfolios.id))
      .where(and(eq(schema.portfolios.sessionId, session.id), eq(schema.portfolios.origin, "submitted")));
    const done = new Set(saved.map((s) => s.userId));
    const targets = players.filter((id) => active.has(id) && !done.has(id));
    sent += await notify(db, targets, {
      kind: "scadenza",
      seasonId: season.id,
      text: tx(session.number === 1 ? "notices.reminderFirst" : "notices.reminder", {
        season: season.name,
        time: { time: rebalance.deadline.toISOString() },
        n: session.number,
        pct: { num: season.missingPenaltyPct },
      }),
      link: seasonLink(season.id, "/portafoglio"),
    });
  }
  return sent;
}
