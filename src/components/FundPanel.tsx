import Link from "@/components/Link";
import { signOf } from "@/lib/format";
import { getFormat, getTranslations } from "@/i18n/server";
import { FUND_ICON, FundIcon, FundSeal } from "./FundIcon";
import { LOCALE_INFO } from "@/i18n/locales";

export { FUND_ICON, FundIcon, FundSeal };

// Stessi colori delle torte di composizione (verificati sullo sfondo del gioco); grigio per le altre azioni
const COLORS = ["#3987e5", "#d95926", "#199e70", "#c98500", "#9085e9"];
const OTHER = "#5b6b85";

const tone = (v: number) => (signOf(v) > 0 ? "text-gain" : signOf(v) < 0 ? "text-loss" : "text-ink");

/** Mini-torta dei primi titoli del Fondo (al massimo 5 spicchi + "altre") */
function MiniDonut({ top }: { top: { symbol: string; weight: number }[] }) {
  const head = top.slice(0, 5);
  const rest = Math.max(0, 100 - head.reduce((s, t) => s + t.weight, 0));
  let at = 0;
  const stops = [...head.map((t, i) => ({ color: COLORS[i], w: t.weight })), ...(rest > 0.05 ? [{ color: OTHER, w: rest }] : [])].map((s) => {
    const from = at;
    at += s.w;
    return `${s.color} ${from}% ${at}%`;
  });
  return (
    <span
      aria-hidden
      className="relative block h-14 w-14 shrink-0 rounded-full"
      style={{ background: `conic-gradient(${stops.join(", ")})` }}
    >
      <span className="absolute inset-[30%] rounded-full bg-panel" />
    </span>
  );
}

/**
 * Riquadro "cassaforte" del Fondo della stagione (fuori gara): performance, valore, quanti giocatori batte e primi titoli.
 * Tutto il riquadro porta alla pagina di dettaglio.
 */
export async function FundPanel({
  name,
  href,
  scope,
  cumReturn,
  value,
  startValue,
  dailyReturn = null,
  beats,
  of,
  top,
  caption,
  currency = "USD",
}: {
  name: string;
  href: string;
  scope: string; // es. "Sessione 2" o "Stagione"
  cumReturn: number;
  value: number;
  startValue: number;
  dailyReturn?: number | null;
  beats: number;
  of: number;
  top: { symbol: string; weight: number }[];
  caption?: string | null; // es. "provvisorio · foto delle 15:30"
  currency?: "USD" | "EUR"; // valuta degli importi della stagione
}) {
  const [t, f] = await Promise.all([getTranslations("fund"), getFormat()]);
  const { fmtPct } = f;
  const fmtMoney = f.moneyFmt(currency);
  const pct1 = (v: number) => `${v.toLocaleString(LOCALE_INFO[f.locale].intl, { maximumFractionDigits: 1 })}%`;
  return (
    <Link
      href={href}
      aria-label={name}
      className="group block border border-gold bg-tint-warn outline outline-1 outline-offset-2 outline-gold/40 transition hover:border-gold-bright"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-gold/40 px-4 py-2.5">
        <FundSeal />
        <span className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-gold-bright group-hover:underline">{name}</span>
        <span className="border border-gold/60 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-gold">{t("outOfRace")}</span>
        <p className="text-sm text-muted">{t("subtitle", { scope })}</p>
      </div>

      {/* performance, valore, quanti giocatori batte, primi titoli (su PC una riga, sul telefono due) */}
      <div className="grid grid-cols-2 gap-px bg-gold/25 lg:grid-cols-[auto_auto_1.2fr_1.5fr]">
        <div className="bg-panel px-4 py-3">
          <div className={`flex items-baseline gap-2 ${tone(cumReturn)}`}>
            {signOf(cumReturn) !== 0 && <span className="text-xl sm:text-2xl">{signOf(cumReturn) > 0 ? "▲" : "▼"}</span>}
            <span className="num text-3xl font-medium sm:text-4xl">{fmtPct(cumReturn)}</span>
          </div>
          <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-amber">{t("performance")}</div>
        </div>
        <div className="bg-panel px-4 py-3">
          <div className="num text-2xl font-medium text-ivory sm:text-[28px]">{fmtMoney(value)}</div>
          <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-amber">{t("valueFrom", { start: fmtMoney(startValue) })}</div>
        </div>
        <div className="col-span-2 bg-panel px-4 py-3 lg:col-span-1">
          {of > 0 && (
            <>
              <div className="text-sm text-ivory">
                {t.rich("beats", { beats, of, b: (c) => <b className="num text-gold-bright">{c}</b> })}
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden bg-bg" role="progressbar" aria-valuemin={0} aria-valuemax={of} aria-valuenow={beats}>
                <div className="h-full bg-gold-bright" style={{ width: `${(100 * beats) / of}%` }} />
              </div>
            </>
          )}
          <div className="mt-2 text-xs text-muted">
            {dailyReturn != null && (
              <>
                {t("today")} <span className={`num ${tone(dailyReturn)}`}>{fmtPct(dailyReturn)}</span>
                {caption ? " · " : ""}
              </>
            )}
            {caption}
          </div>
        </div>
        <div className="col-span-2 flex items-center gap-3 bg-panel px-4 py-3 lg:col-span-1">
          {top.length > 0 && <MiniDonut top={top} />}
          <div className="min-w-0 flex-1">
            {top.length > 0 && (
              <p className="text-sm text-ink/90">
                {top.slice(0, 4).map((t, i) => (
                  <span key={`fondo-${t.symbol}`}>
                    {i > 0 && " · "}
                    <b className="font-mono font-semibold text-ivory">{t.symbol}</b> {pct1(t.weight)}
                  </span>
                ))}
                {top.length > 4 && " …"}
              </p>
            )}
            <span className="mt-1 block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-gold group-hover:underline">{t("composition")}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}
