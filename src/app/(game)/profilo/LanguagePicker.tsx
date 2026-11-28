"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "@/i18n/client";
import { chooseLocale } from "@/i18n/actions";
import type { Locale } from "@/i18n/locales";
import type { LanguageOption } from "@/components/LanguageMenu";

/** Profilo → Lingua: «Come il sito» oppure una lingua precisa (salvata nell'account) */
export function LanguagePicker({ chosen, siteName, options }: { chosen: Locale | null; siteName: string; options: LanguageOption[] }) {
  const t = useTranslations("language");
  const [value, setValue] = useState<Locale | null>(chosen);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const choices: { code: Locale | null; label: string; flag?: string }[] = [
    { code: null, label: t("followSite", { name: siteName }) },
    ...options.map((o) => ({ code: o.code, label: o.name, flag: o.flag })),
  ];
  return (
    <div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t("label")}>
        {choices.map((c) => (
          <button
            key={c.code ?? "sito"}
            type="button"
            aria-pressed={value === c.code}
            disabled={pending}
            lang={c.code ?? undefined}
            onClick={() => {
              setValue(c.code);
              setSaved(false);
              start(async () => {
                await chooseLocale(c.code);
                setSaved(true);
              });
            }}
            className={`${value === c.code ? "btn-primary" : "btn-ghost"} inline-flex items-center gap-2`}
          >
            {c.flag && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={c.flag} alt="" width={20} height={14} className="h-[14px] w-5 object-cover" />
            )}
            {c.label}
          </button>
        ))}
      </div>
      {saved && !pending && <p className="mt-2 text-sm text-gain">✓ {t("saved")}</p>}
    </div>
  );
}
