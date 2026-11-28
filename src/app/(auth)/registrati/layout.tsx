import { I18nProvider } from "@/i18n/provider";

/** La registrazione sceglie l'avatar: oltre alle frasi dell'accesso le serve il catalogo dei personaggi (area «avatars») */
export default function RegisterLayout({ children }: LayoutProps<"/registrati">) {
  return <I18nProvider namespaces={["auth", "avatars"]}>{children}</I18nProvider>;
}
