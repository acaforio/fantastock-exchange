"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getNow } from "@/lib/clock";
import { getOpenSeasonById, getSessions } from "@/lib/season";
import { SEASON_COOKIE } from "@/lib/game-context";
import { internalPath } from "@/lib/internal-path";
import { getTranslations } from "@/i18n/server";

export type EntryResult = { ok?: boolean; error?: string; message?: string } | undefined;

/** «Partecipo»: iscrizione a una stagione aperta (dopo l'acquisto della 1ª sessione si entra dalla successiva, come ogni iscritto in ritardo) */
export async function joinSeason(_prev: EntryResult, formData: FormData): Promise<EntryResult> {
  const user = await requireUser();
  const t = await getTranslations("seasonEntry");
  if (user.role === "master") return { error: t("errors.master") };
  const season = await getOpenSeasonById(Number(formData.get("seasonId")));
  if (!season) return { error: t("errors.closed") };
  if (!season.enrollment) return { error: t("errors.noEnrollment") };
  if (season.mode === "arena") return { error: t("errors.arenaJoin") };
  const sessions = await getSessions(season.id);
  if (!sessions.some((s) => s.status === "upcoming")) return { error: t("errors.tooLate") };
  const db = await getDb();
  // ora del gioco (con la macchina del tempo conta l'ora simulata, come per le scadenze)
  await db.insert(schema.seasonEntries).values({ seasonId: season.id, userId: user.id, joinedAt: await getNow() }).onConflictDoNothing();
  await rememberSeason(season.id);
  revalidatePath("/", "layout");
  // «Partecipa» porta subito al portafoglio di quella stagione
  redirect("/portafoglio");
}

/** «Ritirati»: possibile solo finché non si è entrati in gara (nessun portafoglio comprato); le bozze si cancellano */
export async function leaveSeason(_prev: EntryResult, formData: FormData): Promise<EntryResult> {
  const user = await requireUser();
  const t = await getTranslations("seasonEntry");
  const season = await getOpenSeasonById(Number(formData.get("seasonId")));
  if (!season || !season.enrollment) return { error: t("errors.closed") };
  if (season.mode === "arena") return { error: t("errors.arenaLeave") };
  const sessions = await getSessions(season.id);
  const db = await getDb();
  const ids = sessions.map((s) => s.id);
  const mine = ids.length
    ? await db
        .select({ id: schema.portfolios.id, status: schema.portfolios.status })
        .from(schema.portfolios)
        .where(and(eq(schema.portfolios.userId, user.id), inArray(schema.portfolios.sessionId, ids)))
    : [];
  if (mine.some((p) => p.status !== "draft")) {
    return { error: t("errors.alreadyRacing") };
  }
  await db.transaction(async (tx) => {
    if (mine.length) await tx.delete(schema.portfolios).where(and(eq(schema.portfolios.userId, user.id), inArray(schema.portfolios.sessionId, ids), ne(schema.portfolios.status, "live")));
    await tx.delete(schema.seasonEntries).where(and(eq(schema.seasonEntries.seasonId, season.id), eq(schema.seasonEntries.userId, user.id)));
  });
  revalidatePath("/", "layout");
  return { ok: true, message: t("left", { name: season.name }) };
}

/** Sceglie la stagione e apre una pagina (schede delle stagioni, «Portafoglio →» in Dashboard); solo indirizzi interni */
export async function goToSeason(seasonId: number, path: string) {
  await requireUser();
  await rememberSeason(seasonId);
  revalidatePath("/", "layout");
  redirect(internalPath(path));
}

async function rememberSeason(seasonId: number) {
  (await cookies()).set(SEASON_COOKIE, String(seasonId), { sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
}
