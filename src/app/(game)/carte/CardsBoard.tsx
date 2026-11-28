"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import confetti from "canvas-confetti";
import { playAttackCard, playMarketSwap, playOwnStockCard, playRobinHood } from "./actions";
import { CARDS, cardKindText, cardText, type CardType } from "@/lib/cards-catalog";
import type { Format } from "@/lib/format";
import { useFormat, useTranslations } from "@/i18n/client";
import { asTr, type Tr } from "@/i18n/tr";
import { Avatar } from "@/components/Avatar";
import { StockLogo } from "@/components/StockLogo";
import { OptionSheet, type OptionCardData, type OptionContext } from "./OptionSheet";
import { CardHowTo, CardHowToDetails } from "@/components/CardHowTo";
import type { CardGuideParams } from "@/lib/card-guide";

export type CardItem = {
  id: number;
  type: CardType;
  phase: "ready" | "active" | "missed" | "waiting" | "used" | "expired";
  sourceSymbol: string;
  earnedNumber: number;
  usableNumber: number;
  targetSymbol: string | null;
  swapSymbol: string | null;
  targetNickname: string | null;
  blocked: boolean;
  fair?: boolean; // «Prezzi senza vantaggio» attivi nella stagione
  effectPct: number | null;
  bonusPct: number | null; // Robin Hood: quota da aggiungere a un titolo
  premiumPct?: number | null; // opzioni: premio pagato (null = non comprata)
  option?: OptionCardData; // opzioni: proposte, richieste di prezzo
};
export type OwnStockOption = {
  symbol: string;
  name: string;
  logoUrl: string | null;
  weight: number;
  returnPct: number; // finora nella sessione (con le carte)
  usedJolly: boolean;
  usedParachute: boolean;
  locked: boolean; // colpita da una carta: non si può vendere col Mercato
};
export type AttackTarget = {
  userId: number;
  nickname: string;
  avatar: string;
  rank: number | null; // posizione nella sessione (prima del 1° giorno: nella sessione precedente)
  cumReturn: number;
  ahead: boolean;
  attacked: boolean;
  shield: boolean;
  stocks: { symbol: string; name: string; logoUrl: string | null; weight: number; returnPct: number }[];
};
/** Tempi della giocata adesso */
export type PlayTiming = {
  period: string;
  deadline: string;
  robinDeadline: string;
  parachutePct: string;
  previousBasis: boolean;
  tradeDay: string;
  fair?: boolean; // «Prezzi senza vantaggio»: la partenza dipende dalla Borsa del titolo
  starts?: Record<string, string>; // titolo (o "@id" per il portafoglio di un avversario) → periodo coperto se giocata adesso
};
type SearchHit = { symbol: string; name: string; exchange?: string };

const tone = (v: number) => (v > 0 ? "text-gain" : v < 0 ? "text-loss" : "text-ink");
const cap = (t?: string) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : "");

