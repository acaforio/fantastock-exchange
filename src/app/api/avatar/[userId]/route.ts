import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { readSessionUserId } from "@/lib/session";

// Immagine avatar personale di un giocatore (visibile solo a chi è collegato)
export async function GET(_req: Request, ctx: RouteContext<"/api/avatar/[userId]">) {
  if (!(await readSessionUserId())) return new Response("Non autorizzato", { status: 401 });
  const { userId } = await ctx.params;
  const id = Number(userId);
  if (!Number.isInteger(id)) return new Response("Non trovato", { status: 404 });

  const db = await getDb();
  const [row] = await db.select().from(schema.userAvatars).where(eq(schema.userAvatars.userId, id));
  if (!row) return Response.redirect(new URL("/avatars/a-bull.svg", _req.url), 302);

  return new Response(Buffer.from(row.data, "base64"), {
    headers: {
      "Content-Type": row.mime,
      // L'indirizzo contiene la versione (?v=), quindi si può tenere in cache a lungo
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
