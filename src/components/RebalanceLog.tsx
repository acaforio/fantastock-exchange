import type { RebalanceData } from "@/lib/rebalance";
import { CASH_SYMBOL, type LogRowKind } from "@/lib/rebalance-log";
import { getFormat, getTranslations } from "@/i18n/server";
import { StockLogo } from "@/components/StockLogo";
import { CardIcon } from "@/components/CardIcon";

const tone = (v: number) => (v > 0 ? "text-gain" : v < 0 ? "text-loss" : "text-ink");
const KIND_CLASS: Record<LogRowKind, string> = {
  scartata: "text-loss",
  venduta: "text-loss",
  ridotta: "text-gold",
  aumentata: "text-cyan",
  nuova: "text-gain",
  comprata: "text-gain",
};

/** Registro dei ribilanciamenti di un giocatore: cambi a inizio sessione e sostituzioni col Mercato, con il contributo delle parti uscenti */
export async function RebalanceLog({ data, owner = null, fxBase = null }: { data: RebalanceData; owner?: string | null; fxBase?: "EUR" | "USD" | null }) {
  const [t, f] = await Promise.all([getTranslations("rebalanceLog"), getFormat()]);
  const { fmtDate, fmtPct } = f;
  const weight = (w: number) => `${f.fmtNumber(w)}%`;
  const events = [...data.events].reverse(); // dal più recente
  return (
    <section className="panel" aria-label={t("title")}>
      <div className="band">
        <h2>{t("title")}</h2>
      </div>
      <div className="p-4">
      <p className="text-sm text-ink/85">
        {t.rich("intro", { who: owner ? t("whoOwner", { owner }) : t("whoMe"), b: (c) => <b className="text-ivory/80">{c}</b> })}
      </p>
      {events.length === 0 ? (
        <p className="mt-4 text-muted">{t("empty")}</p>
      ) : (
        <div className="mt-4 space-y-3">
          {events.map((e) => (
            <div key={`${e.kind}-${e.session}-${e.date}`} className="border border-line">
              <p className="flex items-center gap-1.5 border-b border-line bg-panel-2 px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-gold">
                {e.kind === "sessione" ? (
                  t("sessionHeader", { n: e.session, date: fmtDate(e.date, true) })
                ) : (
                  <>
                    <CardIcon type="mercato" size={16} /> {t("marketHeader", { n: e.session, date: fmtDate(e.date, true) })}
                  </>
                )}
              </p>
              {e.copied && (
                <p className="px-3 py-2.5 text-sm text-ink/85">{t("copied")}</p>
              )}
              {e.rows.length > 0 && (
                <div className="md:overflow-x-auto">
                  <table className="data-table table-cards md:min-w-[560px]">
                    <thead>
                      <tr>
                        <th>{t("colStock")}</th>
                        <th className="text-right">{t("colWeights")}</th>
                        <th>{t("colMove")}</th>
                        <th className="text-right" title={t("colContribTitle")}>
                          {t("colContrib")}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {e.rows.map((r) => {
                        const info = data.stocks[r.symbol];
                        return (
                          <tr key={`${r.kind}-${r.symbol}`}>
                            <td data-wide>
                              <div className="flex items-center gap-3">
                                {r.symbol === CASH_SYMBOL ? (
                                  <span className="flex h-[26px] w-[26px] shrink-0 items-center justify-center bg-ivory/10 text-sm">💵</span>
                                ) : (
                                  <StockLogo symbol={r.symbol} logoUrl={info?.logoUrl ?? null} size={26} />
                                )}
                                <div className="min-w-0">
                                  <div className="font-display font-semibold text-ivory">{r.symbol}</div>
                                  {info?.name && <div className="truncate text-xs text-muted">{info.name}</div>}
                                </div>
                              </div>
                            </td>
                            <td data-label={t("colWeights")} className="num text-right">
                              <span className="text-muted">{weight(r.before)}</span> → <span className="text-ivory">{weight(r.after)}</span>
                            </td>
                            <td data-label={t("colMove")} className={`font-mono text-xs font-semibold uppercase tracking-[0.06em] ${KIND_CLASS[r.kind]}`}>{t(`kind.${r.kind}`)}</td>
                            <td data-label={t("colContrib")} className={`num text-right font-semibold ${r.contribution != null ? tone(r.contribution) : "text-muted"}`}>
                              {r.contribution != null ? fmtPct(r.contribution) : "—"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <p className="mt-4 text-xs text-muted">
        {t.rich("footer", {
          how: fxBase ? t("howFx", { cur: fxBase === "EUR" ? t("euro") : t("dollars") }) : t("howLocal"),
          b: (c) => <b className="text-ivory/80">{c}</b>,
        })}
      </p>
      </div>
    </section>
  );
}
