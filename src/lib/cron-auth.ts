import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

/** Richiesta con la chiave segreta CRON_SECRET (sveglia esterna e diagnosi) */
export function hasCronKey(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  const given = request.nextUrl.searchParams.get("key") ?? request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!secret || secret.length < 16) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}
