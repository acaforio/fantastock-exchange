"use client";

import { useState, useTransition } from "react";
import { AvatarPicker } from "@/components/AvatarPicker";
import { StockLogo } from "@/components/StockLogo";
import { BENCHMARK_MAX_STOCKS, parseHoldingsText, validateBenchmark } from "@/lib/benchmarks";
import { equalWeights, toCents } from "@/lib/portfolio-rules";
import { checkBenchmarkSymbol, saveBenchmark, testIndexSymbol, type IndexTest } from "./actions";
import { useLocale, useTranslations } from "@/i18n/client";
import { LOCALE_INFO } from "@/i18n/locales";
import { asTr } from "@/i18n/tr";
import { StockPicker, type Picked } from "./StockPicker";

/** Icona del benchmark: tutto il catalogo degli avatar, come per i giocatori */
export function IconPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const t = useTranslations("masterBench");
  return (
    <div>
      <span className="label">{t("icon")}</span>
      <AvatarPicker name="benchmark-avatar" initial={value} onChange={onChange} />
    </div>
  );
}

type Row = { symbol: string; weight: number; name: string; logoUrl: string | null };

export type EditorInitial = {
  id?: number;
  name: string;
  description: string;
  avatar: string;
  items: Row[];
};

function Feedback({ msg }: { msg: { ok?: string; error?: string } | null }) {
  if (!msg) return null;
  return msg.error ? <p className="text-loss">{msg.error}</p> : msg.ok ? <p className="text-gain">✓ {msg.ok}</p> : null;
}

