import { NextResponse, type NextRequest } from "next/server";

// Controllo veloce: senza cookie di sessione si va al login.
// La verifica vera (firma, utente esistente e non bloccato) avviene nelle pagine.
const PUBLIC = ["/login", "/registrati", "/password-dimenticata", "/guida", "/about"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = request.cookies.has("fs_session");
  const isPublic = PUBLIC.some((p) => pathname === p || pathname.startsWith(p + "/"));
  if (!hasSession && !isPublic) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:png|svg|jpg|webp|ico)$).*)"],
};
