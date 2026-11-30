import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth";
import { SEASON_COOKIE } from "@/lib/game-context";
import { internalPath } from "@/lib/internal-path";

/**
 * Collegamento diretto a una stagione (dai Messaggi: solleciti, promemoria): sceglie la stagione per tutte le pagine
 * e apre la pagina indicata (`?to=/portafoglio`, solo indirizzi interni).
 */
export async function GET(request: NextRequest, context: RouteContext<"/vai-stagione/[id]">) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));
  const { id } = await context.params;
  const to = request.nextUrl.searchParams.get("to") ?? "/";
  const target = internalPath(to);
  if (Number.isInteger(Number(id))) {
    (await cookies()).set(SEASON_COOKIE, String(Number(id)), { sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  }
  return NextResponse.redirect(new URL(target, request.url));
}
