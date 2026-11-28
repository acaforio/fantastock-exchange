"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { lookupStock, savePortfolio } from "./actions";
import type { StockInfo, SearchHit } from "@/lib/stocks";
import { cashInterest, cashPctOf, countChanges, lockedErrors, rescaleWeights, toCents, validatePortfolio, type LockedStock } from "@/lib/portfolio-rules";
import { fxPairLabel, type BaseCurrency } from "@/lib/fx";
import { StockLogo } from "@/components/StockLogo";
import { Sparkline } from "@/components/charts/Sparkline";
import { CompositionDonuts } from "@/components/charts/CompositionDonuts";
import { sectorLabel } from "@/lib/sectors";
import { fmtUsdCap } from "@/lib/market-cap-rules";
import { exchangeOf } from "@/lib/exchange-codes";
import type { ScheduleGroup } from "@/lib/fair-timing";
import { useTicker } from "@/components/MarketClock";
import { ExchangeClock, groupNames } from "./ExchangeClock";
import { SERIES, SERIES_OTHER } from "@/lib/chart-colors";
import { useFormat, useLocale, useTranslations } from "@/i18n/client";
import { asTr } from "@/i18n/tr";

type Row = { symbol: string; weight: number; info: StockInfo | null };

type Props = {
  sessionId: number;
  sessionNumber: number;
  deadlineLabel: string;
  numStocks: number;
  maxChanges: number;
  minMarketCap?: number; // capitalizzazione minima della stagione in dollari (0 = nessun limite)
  // liquidità remunerata della stagione (null = non ammessa): quota massima, tasso annuo, giorni di gara della sessione
  cash?: { maxPct: number; ratePct: number; sessionDays: number } | null;
  capital: number;
  currency?: "USD" | "EUR"; // valuta degli importi della stagione
  fxBase?: BaseCurrency | null; // effetto cambio: valuta base
  referenceSymbols: string[] | null;
  initialName: string;
  initialItems: Row[];
  savedAt: string | null;
  isCopy: boolean;
  locked?: LockedStock[]; // Colpo di K.: azioni da tenere con peso non inferiore
  // «Prezzi senza vantaggio»: orari di tutte le Borse (calcolati sul server), titoli delle Borse già chiuse (ultima versione registrata
  // o copia), ora del server (macchina del tempo compresa), apertura e scadenza in ora italiana
  fair?: { schedule: ScheduleGroup[]; frozen: { symbol: string; weight: number }[]; serverNow: string; opensAt: string | null; deadline: string } | null;
};

// colori della barra dei pesi e del filetto dei titoli: gli stessi dei grafici, in ordine fisso (oltre l'8° titolo il grigio)
const colorOf = (i: number) => SERIES[i] ?? SERIES_OTHER;

const snapshot = (name: string, rows: Row[]) => JSON.stringify([name.trim(), rows.map((r) => [r.symbol, toCents(r.weight)])]);

