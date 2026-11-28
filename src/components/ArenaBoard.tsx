import Link from "@/components/Link";
import { signOf } from "@/lib/format";
import { getFormat, getLocale, getTranslations } from "@/i18n/server";
import { clanFundName, type ClanStanding } from "@/lib/clan-fund";
import { ClanBadge } from "./ClanBadge";

const tone = (v: number) => (signOf(v) > 0 ? "text-gain" : signOf(v) < 0 ? "text-loss" : "text-ink");
const arrow = (v: number) => (signOf(v) > 0 ? "▲" : signOf(v) < 0 ? "▼" : "");

/**
 * Classifica della Take Profit Arena: un Fondo per clan. Niente 2° e 3° posto: si segna solo chi è in testa
 * (a stagione conclusa: il vincitore) e il distacco degli altri.
 * Sul telefono ogni Fondo è una scheda: in alto stemma, nome e posizione; sotto il rendimento (grande) e, a destra, valore e 1D.
 * Il Fondo di chi guarda ha la barra d'oro a sinistra e l'etichetta «Il tuo clan». «Provvisorio» è già scritto nella fascia del riquadro.
 */
export async function ArenaBoard({
  standings,
  myClanId,
  finished,
  currency = "USD",
  provisionalNote = false,
}: {
  standings: ClanStanding[];
  myClanId: number | null;
  finished: boolean;
  currency?: "USD" | "EUR";
  provisionalNote?: boolean; // dove la fascia del riquadro non lo dice già: una riga sotto l'elenco
}) {
  const [t, f, locale] = await Promise.all([getTranslations("arenaBoard"), getFormat(), getLocale()]);
  const { fmtPct } = f;
  const fmtMoney = f.moneyFmt(currency);
  const pts = (v: number) => t("pts", { value: f.fmtDecimal(Math.abs(v * 100), 2) });
  const top = standings[0];
  if (!top) return <p className="text-muted">{t("none")}</p>;
  return (
    <>
    <ul className="space-y-2" aria-label={t("aria")}>
      {standings.map((s, i) => {
        const gap = s.cumReturn - top.cumReturn;
        const mine = s.clan.id === myClanId;
        const first = i === 0;
        return (
          <li
            key={`fund-${s.clan.id}`}
            data-me={mine ? "" : undefined}
            className={`flex flex-col gap-3 border px-3 py-3 sm:px-4 md:flex-row md:items-center md:gap-5 ${first ? "border-gold" : "border-line"} ${mine ? "bg-tint-me shadow-[inset_3px_0_0_var(--color-gold)]" : "bg-bg/40"}`}
          >
            {/* stemma, nome, giocatori e posizione */}
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <ClanBadge logo={s.clan.logo} size={first ? 52 : 44} title={s.clan.name} />
              <div className="min-w-0 flex-1">
                <Link href={`/clan/${s.clan.id}`} className="block break-words font-display text-lg font-semibold leading-tight text-ivory hover:underline">
                  {clanFundName(s.clan, locale)}
                </Link>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-muted">
                  {first ? (
                    <span className="whitespace-nowrap rounded-full bg-gold px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-bg">
                      {finished ? t("winner") : t("leading")}
                    </span>
                  ) : (
                    <span className="whitespace-nowrap border border-line px-1.5 py-px font-mono text-[11px] text-muted" title={t("gapTitle")}>
                      {t("gap", { pts: pts(gap) })}
                    </span>
                  )}
                  {mine && (
                    <span className="whitespace-nowrap border border-gold/60 px-1.5 py-px font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-gold">{t("mine")}</span>
                  )}
                  <span className="whitespace-nowrap">{t("players", { count: s.roster.length })}</span>
                </div>
              </div>
            </div>
            {/* rendimento grande a sinistra, valore e 1D a destra */}
            <div className="flex items-end justify-between gap-4 border-t border-line/60 pt-2 md:shrink-0 md:border-0 md:pt-0">
              <div>
                <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">{t("return")}</div>
                <div className={`num whitespace-nowrap text-xl font-semibold leading-tight sm:text-2xl ${tone(s.cumReturn)}`}>
                  {arrow(s.cumReturn) && <span className="mr-1 text-base">{arrow(s.cumReturn)}</span>}
                  {fmtPct(s.cumReturn)}
                </div>
              </div>
              <dl className="grid grid-cols-[auto_auto] items-baseline gap-x-3 gap-y-0.5 text-right">
                <dt className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">{t("value")}</dt>
                <dd className="num whitespace-nowrap text-sm text-ivory">{fmtMoney(s.value)}</dd>
                {s.dailyReturn != null && (
                  <>
                    <dt className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">1D</dt>
                    <dd className={`num whitespace-nowrap text-sm ${tone(s.dailyReturn)}`}>
                      {arrow(s.dailyReturn) && `${arrow(s.dailyReturn)} `}
                      {fmtPct(s.dailyReturn)}
                    </dd>
                  </>
                )}
              </dl>
            </div>
          </li>
        );
      })}
    </ul>
    {provisionalNote && standings.some((s) => s.provisional) && (
      <p className="mt-2 text-xs text-muted">{t("provisional")}</p>
    )}
    </>
  );
}
