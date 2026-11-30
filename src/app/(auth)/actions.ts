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
import { getI18nSettings, getLocale, getTranslations } from "@/i18n/server";
import { cleanQuestion, failedRecovery, normalizeAnswer, recoveryWait, secretProblem } from "@/lib/recovery";
import { masterIds, notify } from "@/lib/messages";
import { tx } from "@/lib/notice-text";

type AuthT = Awaited<ReturnType<typeof getTranslations<"auth">>>;

/** Messaggio di un controllo dei campi (chiave del dizionario) nella lingua di chi ha scritto */
function issueText(t: AuthT, message: string): string {
  const key = message as Parameters<AuthT>[0];
  return t.has(key) ? t(key) : message;
}

export async function register(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({
      nickname: nicknameSchema,
      password: passwordSchema,
      password2: z.string(),
      avatar: z.string(),
      secretQuestion: z.string().default(""),
      secretAnswer: z.string().default(""),
    })
    .safeParse(Object.fromEntries(formData));
  const values = {
    nickname: String(formData.get("nickname") ?? ""),
    secretQuestion: String(formData.get("secretQuestion") ?? ""),
    secretAnswer: String(formData.get("secretAnswer") ?? ""),
  };
  const t = await getTranslations("auth");
  if (!parsed.success) return { error: issueText(t, parsed.error.issues[0].message), values };
  const { nickname, password, password2, avatar, secretQuestion, secretAnswer } = parsed.data;
  if (password !== password2) return { error: t("errors.passwordMismatch"), values };
  // domanda segreta obbligatoria: è l'unico modo di riprendersi l'account senza il Master
  const secretIssue = secretProblem(secretQuestion, secretAnswer, password);
  if (secretIssue) return { error: issueText(t, secretIssue), values };
  if (!isValidAvatar(avatar)) return { error: t("errors.chooseAvatar"), values };

  const db = await getDb();
  const nicknameLower = nickname.toLowerCase();
  const [existing] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.nicknameLower, nicknameLower));
  if (existing) return { error: t("errors.nicknameTaken"), values };

  const cookieLocale = (await cookies()).get(LOCALE_COOKIE)?.value;
  // lingua in cui ha visto la registrazione (icona 🌐 o, con le lingue accese, l'inglese delle pagine pubbliche): resta dopo l'accesso
  const settings = await getI18nSettings();
  const chosenLocale = isLocale(cookieLocale) ? cookieLocale : settings.enabled ? await getLocale() : null;
  // Il primo giocatore registrato diventa il Master
  const [{ n }] = await db.select({ n: count() }).from(schema.users);
  const passwordHash = await bcrypt.hash(password, 10);
  const [user] = await db
    .insert(schema.users)
    .values({
      nickname,
      nicknameLower,
      passwordHash,
      avatar,
      role: n === 0 ? "master" : "player",
      // dalla 3.2 ogni giocatore nasce «Privilege» (può creare stagioni): il Master glielo può togliere
      privileged: true,
      // lingua scelta con l'icona 🌐 prima di iscriversi: resta nell'account
      locale: chosenLocale,
      secretQuestion: cleanQuestion(secretQuestion),
      secretAnswerHash: await bcrypt.hash(normalizeAnswer(secretAnswer), 10),
    })
    .returning({ id: schema.users.id });
  // il sito è pubblico: il Master sa chi si è iscritto (e può togliergli il Privilege, bloccarlo o eliminarlo)
  if (n > 0) await notify(db, await masterIds(db), { kind: "account", text: tx("notices.newPlayer", { nick: nickname }), link: "/master/giocatori" });

  await createSession(user.id, passwordHash);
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

  await createSession(user.id, user.passwordHash);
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
  const passwordHash = await bcrypt.hash(parsed.data, 10);
  await db.update(schema.users).set({ passwordHash, mustChangePassword: false }).where(eq(schema.users.id, user.id));
  // biglietto nuovo per chi ha cambiato la password; quelli aperti altrove (con la password vecchia) non valgono più
  await createSession(user.id, passwordHash);
  redirect("/");
}