export function PortfolioEditor(props: Props) {
  const { numStocks, maxChanges, capital, referenceSymbols } = props;
  const t = useTranslations("editor");
  const tx = useTranslations("exchangeClock");
  const f = useFormat();
  const locale = useLocale();
  const { fmtDateTimeRome, fmtMarketCap } = f;
  const fmtMoney = f.moneyFmt(props.currency);
  // messaggio usato dentro la ricerca (lì `t` è il timer dell'attesa)
  const searchDownMsg = t("searchDown");
  const locked = useMemo(() => props.locked ?? [], [props.locked]);
  const frozen = useMemo(() => props.fair?.frozen ?? [], [props.fair]);
  const isFrozen = (symbol: string) => frozen.some((f) => f.symbol === symbol);
  const router = useRouter();
  // alla chiusura della prossima Borsa la pagina si aggiorna da sola (il controllo vero resta sul server)
  const fair = props.fair ?? null;
  const serverMs = fair ? Date.parse(fair.serverNow) : 0;
  const nextLock = fair?.schedule.find((g) => Date.parse(g.at) > serverMs)?.at;
  useEffect(() => {
    if (!nextLock) return;
    const ms = Date.parse(nextLock) - serverMs; // sull'ora del gioco: vale anche con la macchina del tempo
    if (ms <= 0 || ms > 2 ** 31 - 1) return;
    const t = setTimeout(() => router.refresh(), ms + 1500);
    return () => clearTimeout(t);
  }, [nextLock, serverMs, router]);
  // ora del gioco ogni 15 secondi: per i bollini «chiude tra …» della ricerca e delle righe
  const clock = useTicker(fair?.serverNow ?? "1970-01-01T00:00:00.000Z", 15_000);
  const groupOf = (symbol: string) => {
    const mic = exchangeOf(symbol);
    return mic && fair ? (fair.schedule.find((g) => g.exchanges.some((e) => e.mic === mic)) ?? null) : null;
  };
  const labelOf = (symbol: string, g: ScheduleGroup) => g.exchanges.find((e) => e.mic === exchangeOf(symbol))?.label ?? g.title;
  const [name, setName] = useState(props.initialName);
  const [rows, setRows] = useState<Row[]>(props.initialItems);
  const maxCashCents = toCents(props.cash?.maxPct ?? 0);
  // liquidità da lasciare quando si aggiunge un titolo o si ripartiscono i pesi (si cambia dalla riga «Liquidità»)
  const [cashTarget, setCashTarget] = useState(() => (maxCashCents ? Math.min(maxCashCents, toCents(cashPctOf(props.initialItems))) : 0));
  const [saved, setSaved] = useState(() => (props.savedAt ? snapshot(props.initialName, props.initialItems) : ""));
  const [savedAt, setSavedAt] = useState(props.savedAt);
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [pending, startSave] = useTransition();

  // ---- ricerca ----
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const searchSeq = useRef(0);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const seq = ++searchSeq.current;
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`).then((r) => r.json());
        if (seq !== searchSeq.current) return;
        setHits(res.results ?? []);
        // non cancella l'errore di un'aggiunta appena rifiutata (la ricerca può rispondere dopo): si azzera scrivendo
        if (res.error) setSearchError(res.error);
      } catch {
        if (seq === searchSeq.current) setSearchError(searchDownMsg);
      } finally {
        if (seq === searchSeq.current) setSearching(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [query, searchDownMsg]);

  const full = rows.length >= numStocks;
  const symbols = rows.map((r) => r.symbol);
  const changes = countChanges(symbols, referenceSymbols);
  const totalCents = rows.reduce((s, r) => s + toCents(r.weight), 0);
  const tRules = useTranslations("portfolioRules");
  const errors = useMemo(
    () => validatePortfolio(name, rows, { numStocks, maxChanges, previousSymbols: referenceSymbols, locked, maxCashPct: maxCashCents / 100 }, asTr(tRules)),
    [name, rows, numStocks, maxChanges, referenceSymbols, locked, maxCashCents, tRules],
  );
  const cashPct = maxCashCents ? cashPctOf(rows) : 0;
  const weightsOk = maxCashCents ? totalCents <= 10000 && totalCents >= 10000 - maxCashCents : totalCents === 10000;
  const dirty = snapshot(name, rows) !== saved;
  const fmtW = (w: number) => f.fmtPrice(w);
  // bozza registrata prima dello scatto che non rispetta il Colpo di K.
  const brokenSaved = !dirty && !!savedAt && lockedErrors(rows, locked, asTr(tRules)).length > 0;

  // «Prezzi senza vantaggio»: Borse già chiuse (secondo l'ultima risposta del server, come `frozen`) i cui titoli nel browser
  // non sono più quelli registrati → il server rifiuterebbe: si offre «Ripristina»
  const micsOf = (g: ScheduleGroup) => new Set(g.exchanges.map((e) => e.mic));
  const frozenProblems = fair
    ? fair.schedule.filter((g) => {
        if (Date.parse(g.at) > serverMs) return false;
        const mics = micsOf(g);
        const on = (s: string) => mics.has(exchangeOf(s) ?? "");
        const before = frozen.filter((f) => on(f.symbol));
        const after = rows.filter((r) => on(r.symbol));
        return !(before.length === after.length && before.every((b) => after.some((a) => a.symbol === b.symbol && toCents(a.weight) === toCents(b.weight))));
      })
    : [];
  const restore = (g: ScheduleGroup) =>
    setRows((rs) => {
      const mics = micsOf(g);
      const on = (s: string) => mics.has(exchangeOf(s) ?? "");
      const back = frozen
        .filter((f) => on(f.symbol))
        .map((f) => ({
          symbol: f.symbol,
          weight: f.weight,
          info: rs.find((r) => r.symbol === f.symbol)?.info ?? props.initialItems.find((r) => r.symbol === f.symbol)?.info ?? null,
        }));
      return [...rs.filter((r) => !on(r.symbol)), ...back];
    });
  // Borse dei miei titoli e Borse con modifiche non registrate (per l'orologio delle Borse)
  const micList = (list: string[]) => [...new Set(list.map((s) => exchangeOf(s)).filter((m): m is string => !!m))];
  const mineMics = fair ? micList([...rows, ...frozen].map((r) => r.symbol)) : [];
  const dirtyMics = (() => {
    if (!fair || !dirty) return [];
    const before = new Map<string, number>(saved ? (JSON.parse(saved)[1] as [string, number][]) : []);
    const now = new Map(rows.map((r) => [r.symbol, toCents(r.weight)]));
    const changed = [...new Set([...before.keys(), ...now.keys()])].filter((s) => !saved || before.get(s) !== now.get(s));
    return micList(changed);
  })();

  // Avviso se si chiude la pagina con modifiche non salvate
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function add(symbol: string) {
    if (full || symbols.includes(symbol)) return;
    setAdding(symbol);
    setSearchError(null);
    const res = await lookupStock(symbol, props.sessionId);
    setAdding(null);
    if (res.error || !res.info) return setSearchError(res.error ?? t("unavailable"));
    const info = res.info;
    setRows((rs) => {
      if (rs.some((r) => r.symbol === info.symbol) || rs.length >= numStocks) return rs;
      const remaining = Math.max(0, 10000 - cashTarget - rs.reduce((s, r) => s + toCents(r.weight), 0)) / 100;
      return [...rs, { symbol: info.symbol, weight: remaining, info }];
    });
    setQuery("");
    setHits([]);
  }

  const setWeight = (symbol: string, w: number) =>
    setRows((rs) => rs.map((r) => (r.symbol === symbol ? { ...r, weight: Number.isFinite(w) ? Math.round(w * 100) / 100 : 0 } : r)));
  const remove = (symbol: string) => setRows((rs) => rs.filter((r) => r.symbol !== symbol));
  // pesi uguali tra i titoli ancora modificabili (quelli delle Borse chiuse restano come sono)
  const equalize = () =>
    setRows((rs) => {
      const fixed = rs.filter((r) => isFrozen(r.symbol)).reduce((s, r) => s + toCents(r.weight), 0);
      const free = rs.filter((r) => !isFrozen(r.symbol)).length;
      const budget = 10000 - cashTarget - fixed;
      const base = free ? Math.floor(budget / free) : 0;
      const extra = budget - base * free;
      let k = 0;
      return rs.map((r) => (isFrozen(r.symbol) ? r : { ...r, weight: (base + (k++ < extra ? 1 : 0)) / 100 }));
    });

  // nuova quota di liquidità: le azioni modificabili si riducono (o crescono) in proporzione
  const setCash = (pct: number) => {
    const cents = Math.min(maxCashCents, Math.max(0, toCents(Number.isFinite(pct) ? pct : 0)));
    setCashTarget(cents);
    setRows((rs) => rescaleWeights(rs, 10000 - cents, (r) => isFrozen(r.symbol)));
  };

  function save() {
    setServerErrors([]);
    startSave(async () => {
      const res = await savePortfolio(
        props.sessionId,
        name,
        rows.map((r) => ({ symbol: r.symbol, weight: r.weight })),
      );
      if (res.errors) return setServerErrors(res.errors);
      setSaved(snapshot(name, rows));
      setSavedAt(res.savedAt ?? new Date().toISOString());
    });
  }

  const manualSymbol = query.trim().toUpperCase();
  const showManual = query.trim().length >= 1 && !searching && !hits.some((h) => h.symbol === manualSymbol) && /^[A-Z0-9.\-]{1,20}$/.test(manualSymbol);

  return (
    <section className="panel p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="kicker">{t("kicker")}</p>
          <h2 className="headline mt-1 text-2xl">{t("title", { n: props.sessionNumber })}</h2>
          <p className="text-muted">{t.rich("deadline", { label: props.deadlineLabel, b: (c) => <b className="text-amber">{c}</b> })}</p>
        </div>
        <div className={`rounded-lg border px-3 py-2 text-sm ${!dirty && savedAt ? "border-gain/50 bg-gain/10 text-gain" : "border-gold/50 bg-gold/10 text-gold-bright"}`}>
          {!dirty && savedAt ? t("savedAt", { at: fmtDateTimeRome(savedAt) }) : savedAt ? t("unsaved") : t("neverSaved")}
        </div>
      </div>

      {fair && (
        <ExchangeClock schedule={fair.schedule} serverNow={fair.serverNow} mine={mineMics} dirty={dirtyMics} opensAt={fair.opensAt} deadline={fair.deadline} />
      )}

      {props.isCopy && (
        <p className="mt-4 rounded-lg border border-cyan/40 bg-cyan/10 px-3 py-2 text-sm text-ink/90">
          {t("copied")}
        </p>
      )}

      {locked.length > 0 && (
        <div className="mt-4 rounded-lg border border-gain/40 bg-gain/10 px-3 py-2 text-sm text-ink/90">
          {t.rich("colpo", {
            list: locked.map((l) => t("colpoItem", { symbol: l.symbol, min: fmtW(l.minWeight) })).join(", "),
            count: locked.length,
            g: (c) => <b className="text-gain">{c}</b>,
            i: (c) => <i>{c}</i>,
          })}
        </div>
      )}
      {brokenSaved && (
        <p className="mt-3 rounded-lg border border-loss/40 bg-loss/10 px-3 py-2 text-sm text-loss">
          {t("brokenSaved", { rest: props.fair ? t("brokenFair") : t("brokenCopy") })}
        </p>
      )}

      {/* Riepilogo */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label={t("statStocks")} value={`${rows.length} / ${numStocks}`} ok={rows.length === numStocks} />
        <Stat
          label={maxCashCents ? t("statStocksCash") : t("statWeights")}
          value={maxCashCents ? `${f.fmtNumber(totalCents / 100)}% + ${fmtW(cashPct)}%` : `${f.fmtNumber(totalCents / 100)}%`}
          ok={weightsOk}
        />
        <Stat label={t("statChanges")} value={referenceSymbols ? `${changes} / ${maxChanges}` : t("free")} ok={!referenceSymbols || changes <= maxChanges} />
        <Stat label={t("statCapital")} value={fmtMoney(capital)} ok />
      </div>

      {/* Barra della composizione */}
      {rows.length > 0 && (
        <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-black/50">
          {rows.map((r, i) => (
            <div key={r.symbol} title={`${r.symbol} ${r.weight}%`} style={{ width: `${Math.max(0, r.weight)}%`, background: colorOf(i) }} />
          ))}
          {cashPct > 0 && <div title={t("cashBar", { pct: fmtW(cashPct) })} className="bg-ivory/40" style={{ width: `${cashPct}%` }} />}
        </div>
      )}

      <div className="mt-5 grid gap-4 md:grid-cols-[2fr_1fr]">
        <div>
          <label className="label" htmlFor="pf-name">{t("name")}</label>
          <input id="pf-name" className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="flex items-end gap-2">
          <button type="button" className="btn-ghost w-full" onClick={equalize} disabled={!rows.length}>
            {t("equal")}
          </button>
        </div>
      </div>

      {/* Ricerca */}
      <div className="relative mt-5">
        <label className="label" htmlFor="pf-search">
          {full ? t("full", { n: numStocks }) : t("search")}
        </label>
        <input
          id="pf-search"
          className="input"
          placeholder={t("placeholder")}
          value={query}
          disabled={full}
          autoComplete="off"
          onChange={(e) => {
            setQuery(e.target.value);
            setSearchError(null);
            if (e.target.value.trim().length < 2) setHits([]);
          }}
        />
        {(hits.length > 0 || showManual || searching) && !full && (
          <ul className="absolute z-20 mt-1 max-h-80 w-full overflow-y-auto rounded-xl border border-line bg-panel-2 shadow-2xl">
            {searching && <li className="px-4 py-2 text-sm text-muted">{t("searching")}</li>}
            {hits.map((h) => {
              const already = symbols.includes(h.symbol);
              // «Prezzi senza vantaggio»: Borsa già chiusa (o senza orari) → non si aggiunge; il controllo vero resta sul server
              const g = fair ? groupOf(h.symbol) : null;
              const left = g ? Date.parse(g.at) - clock : null;
              const blocked = !!fair && (!g || left! <= 0) && !frozen.some((f) => f.symbol === h.symbol);
              const why = !fair ? null : !g ? t("noHours") : left! <= 0 ? t("closedAt", { label: labelOf(h.symbol, g), when: g.when }) : null;
              const soon = !blocked && left != null && left < 60 * 60_000 ? t("closesIn", { min: Math.max(1, Math.ceil(left / 60_000)) }) : null;
              return (
                <li key={h.symbol}>
                  <button
                    type="button"
                    disabled={already || adding !== null || blocked}
                    onClick={() => add(h.symbol)}
                    title={blocked && why ? t("blockedTitle", { why }) : undefined}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-gold/10 disabled:opacity-50"
                  >
                    <span className="w-24 shrink-0 font-display font-semibold text-gold-bright">{h.symbol}</span>
                    <span className="flex-1 truncate text-ink">{h.name}</span>
                    {blocked && why && <span className="shrink-0 text-xs text-loss">{why}</span>}
                    {soon && <span className="shrink-0 text-xs text-amber">{soon}</span>}
                    <span className="shrink-0 text-xs text-muted">{h.exchange}</span>
                    {adding === h.symbol && <span className="text-xs text-amber">{t("checking")}</span>}
                    {already && <span className="text-xs text-gain">{t("inserted")}</span>}
                  </button>
                </li>
              );
            })}
            {showManual && (
              <li>
                <button type="button" onClick={() => add(manualSymbol)} disabled={adding !== null} className="w-full px-4 py-2.5 text-left text-sm text-cyan hover:bg-cyan/10">
                  {t("addExact", { symbol: manualSymbol })} {adding === manualSymbol && t("checkingParen")}
                </button>
              </li>
            )}
          </ul>
        )}
        {searchError && <p className="mt-2 text-sm text-loss">{searchError}</p>}
        {!!props.minMarketCap && props.minMarketCap > 0 && (
          <p className="mt-1 text-xs text-muted">{t("minCap", { cap: fmtUsdCap(props.minMarketCap, locale) })}</p>
        )}
      </div>

      {/* Titoli */}
      <ul className="mt-5 space-y-2">
        {rows.length === 0 && (
          <li className="rounded-xl border border-dashed border-line p-6 text-center text-muted">
            {t("empty", { n: numStocks })}
          </li>
        )}
        {rows.map((r, i) => {
          const isNew = !!referenceSymbols?.length && !referenceSymbols.includes(r.symbol);
          const lock = locked.find((l) => l.symbol === r.symbol);
          const closed = isFrozen(r.symbol);
          const price = r.info?.price;
          const chg = r.info?.changePct;
          return (
            <li key={r.symbol} className="rounded-xl border border-line bg-bg/50 p-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: colorOf(i) }} />
                <StockLogo symbol={r.symbol} logoUrl={r.info?.logoUrl ?? null} size={38} />
                <div className="min-w-36 flex-1">
                  <div className="flex items-center gap-2">
                    <span data-stock-symbol className="font-display font-semibold text-ivory">{r.symbol}</span>
                    {isNew && <span className="rounded bg-amber/15 px-1.5 text-[10px] font-semibold uppercase text-amber">{t("newChange")}</span>}
                    {closed && (
                      <span className="rounded bg-gold/15 px-1.5 text-[10px] font-semibold uppercase text-gold-bright" title={t("closedBadgeTitle")}>
                        {t("closedBadge")}
                      </span>
                    )}
                    {lock && (
                      <span className="rounded bg-gain/15 px-1.5 text-[10px] font-semibold uppercase text-gain" title={t("lockTitle")}>
                        {t("lockBadge", { min: fmtW(lock.minWeight) })}
                      </span>
                    )}
                  </div>
                  <div className="truncate text-sm text-muted">
                    {r.info?.name} · {r.info?.exchange}
                  </div>
                  <div className="truncate text-xs text-muted/90">
                    <span className="text-cyan">{sectorLabel(r.info?.sector, locale)}</span>
                    {r.info?.industry && ` · ${r.info.industry}`} · {t("cap", { cap: fmtMarketCap(r.info?.marketCap, r.info?.currency) })}
                  </div>
                  {fair &&
                    (() => {
                      const g = groupOf(r.symbol);
                      if (!g) return <div className="text-xs text-loss">{t("noHoursRow")}</div>;
                      const left = Date.parse(g.at) - clock;
                      return left <= 0 ? (
                        <div className="text-xs text-muted">{t("rowClosed", { label: labelOf(r.symbol, g), when: g.when })}</div>
                      ) : (
                        <div className={`text-xs ${left < 60 * 60_000 ? "text-amber" : "text-ink/75"}`}>{t("rowOpen", { label: labelOf(r.symbol, g), when: g.when })}</div>
                      );
                    })()}
                </div>
                <div className="hidden sm:block" title={t("spark")}>
                  <Sparkline values={r.info?.sparkline ?? null} />
                </div>
                <div className="order-last w-full pl-[3.6rem] text-sm sm:order-none sm:w-auto sm:pl-0 sm:text-right">
                  {price != null ? (
                    <>
                      <div className="num text-ink">
                        {f.fmtPrice(price)} {r.info?.currency}
                      </div>
                      {chg != null && <div className={`num text-xs ${chg >= 0 ? "text-gain" : "text-loss"}`}>{t("today", { arrow: chg >= 0 ? "▲" : "▼", pct: f.fmtDecimal(Math.abs(chg), 2) })}</div>}
                      {props.fxBase && fxPairLabel(props.fxBase, r.info?.currency) && (
                        <div className="text-[11px] text-cyan" title={t("fxTitle")}>
                          💱 {fxPairLabel(props.fxBase, r.info?.currency)}
                        </div>
                      )}
                    </>
                  ) : (
                    <span className="text-muted">{t("noPrice")}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => remove(r.symbol)}
                  disabled={!!lock || closed}
                  title={closed ? t("removeClosed") : lock ? t("removeLocked") : undefined}
                  className="rounded-md px-2 py-1 text-loss hover:bg-loss/10 disabled:cursor-not-allowed disabled:opacity-30"
                  aria-label={t("remove", { symbol: r.symbol })}
                >
                  {lock || closed ? "🔒" : "✕"}
                </button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3 pl-5">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={0.5}
                  value={r.weight}
                  onChange={(e) => setWeight(r.symbol, e.target.valueAsNumber)}
                  disabled={closed}
                  className="h-2 min-w-40 flex-1 cursor-pointer accent-[var(--color-gold)] disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label={t("weightAria", { symbol: r.symbol })}
                />
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    step={0.01}
                    value={Number.isFinite(r.weight) ? r.weight : ""}
                    onChange={(e) => setWeight(r.symbol, e.target.valueAsNumber)}
                    disabled={closed}
                    className="input w-24 px-2 py-1.5 text-right disabled:opacity-50"
                    aria-label={t("weightPctAria", { symbol: r.symbol })}
                  />
                  <span className="text-muted">%</span>
                </div>
                <span className="num w-28 text-right text-gold-bright">{fmtMoney((capital * r.weight) / 100)}</span>
              </div>
            </li>
          );
        })}
        {props.cash && rows.length > 0 && (
          <li className="rounded-xl border border-dashed border-ivory/30 bg-bg/50 p-3" aria-label={t("cash")}>
            <div className="flex flex-wrap items-center gap-3">
              <span className="h-8 w-1.5 shrink-0 rounded-full bg-ivory/40" />
              <span className="flex h-[38px] w-[38px] items-center justify-center rounded-full bg-ivory/10 text-xl">💵</span>
              <div className="min-w-36 flex-1">
                <div className="font-display font-semibold text-ivory">{t("cash")}</div>
                <div className="text-sm text-muted">{t("cashRate", { rate: fmtW(props.cash.ratePct), max: fmtW(props.cash.maxPct) })}</div>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3 pl-5">
              <input
                type="range"
                min={0}
                max={props.cash.maxPct}
                step={0.5}
                value={cashPct}
                onChange={(e) => setCash(e.target.valueAsNumber)}
                className="h-2 min-w-40 flex-1 cursor-pointer accent-[var(--color-ivory)]"
                aria-label={t("cashAria")}
              />
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  max={props.cash.maxPct}
                  step={0.01}
                  value={cashPct}
                  onChange={(e) => setCash(e.target.valueAsNumber)}
                  className="input w-24 px-2 py-1.5 text-right"
                  aria-label={t("cashPctAria")}
                />
                <span className="text-muted">%</span>
              </div>
              <span className="num w-28 text-right text-gold-bright">{fmtMoney((capital * cashPct) / 100)}</span>
            </div>
            {cashPct > 0 && (
              <p className="mt-2 pl-5 text-xs text-muted">
                {t.rich("cashInterest", {
                  days: props.cash.sessionDays,
                  amount: fmtMoney(cashInterest((capital * cashPct) / 100, props.cash.ratePct, props.cash.sessionDays)),
                  b: (c) => <b className="text-gain">{c}</b>,
                })}
              </p>
            )}
          </li>
        )}
      </ul>

      {/* Composizione del portafoglio registrato */}
      {!dirty && savedAt && rows.length > 0 && (
        <div className="mt-5">
          <CompositionDonuts items={rows.map((r) => ({ symbol: r.symbol, weight: r.weight, sector: r.info?.sector ?? null }))} cashPct={cashPct} />
        </div>
      )}

      {/* Esito */}
      <div className="mt-5 space-y-3">
        {rows.length > 0 && errors.length > 0 && (
          <ul className="space-y-1 rounded-lg border border-line bg-bg/50 px-4 py-3 text-sm text-gold-bright">
            {errors.map((e) => (
              <li key={e}>• {e}</li>
            ))}
          </ul>
        )}
        {frozenProblems.map((g) => (
          <div key={`fp-${g.at}`} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-loss/40 bg-loss/10 px-4 py-3 text-sm text-ink" role="alert">
            <span>
              {t.rich("frozenProblem", {
                name: groupNames(g, tx("europe")).primary,
                when: g.when,
                rest: frozen.some((fr) => micsOf(g).has(exchangeOf(fr.symbol) ?? "")) ? t("frozenKept") : t("frozenNoAdd"),
                b: (c) => <b>{c}</b>,
              })}
            </span>
            <button type="button" className="btn-ghost shrink-0" onClick={() => restore(g)}>
              {t("restore", { title: g.title })}
            </button>
          </div>
        ))}
        {serverErrors.length > 0 && (
          <ul className="space-y-1 rounded-lg border border-loss/40 bg-loss/10 px-4 py-3 text-sm text-loss">
            {serverErrors.map((e) => (
              <li key={e}>• {e}</li>
            ))}
          </ul>
        )}
        <button type="button" className="btn-primary w-full" onClick={save} disabled={pending || errors.length > 0 || frozenProblems.length > 0 || !dirty}>
          {pending ? t("saving") : !dirty && savedAt ? t("savedBtn") : t("saveBtn")}
        </button>
        <p className="text-center text-xs text-muted">
          {t("footer", { fair: props.fair ? t("footerFair") : "" })}{" "}
          {props.fxBase ? t("footerFx", { cur: props.fxBase === "EUR" ? t("euro") : t("dollars") }) : t("footerNoFx")}
        </p>
      </div>
    </section>
  );
}

function Stat({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <div className={`rounded-lg border p-3 ${ok ? "border-line bg-bg/50" : "border-gold/50 bg-gold/10"}`}>
      <div className="font-mono font-semibold text-[10px] uppercase tracking-[0.1em] text-muted">{label}</div>
      <div className={`mt-1 font-display text-lg font-semibold ${ok ? "text-ivory" : "text-gold-bright"}`}>{value}</div>
    </div>
  );
}