const LOOK: Record<CardType, { ring: string; glow: string; bg: string; text: string; confetti: string[] }> = {
  jolly: { ring: "border-gold/70", glow: "rgb(240 205 120 / .35)", bg: "from-[#3d2c08] via-[#16120a] to-panel", text: "text-gold-bright", confetti: ["#f0cd78", "#d4af5a", "#ffffff"] },
  virus: { ring: "border-gain/60", glow: "rgb(31 209 127 / .3)", bg: "from-[#0f3d2a] via-[#0a1a14] to-panel", text: "text-gain", confetti: ["#1fd17f", "#0f5c3e", "#a3ffcf"] },
  scudo: { ring: "border-cyan/60", glow: "rgb(90 169 255 / .3)", bg: "from-[#12305c] via-[#0b1a33] to-panel", text: "text-cyan", confetti: ["#5aa9ff", "#ffffff"] },
  paracadute: { ring: "border-violet/60", glow: "rgb(162 131 255 / .3)", bg: "from-[#2b1d4a] via-[#141029] to-panel", text: "text-violet", confetti: ["#a283ff", "#ffffff"] },
  mercato: { ring: "border-amber/60", glow: "rgb(255 178 46 / .3)", bg: "from-[#4a3208] via-[#1a1208] to-panel", text: "text-amber", confetti: ["#ffb22e", "#ffffff"] },
  congelamento: { ring: "border-[#9fe7ff]/60", glow: "rgb(159 231 255 / .3)", bg: "from-[#0e3a4a] via-[#0a1a22] to-panel", text: "text-[#9fe7ff]", confetti: ["#9fe7ff", "#ffffff", "#5aa9ff"] },
  colpo: { ring: "border-[#8fdc5a]/60", glow: "rgb(143 220 90 / .3)", bg: "from-[#1f3d10] via-[#101a0a] to-panel", text: "text-[#8fdc5a]", confetti: ["#8fdc5a", "#ffffff"] },
  robinhood: { ring: "border-[#e0a458]/60", glow: "rgb(224 164 88 / .3)", bg: "from-[#3d2810] via-[#1a120a] to-panel", text: "text-[#e0a458]", confetti: ["#e0a458", "#5f8f3a", "#ffffff"] },
  airbag: { ring: "border-[#ff8a5c]/60", glow: "rgb(255 138 92 / .3)", bg: "from-[#4a1f10] via-[#1f1009] to-panel", text: "text-[#ff8a5c]", confetti: ["#ff8a5c", "#ffffff", "#ffd2bf"] },
  autostop: { ring: "border-[#ff5d6c]/60", glow: "rgb(255 93 108 / .3)", bg: "from-[#4a0f1a] via-[#1f0a0e] to-panel", text: "text-[#ff5d6c]", confetti: ["#ff5d6c", "#c9d1d9", "#ffffff"] },
};

/** Quota della Robin Hood, sempre col segno («+1,25%») */
const quotaOf = (v: number | null, f: Format) => `+${f.fmtDecimal((v ?? 0) * 100)}%`;

function statusText(card: CardItem, t: Tr, f: Format): string {
  const st = (key: string, values?: Record<string, string | number>) => t(`status.${key}`, values);
  const symbol = card.targetSymbol ?? "";
  const nick = card.targetNickname ?? "";
  switch (card.phase) {
    case "waiting":
      return st("waiting", { n: card.usableNumber });
    case "active":
      if (card.type === "colpo") return st("colpoActive", { symbol, n: card.usableNumber });
      return st("shieldActive");
    case "missed":
      if (card.type === "robinhood") return st("missedRobin");
      if (card.type === "airbag" || card.type === "autostop") return st("missedOption");
      return card.fair ? st("missedFair") : st("missed");
    case "expired":
      return st("expired");
    case "used": {
      const eff = card.effectPct != null ? ` (${f.fmtPct(card.effectPct)})` : "";
      if (card.type === "scudo") return st("shieldUsed", { nick });
      if (card.type === "colpo") return st("colpoUsed", { symbol, n: card.usableNumber });
      if (card.type === "robinhood") return st("robinUsed", { quota: quotaOf(card.bonusPct, f), symbol, eff });
      if (card.type === "airbag" || card.type === "autostop") {
        if (card.premiumPct == null) return st("optionNotBought");
        const premium = st("premium", { pct: `${f.fmtDecimal(card.premiumPct * 100)}%` });
        return card.type === "airbag" ? st("airbagUsed", { premium, eff }) : st("autostopUsed", { nick, premium, eff });
      }
      if (card.type === "mercato") return st("mercatoUsed", { sold: symbol, bought: card.swapSymbol ?? "", eff });
      if (card.blocked) return st("blocked", { nick });
      if (card.type === "jolly" || card.type === "paracadute") return st("ownUsed", { symbol, eff });
      return st("attackUsed", { nick, on: card.targetSymbol ? st("attackOn", { symbol: card.targetSymbol }) : "", eff });
    }
    default:
      return "";
  }
}

