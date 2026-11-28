import Link from "@/components/Link";
import { APP_VERSION } from "@/lib/version";
import { getTranslations } from "@/i18n/server";

// Piè di pagina unico per tutte le pagine (gioco, guida, accesso). La firma resta identica (scelta dell'utente).
export async function SiteFooter() {
  const t = await getTranslations("footer");
  return (
    <footer className="border-t border-line bg-black px-4 py-6 text-center">
      <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-gold">{t("signature")}</div>
      <div className="mt-2 font-mono text-[10px] uppercase leading-relaxed tracking-[0.08em] text-muted">
        {t("credits")}{" "}
        <Link href="/guida" className="text-muted hover:text-gold">
          {t("guide")}
        </Link>{" "}
        ·{" "}
        <Link href="/about" className="text-muted hover:text-gold">
          {t("about", { version: APP_VERSION })}
        </Link>
      </div>
    </footer>
  );
}
