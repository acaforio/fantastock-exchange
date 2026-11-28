"use client";
// Lingue nei componenti del browser: `const t = useTranslations("area")`, `const f = useFormat()`.
// Le frasi arrivano dal server con <I18nProvider namespaces={[…]}> (solo le aree che servono alla pagina).
import type { ReactNode } from "react";
import { IntlProvider, useLocale } from "use-intl";
import { makeFormat } from "@/lib/format";
import type { Locale } from "./locales";
import type { Messages } from "./messages";

export function ClientIntlProvider({
  locale,
  messages,
  children,
}: {
  locale: Locale;
  messages: Partial<Messages>;
  children: ReactNode;
}) {
  return (
    <IntlProvider
      locale={locale}
      messages={messages as Messages}
      timeZone="Europe/Rome"
      onError={(e) => console.error(`[lingue] ${e.message}`)}
      getMessageFallback={({ key, namespace }) => (namespace ? `${namespace}.${key}` : key)}
    >
      {children}
    </IntlProvider>
  );
}

/** Date, ore, importi e numeri nella lingua della pagina */
export function useFormat() {
  return makeFormat(useLocale());
}

export { useTranslations, useLocale } from "use-intl";
