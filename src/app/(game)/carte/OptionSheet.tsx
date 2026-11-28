"use client";

import { useEffect, useState, useTransition } from "react";
import type { OptionOffer, OptionQuoteOffer } from "@/db";
import { CARDS, cardText } from "@/lib/cards-catalog";
import type { Format } from "@/lib/format";
import { useFormat, useLocale, useTranslations } from "@/i18n/client";
import { LOCALE_INFO } from "@/i18n/locales";
import { asTr } from "@/i18n/tr";
import { MAX_QUOTES, QUOTE_MINUTES, optionScenarios, typicalMove } from "@/lib/options";
import { buyOption, quoteOption, type OptionQuoteView } from "./option-actions";

/** Dati della stagione e della sessione per la scheda delle opzioni */
export type OptionContext = {
  deadline: string; // ultimo momento per comprare (ora italiana)
  expiry: string; // scadenza: chiusura dell'ultimo giorno della sessione (ora italiana)
  sessionNumber: number;
  sessionDays: number;
  markupPct: number;
  ratePct: number;
  volFloorPct: number;
  newStockVolPct: number;
  initialCapital: number;
  nicknames: Record<number, string>;
  currency: "USD" | "EUR"; // valuta degli importi della stagione
};

export type OptionCardData = {
  id: number;
  type: "airbag" | "autostop";
  notional: number | null;
  offers: OptionOffer[];
  quotesUsed: number;
  lastQuote: OptionQuoteView | null;
};

/** Percentuale senza segno con decimali fissi («1,25%») */
const plainOf = (f: Format) => (v: number, d = 2) => `${f.fmtDecimal(v * 100, d)}%`;
const tone = (v: number) => (v > 1e-9 ? "text-gain" : v < -1e-9 ? "text-loss" : "text-ink");

