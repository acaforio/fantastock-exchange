"use client";

import { useTranslations } from "@/i18n/client";

// Pagina mostrata se qualcosa va storto (es. Yahoo o il database non rispondono); frasi nell'area «errorPage», mandata a tutte le pagine
export default function GameError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("errorPage");
  return (
    <section className="panel mx-auto max-w-lg p-8 text-center">
      <p className="kicker text-loss">{t("kicker")}</p>
      <h1 className="headline mt-1 text-2xl">{t("title")}</h1>
      <p className="mt-2 text-muted">{t("text")}</p>
      {error.digest && <p className="mt-2 font-display text-xs text-muted/70">{t("code", { code: error.digest })}</p>}
      <button className="btn-primary mt-5" onClick={() => reset()}>
        {t("retry")}
      </button>
    </section>
  );
}
