"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "@/components/Link";
import type { SubTimer, Timer } from "@/lib/timers";
import { useTranslations } from "@/i18n/client";

// glow = alone dietro le cifre del tabellone (richiesta dell'utente: come nella versione 2.3), nei colori del nuovo stile
const TONE = {
  amber: { text: "text-amber", bar: "bg-amber", glow: "rgb(255 159 28 / .55)" },
  gold: { text: "text-gold-bright", bar: "bg-gold", glow: "rgb(240 205 120 / .5)" },
  gain: { text: "text-gain", bar: "bg-gain", glow: "rgb(51 224 122 / .5)" },
  cyan: { text: "text-cyan", bar: "bg-cyan", glow: "rgb(90 174 255 / .5)" },
} as const;

// Ora che scorre: parte dall'ora del server (identica in pagina e nel browser) e poi avanza ogni secondo
export function useTicker(serverNow: string, everyMs = 1000) {
  const serverMs = Date.parse(serverNow);
  const [now, setNow] = useState(serverMs);
  useEffect(() => {
    const offset = serverMs - Date.now(); // rispetta anche la macchina del tempo
    const id = setInterval(() => setNow(Date.now() + offset), everyMs);
    return () => clearInterval(id);
  }, [serverMs, everyMs]);
  return now;
}

function split(ms: number) {
  const t = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(t / 86400), h: Math.floor((t % 86400) / 3600), m: Math.floor((t % 3600) / 60), s: t % 60 };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** «01:12:40», «2g 03:10:05» (in inglese «2d 03:10:05»: la lettera dei giorni arriva dal dizionario, `clock.dayShort`) */
export function countdownText(ms: number, dayShort = "g"): string {
  const { d, h, m, s } = split(ms);
  return `${d > 0 ? `${d}${dayShort} ` : ""}${pad(h)}:${pad(m)}:${pad(s)}`;
}