/** Benchmark manuale: da 1 a 10 azioni, pesi ≥1% che sommano 100% */
export function ManualEditor({ initial, onDone }: { initial: EditorInitial; onDone: () => void }) {
  const t = useTranslations("masterBench");
  const ta = asTr(useTranslations("benchActions"));
  const intl = LOCALE_INFO[useLocale()].intl;
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [avatar, setAvatar] = useState(initial.avatar);
  const [rows, setRows] = useState<Row[]>(initial.items);
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();
  const [importText, setImportText] = useState("");
  const [importing, setImporting] = useState(false);
  const [importNotes, setImportNotes] = useState<string[]>([]);

  const items = rows.map((r) => ({ symbol: r.symbol, weight: r.weight }));
  const errors = validateBenchmark(name, items, "manual", { t: ta, num: (v) => v.toLocaleString(intl) });
  const total = rows.reduce((s, r) => s + toCents(r.weight), 0) / 100;

  const add = (p: Picked) => setRows((rs) => (rs.some((r) => r.symbol === p.symbol) ? rs : [...rs, { symbol: p.symbol, weight: 0, name: p.name, logoUrl: p.logoUrl }]));
  const setWeight = (i: number, v: string) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, weight: Number(v.replace(",", ".")) || 0 } : r)));
  const equal = () => setRows((rs) => rs.map((r, i) => ({ ...r, weight: equalWeights(rs.length)[i] })));

  async function runImport(text: string) {
    const parsed = parseHoldingsText(text, ta);
    setImportNotes([...parsed.errors, ...parsed.notes]);
    if (parsed.errors.length) return;
    setImporting(true);
    const out: Row[] = [];
    const problems: string[] = [];
    for (const it of parsed.items) {
      const res = await checkBenchmarkSymbol(it.symbol, false);
      if (res.ok) out.push({ symbol: res.ok.symbol, weight: it.weight, name: res.ok.name, logoUrl: res.ok.logoUrl });
      else problems.push(`${it.symbol}: ${res.error}`);
    }
    setImporting(false);
    if (problems.length) {
      setImportNotes([...problems, t("importFix")]);
      return;
    }
    setRows(out);
    setImportNotes([...parsed.notes, t("imported", { n: out.length })]);
  }

  function save() {
    start(async () => {
      const res = await saveBenchmark({ id: initial.id, kind: "manual", name, description, avatar, items });
      setMsg(res);
      if (res.ok) onDone();
    });
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="bm-name">
            {t("name")}
          </label>
          <input id="bm-name" className="input" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("namePlaceholder")} />
        </div>
        <div>
          <label className="label" htmlFor="bm-desc">
            {t("description")}
          </label>
          <input id="bm-desc" className="input" maxLength={120} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t("descriptionPlaceholder")} />
        </div>
      </div>
      <IconPicker value={avatar} onChange={setAvatar} />

      <StockPicker
        id="bm-search"
        label={rows.length >= BENCHMARK_MAX_STOCKS ? t("full", { n: BENCHMARK_MAX_STOCKS }) : t("addStock", { n: BENCHMARK_MAX_STOCKS })}
        exclude={rows.map((r) => r.symbol)}
        disabled={rows.length >= BENCHMARK_MAX_STOCKS}
        onPick={add}
      />

      <ul className="space-y-2">
        {rows.length === 0 && <li className="rounded-xl border border-dashed border-line p-5 text-center text-muted">{t("noStocks")}</li>}
        {rows.map((r, i) => (
          <li key={r.symbol} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-bg/50 px-3 py-2">
            <StockLogo symbol={r.symbol} logoUrl={r.logoUrl} size={32} />
            <div className="min-w-0 flex-1">
              <div className="font-display font-semibold text-ivory">{r.symbol}</div>
              <div className="truncate text-xs text-muted">{r.name}</div>
            </div>
            <input
              aria-label={t("weightAria", { symbol: r.symbol })}
              type="number"
              min={1}
              max={100}
              step="any"
              className="input w-24 text-right"
              value={r.weight || ""}
              onChange={(e) => setWeight(i, e.target.value)}
            />
            <span className="text-muted">%</span>
            <button type="button" className="btn-ghost px-2 py-1 text-xs" aria-label={t("removeAria", { symbol: r.symbol })} onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>
              ✕
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <button type="button" className="btn-ghost" disabled={!rows.length} onClick={equal}>
          {t("equal")}
        </button>
        <span className={Math.abs(total - 100) < 0.005 ? "text-gain" : "text-amber"}>{t("total", { pct: total.toLocaleString(intl) })}</span>
      </div>

      <details className="rounded-xl border border-line bg-bg/40 p-4">
        <summary className="cursor-pointer font-display text-sm text-gold">{t("importTitle")}</summary>
        <p className="mt-2 text-sm text-muted">{t.rich("importHelp", { c: (x) => <code>{x}</code> })}</p>
        <textarea
          aria-label={t("importAria")}
          className="input mt-3 h-32 font-mono text-sm"
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          placeholder={"AAPL;25\nMSFT;25\nENI.MI;50"}
        />
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <button type="button" className="btn-ghost" disabled={importing || !importText.trim()} onClick={() => runImport(importText)}>
            {importing ? t("checking") : t("importText")}
          </button>
          <label className="btn-ghost cursor-pointer">
            {t("loadFile")}
            <input
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                if (f.size > 200_000) return setImportNotes([t("fileTooBig")]);
                const text = await f.text();
                setImportText(text);
                await runImport(text);
              }}
            />
          </label>
        </div>
        {importNotes.length > 0 && (
          <ul className="mt-2 space-y-0.5 text-sm text-muted">
            {importNotes.map((n, i) => (
              <li key={`note-${i}`}>{n}</li>
            ))}
          </ul>
        )}
      </details>

      {errors.length > 0 && rows.length > 0 && <p className="text-sm text-amber">{errors.join(" · ")}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-primary" disabled={pending || errors.length > 0} onClick={save}>
          {pending ? t("saving") : initial.id ? t("saveChanges") : t("create")}
        </button>
        <button type="button" className="btn-ghost" onClick={onDone}>
          {t("cancel")}
        </button>
        <Feedback msg={msg} />
      </div>
    </div>
  );
}

