"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BenchmarkBadge } from "@/components/BenchmarkBadge";
import { MAX_13F_BENCHMARKS, type BenchmarkKind } from "@/lib/benchmarks";
import { useLocale, useTranslations } from "@/i18n/client";
import { LOCALE_INFO } from "@/i18n/locales";
import { deleteBenchmark } from "./actions";
import { IndexEditor, IndexTester, ManualEditor, type EditorInitial } from "./BenchmarkEditors";
import { Import13F } from "./Import13F";

export type BenchmarkView = {
  id: number;
  name: string;
  kind: BenchmarkKind;
  avatar: string;
  description: string;
  cik: string | null;
  filerName: string | null;
  reportPeriod: string | null;
  filedAt: string | null;
  checkedAt: string | null; // già formattato in ora italiana
  updatedAt: string;
  items: { symbol: string; weight: number; aumPct: number | null; issuer: string | null; name: string; logoUrl: string | null }[];
  usedIn: { seasonName: string; entryDate: string; symbols: string[] }[];
};

type Mode = { type: "manual" | "index"; initial: EditorInitial } | { type: "13f"; existing?: BenchmarkView } | null;

const fmtDay = (d: string) => d.split("-").reverse().join("/");

const blank = (kind: "manual" | "index"): EditorInitial => ({
  name: kind === "index" ? "S&P 500" : "",
  description: "",
  avatar: kind === "index" ? "f-robot:slate" : "a-owl:emerald",
  items: [],
});

export function BenchmarkManager({ benchmarks, emailReady }: { benchmarks: BenchmarkView[]; emailReady: boolean }) {
  const router = useRouter();
  const t = useTranslations("masterBench");
  const tk = useTranslations("benchmarkKind");
  const intl = LOCALE_INFO[useLocale()].intl;
  const fmtW = (w: number) => `${w.toLocaleString(intl, { maximumFractionDigits: 2 })}%`;
  const [mode, setMode] = useState<Mode>(null);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const count13F = benchmarks.filter((b) => b.kind === "13f").length;

  const done = () => {
    setMode(null);
    router.refresh();
  };

  const edit = (b: BenchmarkView) =>
    b.kind === "13f"
      ? setMode({ type: "13f", existing: b })
      : setMode({
          type: b.kind,
          initial: { id: b.id, name: b.name, description: b.description, avatar: b.avatar, items: b.items.map((i) => ({ symbol: i.symbol, weight: i.weight, name: i.name, logoUrl: i.logoUrl })) },
        });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary" onClick={() => setMode({ type: "manual", initial: blank("manual") })}>
          {t("addManual")}
        </button>
        <button type="button" className="btn-primary" onClick={() => setMode({ type: "index", initial: blank("index") })}>
          {t("addIndex")}
        </button>
        <button type="button" className="btn-primary" disabled={count13F >= MAX_13F_BENCHMARKS} onClick={() => setMode({ type: "13f" })}>
          {t("add13f")} {count13F >= MAX_13F_BENCHMARKS && t("max13f", { n: MAX_13F_BENCHMARKS })}
        </button>
      </div>

      {mode && (
        <section className="panel border-gold/50 p-6" aria-label={t("editorAria")}>
          <h3 className="headline mb-4 text-xl">
            {mode.type === "13f"
              ? mode.existing
                ? t("check13f", { name: mode.existing.name })
                : t("new13f")
              : mode.initial.id
                ? t("editTitle", { name: mode.initial.name })
                : mode.type === "index"
                  ? t("newIndex")
                  : t("newManual")}
          </h3>
          {mode.type === "manual" && <ManualEditor initial={mode.initial} onDone={done} />}
          {mode.type === "index" && <IndexEditor initial={mode.initial} onDone={done} />}
          {mode.type === "13f" && (
            <Import13F
              emailReady={emailReady}
              onDone={done}
              existing={
                mode.existing
                  ? {
                      id: mode.existing.id,
                      name: mode.existing.name,
                      avatar: mode.existing.avatar,
                      description: mode.existing.description,
                      cik: mode.existing.cik ?? "",
                      symbols: mode.existing.items.map((i) => i.symbol),
                    }
                  : undefined
              }
            />
          )}
        </section>
      )}

      {msg && <p className="text-gain">✓ {msg}</p>}

      {benchmarks.length === 0 && !mode && (
        <section className="panel p-8 text-center text-muted">
          {t("none")}
        </section>
      )}

      <ul className="grid gap-4 lg:grid-cols-2">
        {benchmarks.map((b) => (
          <li key={b.id} className="panel p-5" aria-label={t("itemAria", { name: b.name })}>
            <div className="flex items-start gap-4">
              <BenchmarkBadge value={b.avatar} size={52} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-lg font-semibold text-ivory">{b.name}</h3>
                  <span className="rounded-full border border-ivory/40 px-2 py-0.5 font-mono font-semibold text-[10px] uppercase tracking-[0.1em] text-ivory/80">{tk(b.kind)}</span>
                </div>
                <p className="text-sm text-muted">
                  {b.kind === "13f"
                    ? t("info13f", {
                        filer: b.filerName ?? b.description,
                        period: b.reportPeriod ? fmtDay(b.reportPeriod) : "—",
                        checked: b.checkedAt ? t("checkedOn", { at: b.checkedAt }) : "",
                      })
                    : b.kind === "index"
                      ? `${b.items[0]?.symbol ?? ""}${b.description ? ` · ${b.description}` : ""}`
                      : b.description || t("manualDesc")}
                </p>
              </div>
            </div>
            <ul className="mt-3 flex flex-wrap gap-1.5 text-xs">
              {b.items.map((i) => (
                <li key={i.symbol} className="rounded-md border border-line bg-bg/60 px-2 py-1" title={i.name}>
                  <b className="text-gold-bright">{i.symbol}</b> <span className="text-muted">{fmtW(i.weight)}</span>
                </li>
              ))}
            </ul>
            {b.usedIn.length > 0 && (
              <p className="mt-2 text-xs text-muted">
                {t("usedIn", { list: b.usedIn.map((u) => t("frozenAt", { season: u.seasonName, date: fmtDay(u.entryDate) })).join(", ") })}
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {b.kind === "13f" ? (
                <button type="button" className="btn-primary" onClick={() => edit(b)}>
                  {t("verify")}
                </button>
              ) : (
                <button type="button" className="btn-ghost" onClick={() => edit(b)}>
                  {t("edit")}
                </button>
              )}
              {b.kind === "index" && b.items[0] && <IndexTester symbol={b.items[0].symbol} />}
              <button
                type="button"
                className="btn-danger"
                disabled={pending}
                onClick={() => {
                  if (!confirm(t("deleteConfirm", { name: b.name }))) return;
                  start(async () => {
                    const res = await deleteBenchmark(b.id);
                    setMsg(res.ok ?? null);
                    router.refresh();
                  });
                }}
              >
                {t("delete")}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
