// Identikit del Factor Team: un solo testo per lingua, usato da Guida, pagina del fattore, Regolamento e modulo della stagione
import type { ReactNode } from "react";
import Link from "@/components/Link";
import { BenchmarkBadge } from "@/components/BenchmarkBadge";
import { FACTORS, FACTOR_KEYS, factorGuideHref, type FactorKey } from "@/lib/factor-catalog";
import { FACTOR_NOTE_IT, FACTOR_PROFILES_IT } from "./factor-profiles-it";
import { FACTOR_NOTE_EN, FACTOR_PROFILES_EN } from "./factor-profiles-en";

// le lingue senza una copia propria vedono l'inglese, come la Guida
const profiles = (locale: string) => (locale === "it" ? FACTOR_PROFILES_IT : FACTOR_PROFILES_EN);
const LABELS = { it: { brief: "In breve", sources: "Riferimenti" }, en: { brief: "In short", sources: "References" } };
const labels = (locale: string) => LABELS[locale === "it" ? "it" : "en"];

/** `*testo*` = corsivo (titoli delle opere) */
const italics = (text: string): ReactNode[] => text.split("*").map((part, i) => (i % 2 ? <i key={i}>{part}</i> : part));

export const factorNote = (locale: string) => (locale === "it" ? FACTOR_NOTE_IT : FACTOR_NOTE_EN);
export const factorMotto = (key: FactorKey, locale: string) => profiles(locale)[key].motto;

/** Identikit esteso di un personaggio */
export function FactorProfileText({ factor, locale }: { factor: FactorKey; locale: string }) {
  const p = profiles(locale)[factor];
  const l = labels(locale);
  return (
    <div className="space-y-3 text-ink/90" data-factor-profile={factor}>
      <p className="font-display text-lg italic text-gold-bright">«{p.motto}»</p>
      {p.story.map((s, i) => (
        <p key={i}>{italics(s)}</p>
      ))}
      <p>
        <b className="text-ivory">{l.brief}:</b> {italics(p.brief)}
      </p>
      <div className="text-sm text-muted">
        <b>{l.sources}</b>
        <ul className="mt-1 list-disc space-y-0.5 pl-5">
          {p.sources.map((s) => (
            <li key={s}>{italics(s)}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Guida: le 10 schede apribili, ognuna con il suo indirizzo (#factor-value…) */
export function FactorProfileCards({ locale }: { locale: string }) {
  return (
    <div className="space-y-2">
      {FACTOR_KEYS.map((key) => (
        <details key={key} id={`factor-${key}`} className="group scroll-mt-28 border border-line bg-bg/40 open:border-gold/50">
          <summary className="flex cursor-pointer list-none items-center gap-3 p-3 hover:bg-gold/5">
            <BenchmarkBadge value={FACTORS[key].avatar} size={40} />
            <span className="min-w-0 flex-1">
              <span className="block font-display font-semibold text-ivory">{FACTORS[key].name}</span>
              <span className="block text-sm text-muted">{profiles(locale)[key].short}</span>
            </span>
            <span className="font-mono text-gold" aria-hidden>
              <span className="group-open:hidden">＋</span>
              <span className="hidden group-open:inline">−</span>
            </span>
          </summary>
          <div className="border-t border-line p-4 text-base">
            <FactorProfileText factor={key} locale={locale} />
          </div>
        </details>
      ))}
      <p className="pt-2 text-sm text-muted">{factorNote(locale)}</p>
    </div>
  );
}

/** Elenco breve: una riga per fattore; il nome apre la scheda estesa in Guida (`newTab` dal modulo, per non perdere i dati scritti) */
export function FactorShortList({ locale, newTab = false }: { locale: string; newTab?: boolean }) {
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {FACTOR_KEYS.map((key) => {
        const p = profiles(locale)[key];
        return (
          <li key={key} className="flex items-start gap-3 text-sm" data-factor-short={key}>
            <BenchmarkBadge value={FACTORS[key].avatar} size={32} />
            <span className="min-w-0">
              <Link href={factorGuideHref(key)} {...(newTab ? { target: "_blank" } : {})} className="font-semibold text-cyan hover:underline">
                {FACTORS[key].name}
              </Link>
              <span className="block text-ink/90">{p.short}</span>
              <span className="block text-xs text-muted">{p.ref}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
