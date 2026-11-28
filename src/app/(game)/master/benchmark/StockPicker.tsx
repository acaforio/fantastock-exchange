"use client";

import { useEffect, useRef, useState } from "react";
import { checkBenchmarkSymbol, type SymbolCheck } from "./actions";
import { useTranslations } from "@/i18n/client";

type Hit = { symbol: string; name: string; exchange: string; quoteType?: string };
export type Picked = NonNullable<SymbolCheck["ok"]>;


/**
 * Ricerca di un titolo su Yahoo (stessa ricerca dell'editor dei giocatori) + "simbolo esatto".
 * Con `allowIndex` la ricerca propone anche ETF e indici.
 * Ogni scelta viene verificata sul server (azione o, se permesso, indice/ETF) prima di essere usata.
 */
export function StockPicker({
  id,
  label,
  placeholder,
  initialQuery = "",
  exclude = [],
  disabled = false,
  allowIndex = false,
  onPick,
}: {
  id: string;
  label: string;
  placeholder?: string;
  initialQuery?: string;
  exclude?: string[];
  disabled?: boolean;
  allowIndex?: boolean;
  onPick: (p: Picked) => void;
}) {
  const tb = useTranslations("masterBench");
  const typeLabel = (q: string) => (q === "EQUITY" || q === "ETF" || q === "INDEX" ? tb(`typeLabels.${q}`) : q);
  const [query, setQuery] = useState(initialQuery);
  const [hits, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [checking, setChecking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2 || !open) return;
    const n = ++seq.current;
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}${allowIndex ? "&tipo=benchmark" : ""}`).then((r) => r.json());
        if (n === seq.current) {
          setHits(res.results ?? []);
          setError(res.error ?? null);
        }
      } catch {
        if (n === seq.current) setError(tb("searchUnavailable"));
      } finally {
        if (n === seq.current) setSearching(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [query, open, allowIndex, tb]);

  const exact = query.trim().toUpperCase();
  const showExact = /^[A-Z0-9.\-^=]{1,24}$/.test(exact) && !hits.some((h) => h.symbol === exact);

  async function pick(symbol: string) {
    setChecking(symbol);
    setError(null);
    const res = await checkBenchmarkSymbol(symbol, allowIndex);
    setChecking(null);
    if (res.error || !res.ok) return setError(res.error ?? tb("invalidStock"));
    onPick(res.ok);
    setQuery("");
    setHits([]);
    setOpen(false);
  }

  return (
    <div className="relative">
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="input"
        placeholder={placeholder ?? tb("searchPlaceholder")}
        value={query}
        disabled={disabled}
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          if (e.target.value.trim().length < 2) setHits([]);
        }}
      />
      {open && !disabled && query.trim().length >= 1 && (hits.length > 0 || showExact || searching) && (
        <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-xl border border-line bg-panel-2 shadow-2xl">
          {searching && <li className="px-4 py-2 text-sm text-muted">{tb("searchingYahoo")}</li>}
          {hits.map((h) => {
            const already = exclude.includes(h.symbol);
            return (
              <li key={h.symbol}>
                <button
                  type="button"
                  disabled={already || checking !== null}
                  onClick={() => pick(h.symbol)}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-gold/10 disabled:opacity-50"
                >
                  <span className="w-24 shrink-0 font-display font-semibold text-gold-bright">{h.symbol}</span>
                  <span className="flex-1 truncate text-ink">{h.name}</span>
                  {allowIndex && h.quoteType && (
                    <span className={`shrink-0 rounded border px-1.5 py-0.5 font-mono font-semibold text-[10px] uppercase tracking-[0.1em] ${h.quoteType === "EQUITY" ? "border-line text-muted" : "border-cyan/50 text-cyan"}`}>
                      {typeLabel(h.quoteType)}
                    </span>
                  )}
                  <span className="shrink-0 text-xs text-muted">{h.exchange}</span>
                  {checking === h.symbol && <span className="text-xs text-amber">{tb("verifying")}</span>}
                  {already && <span className="text-xs text-gain">{tb("alreadyIn")}</span>}
                </button>
              </li>
            );
          })}
          {showExact && (
            <li>
              <button type="button" onClick={() => pick(exact)} disabled={checking !== null} className="w-full px-4 py-2.5 text-left text-sm text-cyan hover:bg-cyan/10">
                {tb("exact", { symbol: exact, checking: checking === exact ? tb("verifyingParen") : "" })}
              </button>
            </li>
          )}
        </ul>
      )}
      {error && <p className="mt-2 text-sm text-loss">{error}</p>}
    </div>
  );
}
