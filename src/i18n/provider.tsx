import "server-only";
import type { ReactNode } from "react";
import { ClientIntlProvider } from "./client";
import { pickMessages, type Messages } from "./messages";
import { getLocale } from "./server";

/** Aree del dizionario che servono in tutte le pagine (menu, piè di pagina, icona delle lingue) */
export const COMMON_NAMESPACES = ["language", "nav", "common", "seasonEntry", "clock", "charts", "avatarNames", "errorPage", "sessionsTable"] as const satisfies readonly (keyof Messages)[];

/**
 * Manda ai componenti del browser solo le aree del dizionario che usano, nella lingua di chi guarda.
 * Ogni provider sostituisce quello più esterno: le aree comuni sono sempre comprese.
 */
export async function I18nProvider({ namespaces = [], children }: { namespaces?: readonly (keyof Messages)[]; children: ReactNode }) {
  const locale = await getLocale();
  const all = [...new Set([...COMMON_NAMESPACES, ...namespaces])];
  return (
    <ClientIntlProvider locale={locale} messages={pickMessages(locale, all)}>
      {children}
    </ClientIntlProvider>
  );
}