function PlayingCard({ card, onPlay, limitReached, maxPlayed }: { card: CardItem; onPlay?: () => void; limitReached?: boolean; maxPlayed: number }) {
  const t = useTranslations("cardsBoard");
  const ci = asTr(useTranslations("cardInfo"));
  const f = useFormat();
  const look = LOOK[card.type];
  const info = { ...CARDS[card.type], ...cardText(card.type, ci) };
  const b = (c: ReactNode) => <b className="text-ink">{c}</b>;
  const dim = card.phase === "used" || card.phase === "expired" || card.phase === "missed";
  return (
    <motion.div
      whileHover={card.phase === "ready" ? { y: -8, rotate: -2 } : undefined}
      data-card={card.type}
      className={`relative flex aspect-[5/7] w-full max-w-[220px] flex-col overflow-hidden rounded-2xl border-2 bg-gradient-to-b p-4 ${look.ring} ${look.bg} ${dim ? "opacity-50 grayscale" : ""}`}
    >
      <div className={`font-mono text-[11px] font-bold uppercase tracking-[0.1em] ${look.text}`}>{info.name}</div>
      <div className="font-mono font-semibold text-[10px] uppercase tracking-[0.1em] text-muted">{cardKindText(card.type, ci)}</div>
      <div className="flex flex-1 items-center justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={info.icon} alt="" className="h-20 w-20" />
      </div>
      {card.type === "robinhood" && <div className={`-mt-2 mb-2 text-center font-display text-xl font-bold ${look.text}`}>{quotaOf(card.bonusPct, f)}</div>}
      {card.option && card.phase === "ready" && card.option.offers.length > 0 && (
        <div className={`-mt-2 mb-2 text-center text-xs ${look.text}`}>
          {t("optionTeaser", { kind: card.type === "airbag" ? "put" : "call", pct: `${f.fmtDecimal(Math.min(...card.option.offers.map((o) => o.premiumPct)) * 100)}%` })}
        </div>
      )}
      <div className="space-y-1 text-center text-xs">
        <div className="text-muted">
          {card.type === "colpo"
            ? t.rich("origin.colpo", { symbol: card.sourceSymbol, n: card.earnedNumber, b })
            : card.type === "robinhood"
              ? t("origin.robin", { n: card.earnedNumber })
              : card.option
                ? t("origin.option", { n: card.earnedNumber, m: card.usableNumber })
                : card.sourceSymbol
                  ? t.rich("origin.wonWith", { n: card.earnedNumber, symbol: card.sourceSymbol, b })
                  : t("origin.won", { n: card.earnedNumber })}
        </div>
        {card.phase === "ready" && limitReached && !(card.option && card.option.quotesUsed >= 2) ? (
          <div className="rounded-md bg-black/40 px-2 py-1.5 text-ink/80">{t("limitReached", { max: maxPlayed })}</div>
        ) : card.phase === "ready" ? (
          <button type="button" onClick={onPlay} className="btn-primary w-full px-3 py-2 text-xs">
            {card.option ? (card.option.quotesUsed > 0 ? t("resume") : t("openQuote")) : t("play")}
          </button>
        ) : (
          <div className="rounded-md bg-black/40 px-2 py-1.5 text-ink/80">{statusText(card, asTr(t), f)}</div>
        )}
      </div>
    </motion.div>
  );
}

