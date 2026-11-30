"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { markRead } from "@/lib/messages";
import { internalPath } from "@/lib/internal-path";

/** Apre il messaggio: lo segna come letto e porta alla pagina collegata (solo indirizzi interni del sito) */
export async function openMessage(formData: FormData) {
  const user = await requireUser();
  const id = Number(formData.get("id"));
  const db = await getDb();
  const [msg] = await db.select().from(schema.messages).where(and(eq(schema.messages.id, id), eq(schema.messages.userId, user.id)));
  if (!msg) return;
  await markRead(db, user.id, [msg.id]);
  revalidatePath("/", "layout");
  if (msg.link && internalPath(msg.link) === msg.link) redirect(msg.link);
}

export async function readAllMessages() {
  const user = await requireUser();
  await markRead(await getDb(), user.id, "all");
  revalidatePath("/", "layout");
}