// ── Password dimenticata (domanda segreta) ──────────────────────────────────────────────

export type RecoveryState = { error?: string; nickname?: string; question?: string; done?: boolean } | undefined;

/** Utente da recuperare: senza domanda (account nati prima della 3.1) o inesistente → stessa risposta */
async function recoveryTarget(typed: string) {
  const db = await getDb();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.nicknameLower, typed.trim().toLowerCase()));
  return { db, user: user?.secretQuestion && user.secretAnswerHash ? user : null };
}

/** Passo 1: nickname → la sua domanda segreta */
export async function recoveryQuestion(_prev: RecoveryState, formData: FormData): Promise<RecoveryState> {
  const typed = String(formData.get("nickname") ?? "").trim();
  const t = await getTranslations("auth");
  if (!typed) return { error: t("errors.missingNickname") };
  const { user } = await recoveryTarget(typed);
  if (!user) return { error: t("errors.noQuestion"), nickname: typed };
  if (user.blocked) return { error: t("errors.blocked"), nickname: typed };
  const wait = recoveryWait(user.recoveryLockedUntil, new Date());
  if (wait) return { error: t("errors.recoveryLocked", { minutes: wait }), nickname: typed };
  return { nickname: user.nickname, question: user.secretQuestion ?? "" };
}

/** Passo 2: risposta giusta → password nuova, accesso fatto, avviso al Master e al giocatore */
export async function recoverPassword(_prev: RecoveryState, formData: FormData): Promise<RecoveryState> {
  const typed = String(formData.get("nickname") ?? "").trim();
  const answer = String(formData.get("answer") ?? "");
  const t = await getTranslations("auth");
  const { db, user } = await recoveryTarget(typed);
  if (!user) return { error: t("errors.noQuestion") };
  const keep = { nickname: user.nickname, question: user.secretQuestion ?? "" };
  if (user.blocked) return { error: t("errors.blocked"), ...keep };
  const now = new Date();
  const wait = recoveryWait(user.recoveryLockedUntil, now);
  if (wait) return { error: t("errors.recoveryLocked", { minutes: wait }), ...keep };

  const parsed = passwordSchema.safeParse(formData.get("password"));
  if (!parsed.success) return { error: issueText(t, parsed.error.issues[0].message), ...keep };
  if (parsed.data !== formData.get("password2")) return { error: t("errors.passwordMismatch"), ...keep };

  if (!(await bcrypt.compare(normalizeAnswer(answer), user.secretAnswerHash ?? ""))) {
    const next = failedRecovery(user.recoveryFailed, now);
    await db
      .update(schema.users)
      .set({ recoveryFailed: next.failed, recoveryLockedUntil: next.lockedUntil })
      .where(eq(schema.users.id, user.id));
    // attesa dopo una risposta sbagliata: frena chi prova a indovinare a raffica
    await new Promise((r) => setTimeout(r, 800));
    if (next.lockedUntil) return { error: t("errors.recoveryLocked", { minutes: recoveryWait(next.lockedUntil, now) }), ...keep };
    return { error: t("errors.wrongAnswer"), ...keep };
  }

  const passwordHash = await bcrypt.hash(parsed.data, 10);
  await db
    .update(schema.users)
    .set({
      passwordHash,
      mustChangePassword: false,
      failedLogins: 0,
      loginLockedUntil: null,
      recoveryFailed: 0,
      recoveryLockedUntil: null,
    })
    .where(eq(schema.users.id, user.id));
  // il Master sa chi ha cambiato password da solo; il giocatore lo legge nella campanella (se non è stato lui, avvisa il Master)
  await notify(db, (await masterIds(db)).filter((id) => id !== user.id), {
    kind: "account",
    text: tx("notices.passwordRecovered", { nick: user.nickname }),
    link: "/master/giocatori",
  });
  await notify(db, [user.id], { kind: "account", text: tx("notices.passwordChangedSelf"), link: "/profilo" });

  await createSession(user.id, passwordHash);
  redirect("/");
}
