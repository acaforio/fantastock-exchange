"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BenchmarkBadge } from "@/components/BenchmarkBadge";
import { useTranslations } from "@/i18n/client";
import { setSeasonBenchmarks } from "./benchmark/actions";
import type { WizardBenchmark } from "./SeasonWizard";

/** Benchmark in confronto nella stagione aperta: modificabili fino all'acquisto della 1ª sessione */
export function SeasonBenchmarksForm({ seasonId, library, selected }: { seasonId: number; library: WizardBenchmark[]; selected: number[] }) {
  const router = useRouter();
  const t = useTranslations("masterSeason");
  const tk = useTranslations("benchmarkKind");
  const [ids, setIds] = useState<number[]>(selected);
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();
  const changed = ids.length !== selected.length || ids.some((id) => !selected.includes(id));

  if (!library.length) return <p className="text-sm text-muted">{t("benchLibraryEmpty")}</p>;
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {library.map((b) => {
          const on = ids.includes(b.id);
          return (
            <label key={b.id} className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition ${on ? "border-ivory/60 bg-ivory/5" : "border-line bg-bg/40 opacity-70"}`}>
              <input
                type="checkbox"
                checked={on}
                onChange={(e) => setIds((xs) => (e.target.checked ? [...xs, b.id] : xs.filter((x) => x !== b.id)))}
                className="h-4 w-4 accent-[var(--color-gold)]"
                aria-label={t("benchAria", { name: b.name })}
              />
              <BenchmarkBadge value={b.avatar} size={32} />
              <span className="min-w-0">
                <b className="text-ivory">{b.name}</b>
                <span className="block text-xs text-muted">{tk(b.kind)}</span>
              </span>
            </label>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn-primary"
          disabled={pending || !changed}
          onClick={() =>
            start(async () => {
              const res = await setSeasonBenchmarks(seasonId, ids);
              setMsg(res);
              router.refresh();
            })
          }
        >
          {pending ? t("benchSaving") : t("benchSave")}
        </button>
        {msg?.error && <span className="text-loss">{msg.error}</span>}
        {msg?.ok && <span className="text-gain">✓ {msg.ok}</span>}
      </div>
    </div>
  );
}