export function CardsBoard({
  cards,
  ownStocks,
  targets,
  timing,
  played = 0,
  maxPlayed = 2,
  optionCtx = null,
  guide = null,
}: {
  cards: CardItem[];
  guide?: CardGuideParams | null; // numeri della stagione per «Come funziona · esempio»
  ownStocks: OwnStockOption[];
  targets: AttackTarget[];
  timing: PlayTiming | null;
  optionCtx?: OptionContext | null;
  played?: number; // carte già attivate nella sessione in gara
  maxPlayed?: number;
}) {
  const router = useRouter();
  const t = useTranslations("cardsBoard");
  const tc = useTranslations("common");
  const ci = asTr(useTranslations("cardInfo"));
  const f = useFormat();
  const { fmtPct } = f;
  const cardName = (type: CardType) => cardText(type, ci).name;
  const [open, setOpen] = useState<CardItem | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const [symbol, setSymbol] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [celebrate, setCelebrate] = useState<{ card: CardItem; text: string } | null>(null);
  // Mercato: titolo da comprare
  const [buy, setBuy] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const searchSeq = useRef(0);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const seq = ++searchSeq.current;
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`).then((r) => r.json());
        if (seq === searchSeq.current) setHits(res.results ?? []);
      } catch {
        if (seq === searchSeq.current) setHits([]);
      } finally {
        if (seq === searchSeq.current) setSearching(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [query]);

  function close() {
    setOpen(null);
    setTarget(null);
    setSymbol(null);
    setError(null);
    setBuy(null);
    setQuery("");
    setHits([]);
  }

  const isOwn = open?.type === "jolly" || open?.type === "paracadute" || open?.type === "mercato" || open?.type === "robinhood";
  const ready = open
    ? open.type === "mercato"
      ? symbol !== null && buy !== null
      : isOwn
        ? symbol !== null
        : target !== null && (open.type !== "congelamento" || symbol !== null)
    : false;
  const owned = new Set(ownStocks.map((o) => o.symbol));
  const manualSymbol = query.trim().toUpperCase();
  const showManual = query.trim().length >= 1 && !searching && !hits.some((h) => h.symbol === manualSymbol) && /^[A-Z0-9.\-]{1,20}$/.test(manualSymbol);

  function confirm() {
    if (!open || !ready) return;
    const card = open;
    start(async () => {
      const res =
        card.type === "mercato"
          ? await playMarketSwap(card.id, symbol!, buy!)
          : card.type === "robinhood"
            ? await playRobinHood(card.id, symbol!)
            : isOwn
              ? await playOwnStockCard(card.id, symbol!)
              : await playAttackCard(card.id, target!, symbol ?? undefined);
      if (res.error) return setError(res.error);
      close();
      const text = res.blocked
        ? t("celebrate.blocked")
        : card.type === "jolly" || card.type === "paracadute" || card.type === "virus" || card.type === "mercato" || card.type === "robinhood"
          ? t(`celebrate.${card.type}`)
          : t("celebrate.congelamento");
      setCelebrate({ card, text });
      confetti({ particleCount: 140, spread: 100, origin: { y: 0.6 }, colors: LOOK[card.type].confetti });
      setTimeout(() => {
        setCelebrate(null);
        router.refresh();
      }, 2200);
    });
  }

  if (cards.length === 0) {
    return (
      <section className="panel p-8 text-center">
        <div className="mb-3 flex justify-center gap-3 opacity-60">
          {Object.values(CARDS).map((c) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={c.type} src={c.icon} alt="" className="h-11 w-11" />
          ))}
        </div>
        <p className="text-muted">{t("empty")}</p>
      </section>
    );
  }

  const chosenTarget = targets.find((t) => t.userId === target);
  // periodo coperto se giocata adesso: con i prezzi senza vantaggio dipende dalla Borsa del titolo scelto
  const periodOf = (key: string | null) => (key && timing?.starts?.[key]) || timing?.period;
  // altre carte ancora da usare nella sessione: dopo la 2ª non si potranno più usare
  const otherReady = (except: number) => cards.filter((c) => c.phase === "ready" && c.id !== except && !CARDS[c.type].passive).map((c) => cardName(c.type));
  // carte ancora da usare, in arrivo o attive: per ognuna «come funziona» con un esempio
  const liveTypes = [...new Set(cards.filter((c) => c.phase === "ready" || c.phase === "waiting" || c.phase === "active").map((c) => c.type))];
  const lastWarning = open && played === maxPlayed - 1 && otherReady(open.id).length > 0 ? t("lastWarning", { list: otherReady(open.id).join(", ") }) : "";

  return (
    <>
      {cards.some((c) => c.phase === "ready") && (
        <p className={`mb-3 text-sm ${played >= maxPlayed ? "text-amber" : "text-muted"}`}>
          {t.rich("playedCount", { played, max: maxPlayed, b: (c) => <b className="num text-ivory">{c}</b> })}
        </p>
      )}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map((c) => (
          <PlayingCard key={c.id} card={c} onPlay={() => setOpen(c)} limitReached={played >= maxPlayed} maxPlayed={maxPlayed} />
        ))}
      </div>
      {guide && liveTypes.length > 0 && (
        <section className="panel mt-6" aria-label={t("howTitle")}>
          <div className="band">
            <h2>{t("howTitle")}</h2>
          </div>
          <div className="p-4 sm:p-5">
            <p className="mt-1 text-sm text-muted">{t("howIntro")}</p>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {liveTypes.map((type) => (
                <div key={type} className="rounded-xl border border-line bg-bg/50 p-4">
                  <div className="mb-2 flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={CARDS[type].icon} alt="" className="h-9 w-9" />
                    <div className="font-display font-semibold text-ivory">{cardName(type)}</div>
                  </div>
                  <CardHowTo type={type} params={guide} />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close}>
            <motion.div
              className="panel max-h-[88vh] w-full max-w-xl overflow-y-auto p-6"
              initial={{ y: 40, scale: 0.96 }}
              animate={{ y: 0, scale: 1 }}
              exit={{ y: 40, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
            >
              {open.option && optionCtx ? (
                <OptionSheet
                  card={open.option}
                  ctx={optionCtx}
                  played={played}
                  maxPlayed={maxPlayed}
                  otherReady={otherReady(open.id)}
                  onClose={() => {
                    close();
                    router.refresh();
                  }}
                  onBought={(text) => {
                    const card = open;
                    close();
                    setCelebrate({ card, text });
                    confetti({ particleCount: 140, spread: 100, origin: { y: 0.6 }, colors: LOOK[card.type].confetti });
                    setTimeout(() => {
                      setCelebrate(null);
                      router.refresh();
                    }, 2200);
                  }}
                />
              ) : (
              <>
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={CARDS[open.type].icon} alt="" className="h-12 w-12" />
                <div>
                  <h2 className="headline text-2xl">{cardName(open.type)}</h2>
                  <p className="text-sm text-muted">{cardText(open.type, ci).effect}.</p>
                  {guide && <CardHowToDetails type={open.type} params={guide} />}
                  {open.type === "paracadute" && timing && <p className="text-sm text-muted">{t("parachuteNow", { pct: timing.parachutePct })}</p>}
                  {open.type === "robinhood" && (
                    <p className="text-sm text-muted">
                      {t.rich("robinShare", { quota: quotaOf(open.bonusPct, f), q: (c) => <b className={LOOK.robinhood.text}>{c}</b> })}
                    </p>
                  )}
                  {timing && open.type === "robinhood" && <p className="text-xs text-amber">{t("robinDeadline", { at: timing.robinDeadline })}</p>}
                  {timing && open.type !== "robinhood" && (
                    <p className="text-xs text-amber">{t("playNow", { period: timing.period, at: timing.deadline })}</p>
                  )}
                </div>
              </div>

              {/* Jolly e Paracadute: una delle mie azioni */}
              {isOwn && (
                <ul aria-label={t("choicesAria")} className="mt-5 space-y-2">
                  {ownStocks.length === 0 && <li className="text-muted">{t("noPortfolio")}</li>}
                  {open.type === "mercato" && ownStocks.length > 0 && <li className="label">{t("sellWhich")}</li>}
                  {open.type === "robinhood" && ownStocks.length > 0 && <li className="label">{t("robinWhich")}</li>}
                  {ownStocks.map((o) => {
                    const used = open.type === "jolly" ? o.usedJolly : open.type === "paracadute" ? o.usedParachute : open.type === "mercato" ? o.locked : false;
                    return (
                      <li key={o.symbol}>
                        <button
                          type="button"
                          disabled={used}
                          onClick={() => setSymbol(o.symbol)}
                          className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition disabled:opacity-40 ${symbol === o.symbol ? "border-gold bg-gold/10" : "border-line bg-bg/50 hover:border-gold/50"}`}
                        >
                          <StockLogo symbol={o.symbol} logoUrl={o.logoUrl} size={32} />
                          <div className="min-w-0 flex-1">
                            <div data-choice-name className="font-display font-semibold text-ivory">{o.symbol}</div>
                            <div data-choice-detail className="truncate text-xs text-muted">
                              {t.rich("stockDetail", { name: o.name, weight: f.fmtNumber(o.weight), pct: fmtPct(o.returnPct), ret: (c) => <span className={tone(o.returnPct)}>{c}</span> })}
                            </div>
                          </div>
                          {used && <div className="text-right text-xs text-muted">{open.type === "mercato" ? t("hitByCard") : t("usedHere")}</div>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Mercato: il titolo da comprare */}
              {open.type === "mercato" && symbol && (
                <div className="mt-4">
                  <label className="label" htmlFor="swap-search">
                    {t("buyWhich", { symbol })}
                  </label>
                  <input
                    id="swap-search"
                    className="input w-full"
                    placeholder={t("searchPlaceholder")}
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setBuy(null);
                    }}
                    autoComplete="off"
                  />
                  {(hits.length > 0 || showManual || searching) && !buy && (
                    <ul className="mt-2 max-h-56 overflow-y-auto rounded-xl border border-line">
                      {searching && <li className="px-3 py-2 text-sm text-muted">{t("searching")}</li>}
                      {hits.map((h) => (
                        <li key={`hit-${h.symbol}`}>
                          <button
                            type="button"
                            disabled={owned.has(h.symbol)}
                            onClick={() => setBuy(h.symbol)}
                            className="flex w-full items-center justify-between gap-2 border-t border-line px-3 py-2 text-left text-sm first:border-t-0 hover:bg-gold/10 disabled:opacity-40"
                          >
                            <span>
                              <b className="font-display text-ivory">{h.symbol}</b> <span className="text-muted">{h.name}</span>
                            </span>
                            <span className="text-xs text-muted">{owned.has(h.symbol) ? t("inPortfolio") : h.exchange}</span>
                          </button>
                        </li>
                      ))}
                      {showManual && (
                        <li>
                          <button type="button" onClick={() => setBuy(manualSymbol)} className="w-full border-t border-line px-3 py-2 text-left text-sm hover:bg-gold/10">
                            {t.rich("exactSymbol", { symbol: manualSymbol, b: (c) => <b className="font-display text-ivory">{c}</b> })}
                          </button>
                        </li>
                      )}
                    </ul>
                  )}
                  {buy && (
                    <p className="mt-2 text-sm">
                      {t.rich("youBuy", { symbol: buy, b: (c) => <b className="font-display text-gold-bright">{c}</b> })}{" "}
                      <button type="button" className="text-xs text-muted underline" onClick={() => setBuy(null)}>
                        {t("change")}
                      </button>
                    </p>
                  )}
                </div>
              )}

              {/* Virus e Congelamento: un avversario che mi sta davanti */}
              {!isOwn && (
                <ul aria-label={t("choicesAria")} className="mt-5 space-y-2">
                  {timing?.previousBasis && (
                    <li className="text-xs text-muted">{t("previousBasis")}</li>
                  )}
                  {targets.length === 0 && <li className="text-muted">{t("noOpponents")}</li>}
                  {targets.map((o) => {
                    const disabled = !o.ahead || o.attacked;
                    return (
                      <li key={o.userId}>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => {
                            setTarget(o.userId);
                            setSymbol(null);
                          }}
                          className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition disabled:opacity-40 ${target === o.userId ? "border-gain bg-gain/10" : "border-line bg-bg/50 hover:border-gain/50"}`}
                        >
                          <span className="w-8 font-display font-bold text-muted">{o.rank ? tc("ordinal", { n: o.rank }) : "—"}</span>
                          <Avatar value={o.avatar} size={34} />
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-ivory">
                              {o.nickname} {o.shield && <span title={t("hasShield")}>🛡️</span>}
                            </div>
                            <div className="text-xs text-muted">
                              {!o.ahead
                                ? timing?.previousBasis
                                  ? t("notAheadPrevious")
                                  : t("notAhead")
                                : o.attacked
                                  ? t("attacked")
                                  : t("attackable")}
                            </div>
                          </div>
                          <div className={`num text-sm font-semibold ${tone(o.cumReturn)}`}>{fmtPct(o.cumReturn)}</div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {open.type === "congelamento" && chosenTarget && (
                <div className="mt-4">
                  <div className="label">{t("freezeWhich", { nick: chosenTarget.nickname })}</div>
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {chosenTarget.stocks.map((st) => (
                      <li key={st.symbol}>
                        <button
                          type="button"
                          onClick={() => setSymbol(st.symbol)}
                          className={`flex w-full items-center gap-2 rounded-lg border px-2 py-2 text-left ${symbol === st.symbol ? "border-[#9fe7ff] bg-[#9fe7ff]/10" : "border-line bg-bg/50"}`}
                        >
                          <StockLogo symbol={st.symbol} logoUrl={st.logoUrl} size={26} />
                          <span className="flex-1 font-display text-sm text-ivory">{st.symbol}</span>
                          <span className="text-xs text-muted">{f.fmtNumber(st.weight)}%</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {ready && (
                <p className="mt-4 rounded-lg border border-line bg-bg/60 px-3 py-2 text-sm text-ink/90">
                  {open.type === "jolly" && t("confirm.jolly", { symbol: symbol ?? "", period: cap(periodOf(symbol)) })}
                  {open.type === "paracadute" && t("confirm.paracadute", { symbol: symbol ?? "", period: cap(periodOf(symbol)), pct: timing?.parachutePct ?? "" })}
                  {open.type === "virus" &&
                    t("confirm.virus", { nick: chosenTarget?.nickname ?? "", period: cap(periodOf(chosenTarget ? `@${chosenTarget.userId}` : null)) })}
                  {open.type === "congelamento" && t("confirm.congelamento", { symbol: symbol ?? "", nick: chosenTarget?.nickname ?? "", period: cap(periodOf(symbol)) })}
                  {open.type === "robinhood" && t("confirm.robinhood", { symbol: symbol ?? "", quota: quotaOf(open.bonusPct, f) })}
                  {open.type === "mercato" &&
                    (timing?.fair
                      ? t("confirm.mercatoFair", { sold: symbol ?? "", bought: buy ?? "" })
                      : t("confirm.mercato", { sold: symbol ?? "", bought: buy ?? "", day: timing?.tradeDay ?? "", period: timing?.period ?? "" }))}
                  {chosenTarget?.shield && t("confirm.shield")}
                  {t("confirm.final")}
                  {lastWarning}
                </p>
              )}
              {error && <p className="mt-3 text-loss">{error}</p>}

              <div className="mt-5 flex gap-3">
                <button type="button" className="btn-ghost flex-1" onClick={close}>
                  {t("cancel")}
                </button>
                <button type="button" className="btn-primary flex-1" disabled={!ready || pending} onClick={confirm}>
                  {pending ? "..." : t("confirmButton")}
                </button>
              </div>
              </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {celebrate && (
          <motion.div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div
              initial={{ scale: 0.2, rotate: -30, opacity: 0 }}
              animate={{ scale: [0.2, 1.25, 1], rotate: [-30, 10, 0], opacity: 1 }}
              transition={{ duration: 0.8, ease: "easeOut" }}
              className="flex flex-col items-center"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={CARDS[celebrate.card.type].icon} alt="" className="h-40 w-40 drop-shadow-[0_0_40px_rgba(240,205,120,.6)]" />
              <div className={`mt-4 font-display text-3xl font-extrabold uppercase tracking-widest ${LOOK[celebrate.card.type].text}`}>{celebrate.text}</div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
