// TAKE PROFIT ARENA nel motore: quorum alla scadenza del 1° portafoglio e vincitore a fine stagione.
// Nessun modulo "server-only": il motore gira anche da GitHub Actions.
import { newsParts, tx } from "../notice-text";
import { and, eq, inArray } from "drizzle-orm";
import { schema, type DB } from "@/db";
import { arenaPlayerWinner, clanContributions, clansAtStart, topContributors } from "../arena";
import { masterIds, notify } from "../messages";

type Season = typeof schema.seasons.$inferSelect;
type Session = typeof schema.sessions.$inferSelect;


async function seasonRosters(db: DB, season: Season) {
  const clans = await db
    .select({ clan: schema.clans, excluded: schema.seasonClans.excluded })
    .from(schema.seasonClans)
    .innerJoin(schema.clans, eq(schema.clans.id, schema.seasonClans.clanId))
    .where(eq(schema.seasonClans.seasonId, season.id));
  const entries = await db.select().from(schema.seasonEntries).where(eq(schema.seasonEntries.seasonId, season.id));
  return clans.map((c) => ({ ...c, entries: entries.filter((e) => e.clanId === c.clan.id) }));
}

/**
 * Alla scadenza del 1° portafoglio (prima dell'acquisto): i clan sotto il quorum restano fuori (senza penalità);
 * con meno di 2 clan validi l'Arena non parte (stato `noquorum`: il Master la rilancia o la elimina).
 */
export async function arenaKickoff(db: DB, season: Season, closeAt: Date): Promise<boolean> {
  const all = (await seasonRosters(db, season)).filter((c) => !c.excluded);
  const rosters = all.map((c) => ({ ...c, clanId: c.clan.id, size: c.entries.filter((e) => e.joinedAt <= closeAt).length }));
  const { valid, excluded, starts } = clansAtStart(rosters, season.arenaQuorumPct);
  const leaders = all.map((c) => c.clan.leaderId).filter((id): id is number => id != null);

  if (!starts) {
    await db.update(schema.seasons).set({ status: "noquorum" }).where(eq(schema.seasons.id, season.id));
    await db.insert(schema.events).values({
      seasonId: season.id,
      type: "arena",
      ...newsParts(tx("news.arenaNoStart", { season: season.name, n: valid.length })),
    });
    // anche a chi l'ha creata (giocatore «Privilege»), che può rilanciarla
    await notify(db, [...(await masterIds(db)), ...leaders, ...(season.createdBy ? [season.createdBy] : [])], {
      kind: "arena",
      seasonId: season.id,
      text: tx("notices.arenaNoQuorum", { season: season.name, n: valid.length }),
      link: "/clan",
    });
    return false;
  }

  for (const c of excluded) {
    await db.update(schema.seasonClans).set({ excluded: true }).where(and(eq(schema.seasonClans.seasonId, season.id), eq(schema.seasonClans.clanId, c.clan.id)));
    await db.delete(schema.seasonEntries).where(and(eq(schema.seasonEntries.seasonId, season.id), eq(schema.seasonEntries.clanId, c.clan.id)));
    await notify(db, c.entries.map((e) => e.userId), {
      kind: "arena",
      seasonId: season.id,
      clanId: c.clan.id,
      text: tx("notices.clanExcluded", { clan: c.clan.name, season: season.name, size: c.size }),
      link: `/clan/${c.clan.id}`,
    });
  }
  await db.insert(schema.events).values({
    seasonId: season.id,
    type: "arena",
    ...newsParts(
      tx("news.arenaStart", {
        list: { join: valid.map((c) => ({ k: "noticeParts.clanSize", p: { clan: c.clan.name, size: c.size } })) },
        out: excluded.length ? { k: "noticeParts.outQuorum", p: { list: excluded.map((c) => c.clan.name).join(", ") } } : "",
      }),
    ),
  });
  return true;
}

/**
 * Fine dell'Arena: vince solo il clan col Fondo migliore; con lui i Top 3 Contributors (nessun 2° né 3° posto tra i clan).
 * Nella classifica individuale (solo performance) vince solo il miglior giocatore; chi è in penalità nell'ultima sessione non vince.
 */
export async function announceArenaWinner(db: DB, season: Season, sessions: Session[], nick: (id: number) => string) {
  const clans = (await seasonRosters(db, season)).filter((c) => !c.excluded);
  const ids = sessions.map((s) => s.id);
  if (!clans.length || !ids.length) return;
  const results = await db.select().from(schema.sessionResults).where(inArray(schema.sessionResults.sessionId, ids));
  const ordered = [...sessions].sort((a, b) => a.number - b.number);
  const lastPortfolios = await db
    .select({ userId: schema.portfolios.userId, status: schema.portfolios.status })
    .from(schema.portfolios)
    .where(eq(schema.portfolios.sessionId, ordered.at(-1)!.id));
  const funds = clans
    .map((c) => {
      const roster = new Set(c.entries.map((e) => e.userId));
      const perSession = ordered.map((s) =>
        results.filter((r) => r.sessionId === s.id && roster.has(r.userId)).map((r) => ({ userId: r.userId, startValue: r.startValue, endValue: r.endValue })),
      );
      const { byUser, fundReturn } = clanContributions(perSession);
      const own = (userId: number) => perSession.reduce((g, ms) => g * ((ms.find((m) => m.userId === userId)?.endValue ?? 1) / (ms.find((m) => m.userId === userId)?.startValue ?? 1)), 1) - 1;
      const members = c.entries.map((e) => ({ userId: e.userId, contribution: byUser.get(e.userId) ?? 0, ownReturn: own(e.userId), joinedAt: e.joinedAt.getTime() }));
      const top = topContributors(members);
      return { ...c, fundReturn, top, members };
    })
    .sort((a, b) => b.fundReturn - a.fundReturn);
  const winner = funds[0];
  const best = arenaPlayerWinner(
    funds.flatMap((f) => f.members.map((m) => ({ ...m, clanName: f.clan.name, penalty: lastPortfolios.find((p) => p.userId === m.userId)?.status !== "live" }))),
  );
  const bestParams = best ? { nick: nick(best.userId), clan: best.clanName, pct: { pct: best.ownReturn } } : null;
  const top = winner.top.map((t, i) => ({ k: "noticeParts.contributor", p: { medal: ["🥇", "🥈", "🥉"][i], nick: nick(t.userId), pts: { dec: t.contribution * 100 } } }));
  await db.insert(schema.events).values({
    seasonId: season.id,
    type: "champion",
    ...newsParts(
      tx("news.arenaEnd", {
        clan: winner.clan.name,
        pct: { pct: winner.fundReturn },
        top: { join: top },
        best: bestParams ? { k: "noticeParts.arenaBestNews", p: bestParams } : "",
      }),
    ),
  });
  await notify(
    db,
    funds.flatMap((f) => f.entries.map((e) => e.userId)),
    {
      kind: "arena",
      seasonId: season.id,
      clanId: winner.clan.id,
      text: tx("notices.arenaWinner", {
        clan: winner.clan.name,
        pct: { pct: winner.fundReturn },
        season: season.name,
        top: { join: top, sep: ", " },
        best: bestParams ? { k: "noticeParts.arenaBest", p: bestParams } : "",
      }),
      link: "/albo-doro",
    },
  );
}
