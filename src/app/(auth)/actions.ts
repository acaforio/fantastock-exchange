"use server";

import bcrypt from "bcryptjs";
import { z } from "zod";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { count, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createSession, deleteSession } from "@/lib/session";
import { isValidAvatar } from "@/lib/avatars";
import { requireUser } from "@/lib/auth";
import { nicknameSchema, passwordSchema, type FormState } from "@/lib/validation";
import { isLocale, LOCALE_COOKIE } from "@/i18n/locales";
import { getTranslations } from "@/i18n/server";

type AuthT = Awaited<ReturnType<typeof getTranslations<"auth">>>;

/** Messaggio di un controllo dei campi (chiave del dizionario) nella lingua di chi ha scritto */
function issueText(t: AuthT, message: string): string {
  const key = message as Parameters<AuthT>[0];
  return t.has(key) ? t(key) : message;
}

export async function register(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({ nickname: nicknameSchema, password: passwordSchema, password2: z.string(), avatar: z.string() })
    .safeParse(Object.fromEntries(formData));
  const values = { nickname: String(formData.get("nickname") ?? "") };
  const t = await getTranslations("auth");
  if (!parsed.success) return { error: issueText(t, parsed.error.issues[0].message), values };
  const { nickname, password, password2, avatar } = parsed.data;
  if (password !== password2) return { error: t("errors.passwordMismatch"), values };
  if (!isValidAvatar(avatar)) return { error: t("errors.chooseAvatar"), values };

  const db = await getDb();
  const nicknameLower = nickname.toLowerCase();
  const [existing] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.nicknameLower, nicknameLower));
  if (existing) return { error: t("errors.nicknameTaken"), values };

  const cookieLocale = (await cookies()).get(LOCALE_COOKIE)?.value;
  const chosenLocale = isLocale(cookieLocale) ? cookieLocale : null;
  // Il primo giocatore registrato diventa il Master
  const [{ n }] = await db.select({ n: count() }).from(schema.users);
  const [user] = await db
    .insert(schema.users)
    .values({
      nickname,
      nicknameLower,
      passwordHash: await bcrypt.hash(password, 10),
      avatar,
      role: n === 0 ? "master" : "player",
      // lingua scelta con l'icona 🌐 prima di iscriversi: resta nell'account
      locale: chosenLocale,
    })
    .returning({ id: schema.users.id });

  await createSession(user.id);
  redirect("/");
}

const MAX_FAILED_LOGINS = 8;
const LOCK_MINUTES = 15;

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const typed = String(formData.get("nickname") ?? "").trim();
  const nickname = typed.toLowerCase();
  const password = String(formData.get("password") ?? "");
  const values = { nickname: typed };
  const t = await getTranslations("auth");
  if (!nickname || !password) return { error: t("errors.missingCredentials"), values };

  const db = await getDb();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.nicknameLower, nickname));
  const now = new Date();
  if (user?.loginLockedUntil && user.loginLockedUntil > now) {
    const minutes = Math.ceil((user.loginLockedUntil.getTime() - now.getTime()) / 60_000);
    return { error: t("errors.locked", { minutes }), values };
  }
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    if (user) {
      // dopo MAX_FAILED_LOGINS errori di fila l'accesso a quell'account si sospende per LOCK_MINUTES
      const failed = user.failedLogins + 1;
      const lock = failed >= MAX_FAILED_LOGINS;
      await db
        .update(schema.users)
        .set({ failedLogins: lock ? 0 : failed, loginLockedUntil: lock ? new Date(now.getTime() + LOCK_MINUTES * 60_000) : null })
        .where(eq(schema.users.id, user.id));
    }
    // attesa dopo un tentativo sbagliato: frena chi prova a indovinare le password a raffica
    await new Promise((r) => setTimeout(r, 800));
    return { error: t("errors.wrongCredentials"), values };
  }
  if (user.blocked) return { error: t("errors.blocked"), values };
  if (user.failedLogins > 0 || user.loginLockedUntil)
    await db.update(schema.users).set({ failedLogins: 0, loginLockedUntil: null }).where(eq(schema.users.id, user.id));

  await createSession(user.id);
  redirect(user.mustChangePassword ? "/cambia-password" : "/");
}

export async function logout() {
  await deleteSession();
  redirect("/login");
}

export async function changePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser({ allowTempPassword: true });
  const current = String(formData.get("current") ?? "");
  const parsed = passwordSchema.safeParse(formData.get("password"));
  const t = await getTranslations("auth");
  if (!parsed.success) return { error: issueText(t, parsed.error.issues[0].message) };
  if (parsed.data !== formData.get("password2")) return { error: t("errors.passwordMismatch") };
  if (!(await bcrypt.compare(current, user.passwordHash))) {
    return { error: t("errors.wrongCurrentPassword") };
  }
  const db = await getDb();
  await db
    .update(schema.users)
    .set({ passwordHash: await bcrypt.hash(parsed.data, 10), mustChangePassword: false })
    .where(eq(schema.users.id, user.id));
  redirect("/");
}
