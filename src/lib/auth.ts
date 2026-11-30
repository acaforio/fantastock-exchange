import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { readSession } from "./session";
import { passwordVersion } from "./password-version";

export type CurrentUser = typeof schema.users.$inferSelect;

// Utente collegato (una sola lettura dal database per richiesta)
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await readSession();
  if (!session) return null;
  const db = await getDb();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, session.uid));
  if (!user || user.blocked) return null;
  // password cambiata dopo l'accesso: il biglietto vecchio non vale più (i biglietti nati prima della 3.3 non hanno la versione)
  if (session.pv && session.pv !== passwordVersion(user.passwordHash)) return null;
  return user;
});

/**
 * Utente collegato, altrimenti al login. Chi ha una password temporanea (reset del Master) viene
 * mandato a cambiarla: il controllo è qui perché ogni pagina lo esegue (le pagine vengono preparate
 * in parallelo alla cornice, quindi i controlli nel layout da soli non bastano).
 */
export async function requireUser(opts: { allowTempPassword?: boolean } = {}): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword && !opts.allowTempPassword) redirect("/cambia-password");
  return user;
}

export async function requireMaster(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "master") redirect("/");
  return user;
}

/** Master o giocatore «Privilege» (crea e gestisce le proprie stagioni); gli altri tornano alla Dashboard */
export async function requireSeasonCreator(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "master" && !user.privileged) redirect("/");
  return user;
}
