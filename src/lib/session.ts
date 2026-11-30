import "server-only";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { passwordVersion } from "./password-version";

export const SESSION_COOKIE = "fs_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 giorni

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error("SESSION_SECRET mancante o troppo corto");
  return new TextEncoder().encode(s);
}

export async function createSession(userId: number, passwordHash: string) {
  const token = await new SignJWT({ uid: userId, pv: passwordVersion(passwordHash) })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

/** Biglietto di accesso valido: utente e versione della password (assente nei biglietti nati prima della 3.3) */
export async function readSession(): Promise<{ uid: number; pv: string | null } | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (typeof payload.uid !== "number") return null;
    return { uid: payload.uid, pv: typeof payload.pv === "string" ? payload.pv : null };
  } catch {
    return null;
  }
}

/** Solo l'utente del biglietto (controllo veloce senza database: immagini degli avatar, ricerca dei titoli) */
export async function readSessionUserId(): Promise<number | null> {
  return (await readSession())?.uid ?? null;
}

export async function deleteSession() {
  (await cookies()).delete(SESSION_COOKIE);
}
