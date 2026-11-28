// I timer del tabellone: cosa contare e fino a quando (funzione pura, calcolata dalle date di stagione)
import {
  countTradingDays,
  marketCloseInstant,
  marketOpenInstant,
  nextTradingDay,
  nyParts,
  prevTradingDay,
  type ClosedDays,
} from "./calendar";
import { rebalanceOpensAt, seasonState, type SessionDates } from "./season-state";
import { exchangeSchedule } from "./fair-timing";
import { fairRebalanceOpenDay } from "./season-plan";
import { makeFormat } from "./format";
import { translator } from "../i18n/messages";
import { DEFAULT_LOCALE, type Locale } from "../i18n/locales";

/** «Prezzi senza vantaggio»: fino a quando si cambiano i titoli di una Borsa (sotto-timer della scadenza del portafoglio) */
export type SubTimer = {
  label: string; // «Tokyo (.T)»
  target: string; // istante ISO del blocco
  caption: string; // «lun 16/11 alle 07:30» (ora italiana)
  wallStreet: boolean;
};

export type Timer = {
  key: "session" | "rebalance" | "elapsed" | "season";
  label: string;
  mode: "countdown" | "elapsed";
  tone: "amber" | "gold" | "gain" | "cyan";
  target: string; // istante ISO: fine del conto alla rovescia, oppure inizio del tempo trascorso
  progress?: { from: string; to: string }; // per la barra di avanzamento
  caption: string; // es. "lun 17 nov · 15:30"
  tradingDays: string; // es. "14 giorni di Borsa"
  subs?: SubTimer[]; // solo per la scadenza del portafoglio con «Prezzi senza vantaggio»: le Borse principali
} | {
  key: "session" | "rebalance" | "elapsed" | "season";
  label: string;
  mode: "idle";
  tone: "amber" | "gold" | "gain" | "cyan";
  message: string;
};


/** Giorni di Borsa ancora da giocare/attendere da oggi (escluso se già chiuso) fino a `to` incluso */
function tradingDaysLeft(today: string, nowAfterClose: boolean, to: string, extra?: ClosedDays) {
  const from = nowAfterClose ? nextTradingDay(today, extra) : today;
  return from > to ? 0 : countTradingDays(from, to, extra);
}

