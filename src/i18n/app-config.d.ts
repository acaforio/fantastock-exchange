// Tipi di use-intl: le chiavi dei dizionari e le lingue sono controllate da TypeScript
// (una chiave scritta male in t("…") è un errore di compilazione).
import type { Locale } from "./locales";
import type { Messages } from "./messages";

declare module "use-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: Messages;
  }
}
