import Link from "@/components/Link";
import { Logo } from "@/components/Logo";
import { getTranslations } from "@/i18n/server";

export default async function NotFound() {
  const t = await getTranslations("notFound");
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <Logo size="xl" />
      <p className="kicker mt-6">{t("kicker")}</p>
      <h1 className="headline text-3xl">{t("title")}</h1>
      <p className="max-w-md text-muted">{t("text")}</p>
      <Link href="/" className="btn-primary mt-2">
        {t("back")}
      </Link>
    </main>
  );
}