export function buildTimers(sessions: SessionDates[], now: Date, extra?: ClosedDays, opts: { fairTiming?: boolean; locale?: Locale } = {}): Timer[] {
  const t = translator(opts.locale ?? DEFAULT_LOCALE, "timers");
  const whenFmt = { format: makeFormat(opts.locale ?? DEFAULT_LOCALE).fmtWhenRome };
  /** Testo per i giorni di Borsa che mancano prima di un evento */
  const waitText = (wait: number) => (wait === 0 ? t("nextDay") : t("afterDays", { count: wait }));
  const sorted = [...sessions].sort((a, b) => a.number - b.number);
  if (sorted.length === 0) return [];
  const state = seasonState(sorted, now, opts);
  const { date: today, minutes } = nyParts(now);
  const afterClose = minutes >= 16 * 60;
  const first = sorted[0];
  const last = sorted.at(-1)!;
  const iso = (d: Date) => d.toISOString();
  const timers: Timer[] = [];

  // 1. Inizio della prossima sessione (campanella delle 9:30 di New York)
  const upcoming = sorted.find((s) => marketOpenInstant(s.startDate) > now);
  if (upcoming) {
    const open = marketOpenInstant(upcoming.startDate);
    const wait = tradingDaysLeft(today, afterClose, prevTradingDay(upcoming.startDate, extra), extra);
    timers.push({
      key: "session",
      label: t("sessionGo", { n: upcoming.number }),
      mode: "countdown",
      tone: "cyan",
      target: iso(open),
      caption: whenFmt.format(open),
      tradingDays: waitText(wait),
    });
  } else {
    timers.push({ key: "session", label: t("sessionStart"), mode: "idle", tone: "cyan", message: t("lastSessionRunning") });
  }

  // 2. Ribilanciamento: se aperto conta alla scadenza, altrimenti all'apertura del prossimo
  if (state.rebalance) {
    const { session, deadline } = state.rebalance;
    timers.push({
      key: "rebalance",
      label: t("deadline", { n: session.number }),
      mode: "countdown",
      tone: "amber",
      target: iso(deadline),
      caption: t("rebalanceOpenCaption", { when: whenFmt.format(deadline) }),
      tradingDays: t("daysToDecide", { count: tradingDaysLeft(today, afterClose, session.entryDate, extra) }),
      ...(opts.fairTiming && {
        subs: exchangeSchedule(session.entryDate, opts.locale ?? DEFAULT_LOCALE)
          .filter((g) => g.main)
          .map((g) => ({ label: g.short, target: g.at, caption: g.when, wallStreet: g.wallStreet })),
      }),
    });
  } else {
    const nextReb = sorted.find((s) => rebalanceOpensAt(s, sorted, opts) > now);
    if (nextReb) {
      const opens = rebalanceOpensAt(nextReb, sorted, opts);
      // «Prezzi senza vantaggio»: si apre alla chiusura di Wall Street del giorno prima
      const openDay = opts.fairTiming ? fairRebalanceOpenDay(nextReb, sorted) : null;
      const wait = openDay
        ? tradingDaysLeft(today, afterClose, prevTradingDay(openDay, extra), extra)
        : tradingDaysLeft(today, afterClose, prevTradingDay(nextReb.rebalanceStartDate, extra), extra);
      timers.push({
        key: "rebalance",
        label: t("opensRebalance", { n: nextReb.number }),
        mode: "countdown",
        tone: "amber",
        target: iso(opens),
        caption: whenFmt.format(opens),
        tradingDays: openDay
          ? wait === 0
            ? t("atWallStreetClose")
            : t("atWallStreetCloseAfter", { count: wait })
          : waitText(wait),
      });
    } else {
      timers.push({ key: "rebalance", label: t("rebalance"), mode: "idle", tone: "amber", message: t("noMoreRebalance") });
    }
  }

  // 3. Tempo trascorso della sessione in corso
  if (state.current) {
    const s = state.current;
    const start = marketOpenInstant(s.startDate);
    const end = marketCloseInstant(s.endDate);
    const total = countTradingDays(s.startDate, s.endDate, extra);
    const played = Math.min(total, countTradingDays(s.startDate, today, extra));
    timers.push({
      key: "elapsed",
      label: t("sessionRunning", { n: s.number }),
      mode: "elapsed",
      tone: "gain",
      target: iso(start),
      progress: { from: iso(start), to: iso(end) },
      caption: t("endAt", { when: whenFmt.format(end) }),
      tradingDays: t("dayOf", { played, total }),
    });
  } else {
    timers.push({
      key: "elapsed",
      label: t("sessionRunningIdle"),
      mode: "idle",
      tone: "gain",
      message: state.phase === "finished" ? t("seasonOver") : t("noSessionRacing"),
    });
  }

  // 4. Fine stagione
  const seasonEnd = marketCloseInstant(last.endDate);
  if (seasonEnd > now) {
    timers.push({
      key: "season",
      label: t("seasonEnd"),
      mode: "countdown",
      tone: "gold",
      target: iso(seasonEnd),
      progress: { from: iso(marketOpenInstant(first.startDate)), to: iso(seasonEnd) },
      caption: whenFmt.format(seasonEnd),
      tradingDays: t("daysToEnd", { count: tradingDaysLeft(today, afterClose, last.endDate, extra) }),
    });
  } else {
    timers.push({ key: "season", label: t("seasonEnd"), mode: "idle", tone: "gold", message: t("seasonOver") });
  }

  return timers;
}
