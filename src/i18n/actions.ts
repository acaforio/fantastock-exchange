"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getCurrentUser, requireMaster } from "@/lib/auth";
import { setSetting } from "@/lib/settings";
import type { FormState } from "@/lib/validation";
import { isLocale, LOCALE_COOKIE } from "./locales";
import { forgetI18nSettings, getTranslations } from "./server";

const YEAR = 60 * 60 * 24 * 365;

/**
 * Lingua scelta con l'icona 🌐 o nel Profilo. Vuota = «Come il sito».
 * Giocatore entrato: salvata nel suo account (vale su ogni dispositivo); chi non è entrato: cookie del browser.
 */
export async function chooseLocale(value: string | null): Promise<void> {
  const locale = isLocale(value) ? value : null;
  const user = await getCurrentUser();
  if (user) {
    const db = await getDb();
    await db.update(schema.users).set({ locale }).where(eq(schema.users.id, user.id));
  } else {
    const store = await cookies();
    if (locale)
      store.set(LOCALE_COOKIE, locale, { path: "/", maxAge: YEAR, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
    else store.delete(LOCALE_COOKIE);
  }
  revalidatePath("/", "layout");
}

/** Master → Impostazioni: lingua predefinita del sito e interruttore delle lingue per tutti */
export async function saveLanguageSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireMaster();
  const raw = String(formData.get("defaultLocale") ?? "");
  const enabled = formData.get("enabled") === "on";
  await setSetting("default_locale", isLocale(raw) && raw !== "it" ? raw : null);
  await setSetting("languages_enabled", enabled);
  forgetI18nSettings();
  revalidatePath("/", "layout");
  const t = await getTranslations("masterSettings");
  return { ok: true, message: t("saved") };
}
