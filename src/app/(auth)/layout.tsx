import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { Logo } from "@/components/Logo";
import Link from "@/components/Link";
import { TickerTape } from "@/components/TickerTape";
import { SiteFooter } from "@/components/SiteFooter";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { getTranslations } from "@/i18n/server";
import { I18nProvider } from "@/i18n/provider";

export default async function AuthLayout({ children }: LayoutProps<"/">) {
  if (await getCurrentUser()) redirect("/");
  const t = await getTranslations("auth");
  return (
    <>
      <TickerTape />
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-10 relative">
        <LanguageSwitch wrapperClassName="absolute right-4 top-3" />
        <div className="mb-3">
          <Logo size="xl" />
        </div>
        <p className="mb-2 text-center font-display text-lg font-light text-muted">{t("tagline")}</p>
        <Link href="/guida" className="mb-8 font-display text-sm text-gold hover:underline">
          {t("howToPlay")}
        </Link>
        <I18nProvider namespaces={["auth"]}>{children}</I18nProvider>
      </main>
      <SiteFooter />
    </>
  );
}