/** Sotto-timer della scadenza del portafoglio («Prezzi senza vantaggio»): le Borse principali, in ordine di chiusura */
function ExchangeSubTimers({ subs, now }: { subs: SubTimer[]; now: number }) {
  const next = subs.find((x) => Date.parse(x.target) > now);
  const t = useTranslations("clock");
  return (
    <div className="border-t border-line px-4 py-4" aria-label={t("subsAria")}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-amber">
          {t("subsTitle")}
        </span>
        <Link href="/portafoglio" className="text-xs text-gold hover:underline">
          {t("allExchanges")}
        </Link>
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {subs.map((x) => {
          const left = Date.parse(x.target) - now;
          const closed = left <= 0;
          const isNext = x === next;
          return (
            <li
              key={x.target + x.label}
              className={`border px-3 py-2 text-sm ${closed ? "border-line text-muted" : isNext ? "border-amber/60 bg-tint-warn" : "border-line bg-bg"}`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <b className={closed ? "font-semibold" : "font-semibold text-ivory"}>
                  {closed ? "🔒" : "🕒"} {x.label}
                </b>
                {!closed && <span className={`font-mono tabular-nums ${isNext ? "text-amber" : "text-ink/85"}`}>{countdownText(left, t("dayShort"))}</span>}
              </div>
              <div className="text-xs text-muted">
                {closed ? t("subClosed", { when: x.caption }) : x.wallStreet ? t("subDeadline", { when: x.caption }) : t("subUntil", { when: x.caption })}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Tile({ value, code, unit, tone }: { value: string; code: string; unit: string; tone: keyof typeof TONE }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
      <div
        data-unit={code}
        className={`relative w-full overflow-hidden border border-line bg-black py-1 text-center font-mono text-xl font-medium leading-none tabular-nums sm:py-1.5 sm:text-[26px] ${TONE[tone].text}`}
        style={{ textShadow: `0 0 12px ${TONE[tone].glow}`, boxShadow: "inset 0 -12px 18px rgb(255 255 255 / .03)" }}
      >
        {value}
        {/* linea delle «palette» del tabellone */}
        <span className="absolute inset-x-0 top-1/2 h-px bg-white/10" />
      </div>
      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">{unit}</span>
    </div>
  );
}

function useRefreshAtZero(timers: Timer[], now: number) {
  const router = useRouter();
  const done = useRef(new Set<string>());
  useEffect(() => {
    for (const t of timers) {
      if (t.mode !== "countdown") continue;
      const key = t.key + t.target;
      if (Date.parse(t.target) <= now && !done.current.has(key)) {
        done.current.add(key);
        router.refresh(); // evento raggiunto: aggiorna i timer dal server
      }
    }
  }, [timers, now, router]);
}

export function MarketClockBoard({ timers, serverNow }: { timers: Timer[]; serverNow: string }) {
  const now = useTicker(serverNow);
  useRefreshAtZero(timers, now);
  const t = useTranslations("clock");
  if (!timers.length) return null;

  return (
    <section className="panel overflow-hidden">
      <div className="band">
        <h2>{t("board")}</h2>
        <span className="flex items-center gap-2 text-gain">
          <span className="h-2 w-2 animate-pulse rounded-full bg-gain" /> {t("live")}
        </span>
      </div>
      <div className="grid gap-px bg-line sm:grid-cols-2 xl:grid-cols-4">
        {timers.map((tm) => {
          if (tm.mode === "idle") {
            return (
              <div key={tm.key} className="flex min-h-36 flex-col justify-center gap-2 bg-panel p-4">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{tm.label}</span>
                <span className="text-ink/70">{tm.message}</span>
              </div>
            );
          }
          const target = Date.parse(tm.target);
          const { d, h, m, s } = split(tm.mode === "countdown" ? target - now : now - target);
          const pct = tm.progress
            ? Math.min(100, Math.max(0, ((now - Date.parse(tm.progress.from)) / (Date.parse(tm.progress.to) - Date.parse(tm.progress.from))) * 100))
            : null;
          return (
            <div key={tm.key} className="flex flex-col gap-2.5 bg-panel p-4">
              <div className="flex items-baseline justify-between gap-2">
                <span className={`truncate font-mono text-[11px] font-semibold uppercase tracking-[0.1em] ${TONE[tm.tone].text}`}>{tm.label}</span>
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">{tm.mode === "countdown" ? t("left") : t("elapsed")}</span>
              </div>
              {/* telefono: cifre a sinistra e spiegazione a destra (tabellone compatto); PC: una sotto l'altra */}
              <div className="flex items-center gap-3 sm:flex-col sm:items-stretch">
                <div className="flex w-[55%] shrink-0 items-start gap-1 sm:w-full sm:gap-1.5">
                  <Tile value={pad(d)} code="giorni" unit={t("days")} tone={tm.tone} />
                  <Tile value={pad(h)} code="ore" unit={t("hours")} tone={tm.tone} />
                  <Tile value={pad(m)} code="min" unit={t("min")} tone={tm.tone} />
                  <Tile value={pad(s)} code="sec" unit={t("sec")} tone={tm.tone} />
                </div>
                {pct !== null && (
                  <div className="hidden h-1 overflow-hidden bg-bg sm:block">
                    <div className={`h-full ${TONE[tm.tone].bar}`} style={{ width: `${pct}%` }} />
                  </div>
                )}
                <div className="min-w-0 text-sm">
                  <div className="text-ink/85">{tm.tradingDays}</div>
                  <div className="font-mono text-[11px] text-muted">{tm.caption}</div>
                </div>
              </div>
              {pct !== null && (
                <div className="h-1 overflow-hidden bg-bg sm:hidden">
                  <div className={`h-full ${TONE[tm.tone].bar}`} style={{ width: `${pct}%` }} />
                </div>
              )}
            </div>
          );
        })}
      </div>
      {timers.map((tm) => (tm.key === "rebalance" && tm.mode === "countdown" && tm.subs?.length ? <ExchangeSubTimers key="subs" subs={tm.subs} now={now} /> : null))}
    </section>
  );
}

/** Versione compatta sempre visibile sotto il nastro (nascosta in dashboard, dove c'è il tabellone) */
export function MarketClockStrip({ timers, serverNow, seasonName = null }: { timers: Timer[]; serverNow: string; seasonName?: string | null }) {
  const pathname = usePathname();
  const now = useTicker(serverNow);
  const tc = useTranslations("clock");
  useRefreshAtZero(timers, now);
  if (!timers.length || pathname === "/") return null;
  return (
    <div className="border-b border-line bg-panel">
      {/* telefono: griglia a 2 colonne (niente scorrimento di lato); PC: una riga */}
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-x-4 gap-y-1.5 px-4 py-2 font-mono text-[11px] sm:flex sm:gap-6 sm:overflow-x-auto sm:py-1.5">
        {/* con più stagioni aperte: di quale stagione sono le scadenze */}
        {seasonName && <span className="col-span-2 shrink-0 whitespace-nowrap font-semibold uppercase tracking-[0.1em] text-gold">{seasonName}</span>}
        {timers.map((t) => {
          if (t.mode === "idle") return null;
          const target = Date.parse(t.target);
          const { d, h, m, s } = split(t.mode === "countdown" ? target - now : now - target);
          return (
            <span key={t.key} className="flex min-w-0 shrink-0 flex-col whitespace-nowrap sm:flex-row sm:items-center sm:gap-2">
              <span className="truncate uppercase tracking-[0.06em] text-muted">{t.label}</span>
              <span className={`font-mono font-semibold tabular-nums ${TONE[t.tone].text}`}>
                {d > 0 && `${d}${tc("dayShort")} `}
                {pad(h)}:{pad(m)}:{pad(s)}
              </span>
            </span>
          );
        })}
        {/* «Prezzi senza vantaggio»: la prossima Borsa che chiude prima di Wall Street */}
        {timers.map((t) => {
          if (t.key !== "rebalance" || t.mode !== "countdown") return null;
          const next = t.subs?.find((x) => !x.wallStreet && Date.parse(x.target) > now);
          if (!next) return null;
          return (
            <span key="next-exchange" className="flex min-w-0 shrink-0 flex-col whitespace-nowrap sm:flex-row sm:items-center sm:gap-2" title={tc("nextExchangeTitle", { when: next.caption })}>
              <span className="truncate uppercase tracking-[0.06em] text-muted">{tc("closes", { label: next.label })}</span>
              <span className="font-mono font-semibold tabular-nums text-amber">{countdownText(Date.parse(next.target) - now, tc("dayShort"))}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
