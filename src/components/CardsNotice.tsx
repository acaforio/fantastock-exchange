import Link from "@/components/Link";
import type { CardView } from "@/lib/cards";
import { CARDS, cardStartDate, isOptionCard, lastPlayInstant, optionDeadline, robinHoodDeadline } from "@/lib/cards-catalog";
import type { ClosedDays } from "@/lib/calendar";
import { getFormat, getLocale, getTranslations } from "@/i18n/server";
import { cardName } from "@/lib/card-texts";
import { fairLatestPlay, wallStreetCardStart } from "@/lib/fair-timing";
import type { Session } from "@/lib/season";
import type { CardGuideParams } from "@/lib/card-guide";
import { CardHowToDetails } from "@/components/CardHowTo";

/** Avviso in dashboard: carte da giocare (con scadenza), carte automatiche attive e carte vinte per la prossima sessione */
export async function CardsNotice({
  cards,
  sessions,
  now,
  extra,
  fairTiming = false,
  guide = null,
}: {
  cards: CardView[];
  sessions: Session[];
  now: Date;
  extra?: ClosedDays;
  fairTiming?: boolean;
  guide?: CardGuideParams | null; // numeri della stagione per «Come funziona · esempio»
}) {
  const ready = cards.filter((c) => c.phase === "ready");
  const active = cards.filter((c) => c.phase === "active");
  const waiting = cards.filter((c) => c.phase === "waiting");
  if (!ready.length && !active.length && !waiting.length) return null;
  const [t, f, locale] = await Promise.all([getTranslations("cardsNotice"), getFormat(), getLocale()]);
  const { fmtDate, fmtDateTimeRome, fmtPct } = f;
  const sessionOf = (c: CardView) => sessions.find((s) => s.id === c.usableSessionId);

  // giocata adesso vale dal prossimo giorno di Borsa fino a fine sessione: prima la giochi, più giorni copre
  const deadline = (c: CardView) => {
    const s = sessionOf(c);
    if (!s) return "";
    if (c.type === "robinhood") return t("robinhood", { pct: fmtPct(c.bonusPct ?? 0), at: fmtDateTimeRome(robinHoodDeadline(s)) });
    if (isOptionCard(c.type)) {
      const offers = c.offers ?? [];
      const plain = (v: number, d = 2) => `${f.fmtDecimal(v * 100, d)}%`;
      const what =
        c.type === "airbag"
          ? t("airbag", { sigma: plain(offers[0]?.sigma ?? 0, 1), premium: plain(offers[0]?.premiumPct ?? 0) })
          : t("autostop", { premium: plain(Math.min(...offers.map((o) => o.premiumPct))) });
      return t("optionBuy", { what, at: fmtDateTimeRome(optionDeadline(s)) });
    }
    if (fairTiming) {
      const ws = wallStreetCardStart(now, extra);
      return t("fairStart", { ws: ws ? t("fairWs", { date: fmtDate(ws, true) }) : "", at: fmtDateTimeRome(fairLatestPlay(s, extra)) });
    }
    return t("normal", { date: fmtDate(cardStartDate(now, extra), true), at: fmtDateTimeRome(lastPlayInstant(s)) });
  };

  return (
    <section className={ready.length ? "border border-gold bg-tint-warn" : "panel"} aria-label={t("aria")}>
      <div className={`flex flex-wrap items-center justify-between gap-3 border-b px-4 py-2.5 ${ready.length ? "border-gold/50" : "border-line bg-band"}`}>
        <div className="flex items-center gap-2.5">
          {ready.length > 0 && (
            <span className="relative flex h-2.5 w-2.5" aria-hidden>
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold-bright opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-gold-bright" />
            </span>
          )}
          <h2 className={ready.length ? "font-display text-base font-semibold text-gold-bright" : "font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-amber"}>
            {ready.length === 0 ? t("titleNone") : ready.length === 1 ? t("titleOne") : t("titleMany", { count: ready.length })}
          </h2>
        </div>
        <Link href="/carte" className={`${ready.length ? "btn-primary" : "btn-ghost"} min-h-8 py-1`}>
          {ready.length ? t("playNow") : t("goCards")}
        </Link>
      </div>

      <ul className="divide-y divide-line/70">
        {[...ready, ...active, ...waiting].map((c) => {
          const s = sessionOf(c);
          const status =
            c.phase === "ready"
              ? { text: t("ready", { deadline: deadline(c) }), cls: "text-gold-bright" }
              : c.phase === "active"
                ? c.type === "colpo"
                  ? { text: t("colpoActive", { symbol: c.targetSymbol ?? "", n: c.usableNumber }), cls: "text-gain" }
                  : { text: t("shieldActive"), cls: "text-gain" }
                : { text: t("won", { n: c.usableNumber, from: s ? t("wonFrom", { date: fmtDate(s.startDate, true) }) : "" }), cls: "text-cyan" };
          return (
            <li key={c.id} className="px-4 py-3">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={CARDS[c.type].icon} alt="" className="h-10 w-10 shrink-0" />
                <div className="min-w-0">
                  <div className="font-display font-semibold text-ivory">{cardName(c.type, locale)}</div>
                  <div className={`text-sm ${status.cls}`}>{status.text}</div>
                </div>
              </div>
              {guide && <CardHowToDetails type={c.type} params={guide} />}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
