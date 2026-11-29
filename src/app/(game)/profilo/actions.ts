"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { isValidAvatar } from "@/lib/avatars";
import type { FormState } from "@/lib/validation";
import { getTranslations } from "@/i18n/server";
import bcrypt from "bcryptjs";
import { cleanQuestion, normalizeAnswer, secretProblem } from "@/lib/recovery";

export async function updateAvatar(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const avatar = String(formData.get("avatar") ?? "");
  const t = await getTranslations("profileActions");
  if (!isValidAvatar(avatar)) return { error: t("pickCharacter") };
  const db = await getDb();
  await db.update(schema.users).set({ avatar }).where(eq(schema.users.id, user.id));
  await db.delete(schema.userAvatars).where(eq(schema.userAvatars.userId, user.id));
  revalidatePath("/", "layout");
  return { ok: true, message: t("avatarUpdated") };
}

const MAX_BASE64 = 300_000; // ~220 KB di immagine

// Riconosce il formato dai primi byte (non ci si fida del tipo dichiarato)
function sniff(bytes: Buffer): string | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  return null;
}

export async function uploadAvatar(dataUrl: string): Promise<FormState> {
  const user = await requireUser();
  const t = await getTranslations("profileActions");
  const match = /^data:image\/(?:webp|jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return { error: t("badFormat") };
  if (match[1].length > MAX_BASE64) return { error: t("tooBig") };
  const bytes = Buffer.from(match[1], "base64");
  const mime = sniff(bytes);
  if (!mime) return { error: t("notImage") };

  const db = await getDb();
  await db
    .insert(schema.userAvatars)
    .values({ userId: user.id, mime, data: match[1] })
    .onConflictDoUpdate({ target: schema.userAvatars.userId, set: { mime, data: match[1], updatedAt: new Date() } });
  await db
    .update(schema.users)
    .set({ avatar: `u:${user.id}:${Date.now().toString(36)}` })
    .where(eq(schema.users.id, user.id));
  revalidatePath("/", "layout");
  return { ok: true, message: t("uploaded") };
}

/** Domanda segreta (password dimenticata): si crea o si cambia con la password attuale */
export async function setSecretQuestion(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const [t, ta] = await Promise.all([getTranslations("profileActions"), getTranslations("auth")]);
  const question = String(formData.get("secretQuestion") ?? "");
  const answer = String(formData.get("secretAnswer") ?? "");
  const current = String(formData.get("current") ?? "");
  const problem = secretProblem(question, answer, current);
  if (problem) return { error: ta.has(problem as Parameters<typeof ta>[0]) ? ta(problem as Parameters<typeof ta>[0]) : problem };
  if (!(await bcrypt.compare(current, user.passwordHash))) return { error: t("wrongPassword") };
  const db = await getDb();
  await db
    .update(schema.users)
    .set({ secretQuestion: cleanQuestion(question), secretAnswerHash: await bcrypt.hash(normalizeAnswer(answer), 10), recoveryFailed: 0, recoveryLockedUntil: null })
    .where(eq(schema.users.id, user.id));
  revalidatePath("/profilo");
  return { ok: true, message: t("secretSaved") };
}