function useClock(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

export function OptionSheet({
  card,
  ctx,
  played,
  maxPlayed,
  otherReady,
  onClose,
  onBought,
}: {
  card: OptionCardData;
  ctx: OptionContext;
  played: number; // carte già usate nella sessione (la 2ª richiesta di prezzo di questa carta compresa)
  maxPlayed: number;
  otherReady: string[]; // altre carte ancora da usare nella sessione
  onClose: () => void;
  onBought: (text: string) => void;
}) {
  const t = useTranslations("optionSheet");
  const f = useFormat();
  const { fmtPct, fmtNumber } = f;
  const plain = plainOf(f);
  const fmtMoney = f.moneyFmt(ctx.currency);
  const info = { ...CARDS[card.type], ...cardText(card.type, asTr(useTranslations("cardInfo"))) };
  const isPut = card.type === "airbag";
  const notional = card.notional ?? 0;
  const [quote, setQuote] = useState<OptionQuoteView | null>(card.lastQuote);
  const [receivedAt, setReceivedAt] = useState(() => Date.now()); // quando il prezzo è arrivato al browser
  const [quotesUsed, setQuotesUsed] = useState(card.quotesUsed);
  const [ref, setRef] = useState<number | null>(isPut ? (card.offers[0]?.userId ?? null) : null);
  const [confirmFinal, setConfirmFinal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const now = useClock(!!quote);

  const left = quote ? Math.max(0, receivedAt + quote.validMs - now) : 0;
  const valid = !!quote && left > 0;
  const nextIsFinal = quotesUsed + 1 === MAX_QUOTES;
  const canQuote = quotesUsed < MAX_QUOTES && !pending;
  // la 1ª richiesta non conta ancora: con 2 carte già usate non si può comprare
  const slotsFull = quotesUsed < MAX_QUOTES && played >= maxPlayed;
  const lastSlot = played === maxPlayed - 1 && quotesUsed < MAX_QUOTES && otherReady.length > 0;

  const chosenOffer = card.offers.find((o) => o.userId === ref) ?? null;
  const chosenQuote = quote?.offers.find((o) => o.userId === ref) ?? null;
  const premiumPct = chosenQuote?.premiumPct ?? chosenOffer?.premiumPct ?? card.offers[0]?.premiumPct ?? 0;
  const seasonPerf = notional / ctx.initialCapital - 1;
  const afterPremium = seasonPerf - (notional * premiumPct) / ctx.initialCapital;
  const name = (userId: number) => ctx.nicknames[userId] ?? `#${userId}`;

  function askPrice() {
    setError(null);
    start(async () => {
      const res = await quoteOption(card.id, nextIsFinal && confirmFinal);
      if (res.error || !res.quote) return setError(res.error ?? t("error"));
      setQuote(res.quote);
      setReceivedAt(Date.now());
      setQuotesUsed(res.quote.number);
      setConfirmFinal(false);
    });
  }

  function buy() {
    if (!quote || ref == null) return;
    setError(null);
    start(async () => {
      const res = await buyOption(card.id, quote.id, isPut ? undefined : ref);
      if (res.error) return setError(res.error);
      onBought(isPut ? t("boughtAirbag") : t("boughtAutostop"));
    });
  }

  const mm = Math.floor(left / 60000);
  const ss = Math.floor((left % 60000) / 1000);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={info.icon} alt="" className="h-12 w-12" />
        <div>
          <h2 className="headline text-2xl">{info.name}</h2>
          {info.motto && <p className="text-sm italic text-gold">«{info.motto}»</p>}
          <p className="text-sm text-muted">{info.effect}.</p>
        </div>
      </div>

      {/* Scheda dell'opzione */}
      <section aria-label={t("sheetTitle")} className="rounded-xl border border-line bg-bg/50 p-4">
        <h3 className="font-display text-xs font-semibold uppercase tracking-widest text-gold">{t("sheetTitle")}</h3>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted">{t("type")}</dt>
          <dd className="text-ivory">{isPut ? t("typePut") : t("typeCall")}</dd>
          <dt className="text-muted">{t("underlying")}</dt>
          <dd className="text-ivory">{isPut ? t("underlyingPut", { n: ctx.sessionNumber }) : t("underlyingCall", { n: ctx.sessionNumber })}</dd>
          <dt className="text-muted">{t("notional")}</dt>
          <dd className="num text-ivory">{t("notionalValue", { amount: fmtMoney(notional) })}</dd>
          <dt className="text-muted">{t("strike")}</dt>
          <dd className="num text-ivory">{isPut ? t("strikePut", { amount: fmtMoney(card.offers[0]?.strike ?? notional) }) : t("strikeCall")}</dd>
          <dt className="text-muted">{t("expiry")}</dt>
          <dd className="text-ivory">{t("expiryValue", { at: ctx.expiry, days: ctx.sessionDays })}</dd>
          <dt className="text-muted">{t("payoff")}</dt>
          <dd className="text-ivory">{isPut ? t("payoffPut") : t("payoffCall")}</dd>
          <dt className="text-muted">{t("model")}</dt>
          <dd className="text-ivory">{t("modelValue", { markup: fmtNumber(ctx.markupPct), rate: fmtNumber(ctx.ratePct) })}</dd>
        </dl>
      </section>

      {/* Volatilità e premio */}
      {isPut ? (
        card.offers[0] && (
          <section className="rounded-xl border border-gold/40 bg-gold/5 p-4">
            <p className="text-sm">
              {t.rich("volatilityPut", {
                sigma: plain(card.offers[0].sigma, 1),
                days: ctx.sessionDays,
                move: plain(typicalMove(card.offers[0].sigma, ctx.sessionDays), 1),
                hi: (c) => <b className="num text-gold-bright">{c}</b>,
                b: (c) => <b className="num">{c}</b>,
              })}
            </p>
            <p className="mt-2 text-sm">
              {t.rich("premiumLine", {
                which: chosenQuote ? t("premiumOfQuote") : t("premiumIndicative"),
                pct: plain(premiumPct),
                amount: fmtMoney(notional * premiumPct),
                hi: (c) => <b className="num text-gold-bright">{c}</b>,
              })}
            </p>
          </section>
        )
      ) : (
        <section className="space-y-2">
          <div className="label">{t("autostopWhich")}</div>
          {card.offers.map((o) => {
            const q = quote?.offers.find((x) => x.userId === o.userId);
            const p = q?.premiumPct ?? o.premiumPct;
            return (
              <button
                key={`ref-${o.userId}`}
                type="button"
                onClick={() => setRef(o.userId)}
                className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${ref === o.userId ? "border-gold bg-gold/10" : "border-line bg-bg/50 hover:border-gold/50"}`}
              >
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-ivory">{name(o.userId)}</div>
                  <div className="text-xs text-muted">
                    {t("offerDetail", {
                      sigma: plain(o.sigma, 1),
                      days: ctx.sessionDays,
                      move: plain(typicalMove(o.sigma, ctx.sessionDays), 1),
                      today: q ? t("offerToday", { pct: fmtPct(q.spot / q.strike - 1) }) : "",
                    })}
                  </div>
                </div>
                <div className="text-right">
                  <div className="num font-semibold text-gold-bright">{plain(p)}</div>
                  <div className="num text-xs text-muted">{fmtMoney(notional * p)}</div>
                </div>
              </button>
            );
          })}
          <p className="text-xs text-muted">{quote ? t("premiumsOfQuote") : t("premiumsIndicative")}</p>
        </section>
      )}

      <p className="text-sm">
        {t.rich("seasonPerf", {
          nowPct: fmtPct(seasonPerf),
          afterPct: fmtPct(afterPremium),
          n: ctx.sessionNumber,
          now: (c) => <b className={`num ${tone(seasonPerf)}`}>{c}</b>,
          after: (c) => <b className={`num ${tone(afterPremium)}`}>{c}</b>,
          note: (c) => <span className="text-muted">{c}</span>,
        })}
      </p>

      {/* Scenari */}
      <section aria-label={t("scenariosAria")}>
        <div className="label">{isPut ? t("scenariosPut") : t("scenariosCall")}</div>
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-sm">
            <thead className="bg-panel-2 text-left font-mono font-semibold text-[11px] uppercase tracking-[0.1em] text-muted">
              <tr>
                <th className="px-3 py-1.5">{t("colMove")}</th>
                <th className="px-3 py-1.5 text-right">{t("colPays")}</th>
                <th className="px-3 py-1.5 text-right">{t("colNet")}</th>
              </tr>
            </thead>
            <tbody>
              {optionScenarios(isPut ? "put" : "call", premiumPct).map((s) => (
                <tr key={`sc-${s.move}`} className="border-t border-line">
                  <td className={`num px-3 py-1.5 ${tone(s.move)}`}>{fmtPct(s.move, 0)}</td>
                  <td className="num px-3 py-1.5 text-right">{s.payoff > 0 ? `${plain(s.payoff)} = ${fmtMoney(notional * s.payoff)}` : "—"}</td>
                  <td className={`num px-3 py-1.5 text-right font-semibold ${tone(s.net)}`}>{fmtPct(s.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {isPut && <p className="mt-1 text-xs text-muted">{t("airbagNote")}</p>}
      </section>

      <HowComputed card={card} ctx={ctx} quote={quote} refUserId={ref} name={name} />

      {/* Fai il prezzo / Compra */}
      <section className="space-y-3 rounded-xl border border-line bg-bg/60 p-4">
        <p className="text-sm">
          {t.rich("buyBy", {
            at: ctx.deadline,
            used: quotesUsed,
            max: MAX_QUOTES,
            played,
            maxPlayed,
            deadline: (c) => <b className="text-amber">{c}</b>,
            n: (c) => <b className="num">{c}</b>,
          })}
        </p>
        {valid && quote && (
          <p className="rounded-lg border border-gold/50 bg-gold/10 px-3 py-2 text-sm">
            {t.rich("validFor", { n: quote.number, time: `${mm}:${String(ss).padStart(2, "0")}`, hi: (c) => <b className="num text-gold-bright">{c}</b> })}
          </p>
        )}
        {quote && !valid && quotesUsed < MAX_QUOTES && <p className="text-sm text-muted">{t("expiredFirst", { min: QUOTE_MINUTES })}</p>}
        {quote && !valid && quotesUsed >= MAX_QUOTES && <p className="text-sm text-loss">{t("expiredSecond")}</p>}
        {slotsFull && <p className="text-sm text-amber">{t("slotsFull", { max: maxPlayed })}</p>}
        {lastSlot && !slotsFull && <p className="text-sm text-amber">{t("lastSlot", { list: otherReady.join(", ") })}</p>}

        {canQuote && !slotsFull && (!valid || quotesUsed < MAX_QUOTES) && (
          <div className="space-y-2">
            {nextIsFinal && (
              <label className="flex items-start gap-2 rounded-lg border border-loss/60 bg-loss/10 px-3 py-2 text-sm">
                <input type="checkbox" className="mt-1" checked={confirmFinal} onChange={(e) => setConfirmFinal(e.target.checked)} />
                <span>{t.rich("finalConfirm", { min: QUOTE_MINUTES, b: (c) => <b>{c}</b> })}</span>
              </label>
            )}
            {!nextIsFinal && (
              <p className="text-xs text-muted">{t("quoteHelp", { min: QUOTE_MINUTES, max: MAX_QUOTES })}</p>
            )}
            <button type="button" className="btn-ghost w-full" disabled={pending || (nextIsFinal && !confirmFinal)} onClick={askPrice}>
              {pending ? "..." : nextIsFinal ? t("quoteFinal") : t("quote")}
            </button>
          </div>
        )}
        {error && <p className="text-sm text-loss">{error}</p>}
        <div className="flex gap-3">
          <button type="button" className="btn-ghost flex-1" onClick={onClose}>
            {quotesUsed >= MAX_QUOTES && valid ? t("giveUp") : t("close")}
          </button>
          <button type="button" className="btn-primary flex-1" disabled={!valid || ref == null || pending || (quote!.number < MAX_QUOTES && slotsFull)} onClick={buy}>
            {pending ? "..." : t("buyAt", { pct: plain(premiumPct) })}
          </button>
        </div>
      </section>
    </div>
  );
}

/** «Come è stato calcolato questo prezzo»: tutti i dati per rifare il conto */
function HowComputed({
  card,
  ctx,
  quote,
  refUserId,
  name,
}: {
  card: OptionCardData;
  ctx: OptionContext;
  quote: OptionQuoteView | null;
  refUserId: number | null;
  name: (id: number) => string;
}) {
  const t = useTranslations("optionSheet.how");
  const ts = useTranslations("optionSheet");
  const f = useFormat();
  const { fmtNumber } = f;
  const plain = plainOf(f);
  const fmtMoney = f.moneyFmt(ctx.currency);
  // rapporti con al massimo 4 decimali («1,0123»)
  const intl = LOCALE_INFO[useLocale()].intl;
  const ratio = (v: number) => v.toLocaleString(intl, { maximumFractionDigits: 4 });
  const offer = card.offers.find((o) => o.userId === refUserId) ?? card.offers[0];
  if (!offer) return null;
  const q: OptionQuoteOffer | undefined = quote?.offers.find((o) => o.userId === offer.userId);
  const spot = q?.spot ?? offer.strike;
  const fair = q?.fairPct ?? offer.fairPct;
  const premium = q?.premiumPct ?? offer.premiumPct;
  return (
    <details className="rounded-xl border border-line bg-bg/40 p-4 text-sm">
      <summary className="cursor-pointer font-display text-xs font-semibold uppercase tracking-widest text-gold">{t("title")}</summary>
      <p className="mt-2 text-muted">
        {card.type === "autostop" && t("portfolioOf", { nick: name(offer.userId) })}
        {q ? t("dataQuote", { n: quote!.number }) : t("dataAssigned")}
      </p>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted">{t("spot")}</dt>
        <dd className="num">{fmtMoney(spot)}</dd>
        <dt className="text-muted">{ts("strike")}</dt>
        <dd className="num">{fmtMoney(offer.strike)}</dd>
        <dt className="text-muted">{t("ratio")}</dt>
        <dd className="num">{ratio(spot / offer.strike)}</dd>
        <dt className="text-muted">{t("duration")}</dt>
        <dd className="num">{t("durationValue", { days: ctx.sessionDays, years: ratio(ctx.sessionDays / 252) })}</dd>
        <dt className="text-muted">{t("rate")}</dt>
        <dd className="num">{t("rateValue", { rate: fmtNumber(ctx.ratePct) })}</dd>
        <dt className="text-muted">{t("vol3m")}</dt>
        <dd className="num">{offer.sigma3m != null ? plain(offer.sigma3m, 1) : "—"}</dd>
        <dt className="text-muted">{t("ewma")}</dt>
        <dd className="num">{offer.sigmaEwma != null ? plain(offer.sigmaEwma, 1) : "—"}</dd>
        <dt className="text-muted">{t("floor")}</dt>
        <dd className="num">{fmtNumber(ctx.volFloorPct)}%</dd>
        <dt className="text-muted">{t("volUsed")}</dt>
        <dd className="num font-semibold text-gold-bright">{plain(offer.sigma, 1)}</dd>
        <dt className="text-muted">{t("fair")}</dt>
        <dd className="num">{plain(fair, 3)}</dd>
        <dt className="text-muted">{t("markup")}</dt>
        <dd className="num">+{fmtNumber(ctx.markupPct)}%</dd>
        <dt className="text-muted">{t("premium")}</dt>
        <dd className="num font-semibold text-gold-bright">
          {plain(premium, 3)} × {fmtMoney(card.notional ?? 0)} = {fmtMoney((card.notional ?? 0) * premium)}
        </dd>
      </dl>
      <table className="mt-3 w-full text-xs">
        <thead className="text-left text-muted">
          <tr>
            <th className="py-1">{t("colStock")}</th>
            <th className="py-1 text-right">{t("colWeight")}</th>
            <th className="py-1 text-right">{t("vol3m")}</th>
            {q && <th className="py-1 text-right">{t("colPrice")}</th>}
          </tr>
        </thead>
        <tbody>
          {offer.stocks.map((s) => (
            <tr key={`st-${s.symbol}`} className="border-t border-line">
              <td className="py-1 font-display">{s.symbol}</td>
              <td className="num py-1 text-right">{fmtNumber(s.weight)}%</td>
              <td className="num py-1 text-right">
                {plain(s.sigma, 1)}
                {s.fallback && <span className="text-amber">{t("fallback", { pct: fmtNumber(ctx.newStockVolPct) })}</span>}
              </td>
              {q && <td className="num py-1 text-right">{ratioOrDash(q.prices.find((p) => p.symbol === s.symbol)?.price, ratio)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-muted">{t("method")}</p>
    </details>
  );
}

/** Numero con al massimo 4 decimali, o «—» se manca */
function ratioOrDash(v: number | undefined, fmt: (v: number) => string) {
  return v != null ? fmt(v) : "—";
}