/** Pulsante "Prova" di un codice Yahoo (indice, ETF o azione) */
export function IndexTester({ symbol, onResult }: { symbol: string; onResult?: (r: IndexTest) => void }) {
  const t = useTranslations("masterBench");
  const intl = LOCALE_INFO[useLocale()].intl;
  const [pending, start] = useTransition();
  const [res, setRes] = useState<IndexTest | null>(null);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        className="btn-ghost"
        disabled={pending || !symbol.trim()}
        onClick={() =>
          start(async () => {
            const r = await testIndexSymbol(symbol);
            setRes(r);
            onResult?.(r);
          })
        }
      >
        {pending ? t("testing") : t("test")}
      </button>
      {res?.error && <span className="text-sm text-loss">{res.error}</span>}
      {res?.detail && (
        <span className="text-sm text-gain">
          {t("testOk", {
            name: res.detail.name,
            close: res.detail.lastClose.toLocaleString(intl, { maximumFractionDigits: 2, useGrouping: "always" }),
            date: res.detail.lastDate.split("-").reverse().join("/"),
            type: res.detail.quoteType === "INDEX" ? t("typeIndex") : res.detail.quoteType === "ETF" ? t("typeEtf") : t("typeStock"),
          })}
        </span>
      )}
    </span>
  );
}

/** Benchmark indice o ETF: un solo codice Yahoo (con la ricerca), provato prima di salvare */
export function IndexEditor({ initial, onDone }: { initial: EditorInitial; onDone: () => void }) {
  const t = useTranslations("masterBench");
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [avatar, setAvatar] = useState(initial.avatar);
  const [code, setCode] = useState(initial.items[0]?.symbol ?? "");
  const [tested, setTested] = useState<string | null>(initial.items[0]?.symbol ?? null);
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();
  const symbol = code.trim().toUpperCase();
  const ready = tested === symbol && name.trim().length >= 2;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="ix-name">
            {t("name")}
          </label>
          <input id="ix-name" className="input" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("indexNamePlaceholder")} />
        </div>
        <div>
          <label className="label" htmlFor="ix-desc">
            {t("description")}
          </label>
          <input id="ix-desc" className="input" maxLength={120} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t("indexDescPlaceholder")} />
        </div>
      </div>
      <IconPicker value={avatar} onChange={setAvatar} />
      <StockPicker
        id="ix-search"
        label={t("indexSearch")}
        placeholder={t("indexSearchPlaceholder")}
        allowIndex
        onPick={(p) => {
          setCode(p.symbol);
          setTested(null);
          // nuovo benchmark: il nome proposto (es. "S&P 500") diventa quello del titolo scelto
          if (!name.trim() || (!initial.id && name === initial.name)) setName(p.name.slice(0, 40));
        }}
      />
      <div>
        <label className="label" htmlFor="ix-code">
          {t("code")}
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <input id="ix-code" className="input w-48 font-mono" value={code} onChange={(e) => setCode(e.target.value)} placeholder="^GSPC" />
          <IndexTester symbol={symbol} onResult={(r) => setTested(r.detail ? symbol : null)} />
        </div>
        <p className="mt-1 text-xs text-muted">{t.rich("codeHelp", { c: (x) => <code>{x}</code> })}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn-primary"
          disabled={pending || !ready}
          onClick={() =>
            start(async () => {
              const res = await saveBenchmark({ id: initial.id, kind: "index", name, description, avatar, items: [{ symbol, weight: 100 }] });
              setMsg(res);
              if (res.ok) onDone();
            })
          }
        >
          {pending ? t("saving") : initial.id ? t("saveChanges") : t("create")}
        </button>
        <button type="button" className="btn-ghost" onClick={onDone}>
          {t("cancel")}
        </button>
        {!ready && <span className="text-sm text-muted">{t("testFirst")}</span>}
        <Feedback msg={msg} />
      </div>
    </div>
  );
}
