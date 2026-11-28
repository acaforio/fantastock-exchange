import "server-only";
// ARENA: situazione dei portafogli per clan (Dashboard) e per membro della rosa (Portafoglio del Leader e dei compagni).
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getClans, getSeasonClans, type SeasonClan } from "./clans";
import { boughtSession, seasonState } from "./season-state";
import type { Season, Session } from "./season";

export { seasonLink } from "./messages";

export type MemberStatus = {
  userId: number;
  nickname: string;
  avatar: string;
  inGame: "live" | "penalty" | null; // portafoglio nella sessione in gara
  saved: boolean | null; // portafoglio registrato per la sessione in ribilanciamento (null = ribilanciamento chiuso)
  remindedAt: string | null; // ultimo sollecito del Leader per questa sessione
};

export type ClanStatus = { clan: SeasonClan["clan"]; excluded: boolean; members: MemberStatus[]; saved: number; total: number };

/**
 * Per ogni clan iscritto all'Arena: chi ha registrato il portafoglio della sessione in ribilanciamento e chi è in gara.
 * (Solo stati sì/no: le composizioni restano segrete, come sempre.)
 */
export async function getArenaRoster(season: Season, sessions: Session[], now: Date): Promise<{
  clans: ClanStatus[];
  notEnrolled: { id: number; name: string; logo: string }[];
  rebalance: Session | null;
  deadline: Date | null; // scadenza del ribilanciamento aperto
  racing: Session | null;
}> {
  const db = await getDb();
  const state = seasonState(sessions, now, { fairTiming: season.fairTiming });
  const rebalance = state.rebalance?.session ?? null;
  const racing = boughtSession(state.current, sessions);
  const [clans, approved] = await Promise.all([getSeasonClans(season.id), getClans(["approved"])]);
  const ids = [rebalance?.id, racing?.id].filter((x): x is number => x != null);
  const portfolios = ids.length
    ? await db
        .select({ id: schema.portfolios.id, sessionId: schema.portfolios.sessionId, userId: schema.portfolios.userId, status: schema.portfolios.status, origin: schema.portfolios.origin })
        .from(schema.portfolios)
        .where(inArray(schema.portfolios.sessionId, ids))
    : [];
  const filled = rebalance
    ? new Set(
        (
          await db
            .selectDistinct({ id: schema.portfolioItems.portfolioId })
            .from(schema.portfolioItems)
            .innerJoin(schema.portfolios, eq(schema.portfolios.id, schema.portfolioItems.portfolioId))
            .where(and(eq(schema.portfolios.sessionId, rebalance.id)))
        ).map((r) => r.id),
      )
    : new Set<number>();
  const reminders = rebalance
    ? await db.select().from(schema.appSettings).where(inArray(schema.appSettings.key, clans.flatMap((c) => c.roster.map((m) => remindKey(rebalance.id, m.userId)))))
    : [];

  const statusOf = (userId: number): Omit<MemberStatus, "nickname" | "avatar"> => {
    const draft = rebalance ? portfolios.find((p) => p.sessionId === rebalance.id && p.userId === userId) : undefined;
    const game = racing ? portfolios.find((p) => p.sessionId === racing.id && p.userId === userId) : undefined;
    return {
      userId,
      inGame: game && (game.status === "live" || game.status === "penalty") ? game.status : null,
      saved: rebalance ? !!draft && draft.origin === "submitted" && filled.has(draft.id) : null,
      remindedAt: rebalance ? ((reminders.find((r) => r.key === remindKey(rebalance.id, userId))?.value as string | undefined) ?? null) : null,
    };
  };

  return {
    rebalance,
    deadline: state.rebalance?.deadline ?? null,
    racing,
    clans: clans.map((c) => {
      const members = c.roster.map((m) => ({ ...statusOf(m.userId), nickname: m.nickname, avatar: m.avatar }));
      return { clan: c.clan, excluded: c.excluded, members, saved: members.filter((m) => m.saved).length, total: members.length };
    }),
    notEnrolled: approved.filter((a) => !clans.some((c) => c.clan.id === a.id)).map((a) => ({ id: a.id, name: a.name, logo: a.logo })),
  };
}

/** Chiave del sollecito (uno ogni ora per membro e sessione) */
export const remindKey = (sessionId: number, userId: number) => `sollecito:${sessionId}:${userId}`;
