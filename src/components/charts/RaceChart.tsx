"use client";

import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine } from "recharts";
import { useFormat, useLocale, useTranslations } from "@/i18n/client";
import { LOCALE_INFO } from "@/i18n/locales";
import Link from "@/components/Link";
import { FUND_ICON, FundIcon } from "@/components/FundIcon";
import { BENCH, CHART, SERIES, SERIES_OTHER } from "@/lib/chart-colors";

// Colori verificati sullo sfondo del gioco (validatore dataviz: tutti i controlli superati per linee adiacenti).
// Il primo (oro) è riservato a te; oltre l'ottavo giocatore evidenziato i colori si ripetono (resta il nome a fine linea).
export { SERIES, BENCH };
const OTHER = SERIES_OTHER;
// benchmark (fuori gara): linee avorio tratteggiate, distinte dai giocatori

const BENCH_DASH = "6 4";
// Fondo della stagione (fuori gara): avorio, più spesso, tratto e punto
const FUND_DASH = "10 3 2 3";
const FUND_KEY = "fondo";
const CHART_HEIGHT = 320;
const MARGIN_TOP = 8;
const X_AXIS_HEIGHT = 30;
// spazio a destra per i nomi a fine linea: 96 px = 13 caratteri a 11 px in Plex Mono (più lunghi: accorciati con «…», il nome intero è nella legenda)
const RIGHT_MARGIN = 96;
const END_LABEL_CHARS = 13;
const endLabel = (name: string) => (name.length > END_LABEL_CHARS ? `${name.slice(0, END_LABEL_CHARS - 1).trimEnd()}…` : name);

export type RacePlayer = { userId: number; nickname: string; points: { date: string; cum: number }[] };
export type RaceBenchmark = { id: number; name: string; factor?: boolean; points: { date: string; cum: number }[] };

type Props = {
  players: RacePlayer[];
  meId: number | null;
  initialSelected: number[]; // giocatori evidenziati all'apertura (te compreso, se c'è), in ordine di colore
  markers?: { date: string; label: string; number?: number }[]; // linee verticali (es. inizio di ogni sessione)
  benchmarks?: RaceBenchmark[]; // portafogli di confronto (nascosti all'apertura, si possono mostrare)
  fund?: RaceBenchmark | null; // Fondo della stagione: tutti i giocatori insieme, senza carte (visibile all'apertura, si può nascondere)
};


/** Colore per un giocatore che si accende: oro solo per te, poi il primo libero (se finiti, il meno usato) */
function pickSlot(s: Record<number, number>, userId: number, meId: number | null, mePlays: boolean) {
  if (userId === meId) return 0;
  const first = mePlays ? 1 : 0;
  const uses = SERIES.map(() => 0);
  Object.values(s).forEach((i) => uses[i]++);
  let best = first;
  for (let i = first; i < SERIES.length; i++) if (uses[i] < uses[best]) best = i;
  return best;
}

/**
 * Gara giorno per giorno: performance cumulata. Ogni giocatore e il Fondo si accendono o si spengono con un tocco, senza limiti:
 * evidenziati a colori (tu in oro), gli altri in grigio sullo sfondo. Le scelte valgono solo finché resti sulla pagina.
 */
export function RaceChart({ players, meId, initialSelected, markers = [], benchmarks = [], fund = null }: Props) {
  const t = useTranslations("charts");
  const tc = useTranslations("common");
  const { fmtPct } = useFormat();
  const intl = LOCALE_INFO[useLocale()].intl;
  const dayFmt = new Intl.DateTimeFormat(intl, { day: "numeric", month: "short", timeZone: "UTC" });
  const fmtDay = (d: string) => dayFmt.format(new Date(`${d}T00:00:00Z`));
  const [benchVisible, setBenchVisible] = useState(false);
  const library = benchmarks.filter((b) => !b.factor);
  // Factor Team: linee tenui, una alla volta in evidenza (all'apertura quella che va meglio)
  const factors = benchmarks.filter((b) => b.factor);
  const [factorsOn, setFactorsOn] = useState(false);
  const [factorId, setFactorId] = useState<number | null>(() => [...factors].sort((a, b) => (b.points.at(-1)?.cum ?? 0) - (a.points.at(-1)?.cum ?? 0))[0]?.id ?? null);
  const factor = factorsOn ? (factors.find((b) => b.id === factorId) ?? null) : null;
  const paleFactors = factorsOn ? factors.filter((b) => b.id !== factorId) : [];
  const benches = [...(benchVisible ? library : []), ...(factor ? [factor] : [])];
  const [fundOn, setFundOn] = useState(true);
  const fundShown = fundOn ? fund : null;
  const mePlays = meId !== null && players.some((p) => p.userId === meId);
  // colore assegnato quando accendi un giocatore (non cambia se ne spegni un altro)
  const [slots, setSlots] = useState<Record<number, number>>(() => {
    const s: Record<number, number> = {};
    for (const id of initialSelected) if (!(id in s) && players.some((p) => p.userId === id)) s[id] = pickSlot(s, id, meId, mePlays);
    return s;
  });

  const toggle = (userId: number) =>
    setSlots((s) => {
      if (userId in s) {
        const next = { ...s };
        delete next[userId];
        return next;
      }
      return { ...s, [userId]: pickSlot(s, userId, meId, mePlays) };
    });
  const selectAll = () =>
    setSlots((s) => {
      const next = { ...s };
      for (const p of players) if (!(p.userId in next)) next[p.userId] = pickSlot(next, p.userId, meId, mePlays);
      return next;
    });

  const data = useMemo(() => {
    const dates = [...new Set([...players, ...benchmarks, ...(fund ? [fund] : [])].flatMap((p) => p.points.map((x) => x.date)))].sort();
    return dates.map((date) => {
      const row: Record<string, number | string> = { date };
      for (const p of players) {
        const pt = p.points.find((x) => x.date === date);
        if (pt) row[`u${p.userId}`] = pt.cum;
      }
      for (const b of benchmarks) {
        const pt = b.points.find((x) => x.date === date);
        if (pt) row[`b${b.id}`] = pt.cum;
      }
      const fp = fund?.points.find((x) => x.date === date);
      if (fp) row[FUND_KEY] = fp.cum;
      return row;
    });
  }, [players, benchmarks, fund]);

  if (data.length === 0) return <p className="py-10 text-center text-muted">{t("noData")}</p>;

  const highlighted = players.filter((p) => p.userId in slots).sort((a, b) => slots[a.userId] - slots[b.userId]);
  const others = players.filter((p) => !(p.userId in slots));
  const lastRow = data.at(-1)!;

  // Scala verticale fissata da noi, così possiamo distanziare le etichette a fine linea (minimo 13 px)
  const values = [...players, ...benches, ...paleFactors, ...(fundShown ? [fundShown] : [])].flatMap((p) => p.points.map((x) => x.cum)).concat(0);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  // estremi "tondi" (multipli di 0,5% / 1% / 5% / 10% a seconda dell'escursione)
  const range = hi - lo || 0.01;
  const step = range <= 0.04 ? 0.005 : range <= 0.1 ? 0.01 : range <= 0.3 ? 0.05 : 0.1;
  const domain: [number, number] = [Math.floor(lo / step - 1e-9) * step, Math.ceil(hi / step + 1e-9) * step];
  const ticks: number[] = [];
  const every = Math.max(1, Math.round((domain[1] - domain[0]) / step / 5));
  const tickStep = every * step; // tacche allineate allo zero
  for (let t = Math.ceil(domain[0] / tickStep - 1e-9) * tickStep; t <= domain[1] + 1e-9; t += tickStep) ticks.push(Math.round(t * 1e6) / 1e6);
  const plotHeight = CHART_HEIGHT - MARGIN_TOP - X_AXIS_HEIGHT;
  const labelOffset: Record<string, number> = {};
  const ends = [...highlighted.map((p) => `u${p.userId}`), ...benches.map((b) => `b${b.id}`), ...(fundShown ? [FUND_KEY] : [])]
    .filter((key) => typeof lastRow[key] === "number")
    .map((key) => ({ id: key, y: ((domain[1] - Number(lastRow[key])) / (domain[1] - domain[0])) * plotHeight }))
    .sort((a, b) => a.y - b.y);
  let prevY = -Infinity;
  for (const e of ends) {
    const y = Math.max(e.y, prevY + 13);
    labelOffset[e.id] = y - e.y;
    prevY = y;
  }

  return (
    <div>
      {/* legenda / selezione rivali */}
      <div className="mb-3 flex flex-wrap gap-1.5">
        {players.map((p) => {
          const slot = slots[p.userId];
          const on = slot !== undefined;
          return (
            <button
              key={p.userId}
              type="button"
              onClick={() => toggle(p.userId)}
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition ${on ? "border-line bg-panel-2 text-ink" : "border-line/60 text-muted hover:text-ink"}`}
              aria-pressed={on}
              title={on ? t("remove") : t("highlight")}
            >
              <span className="h-2 w-4 rounded-full" style={{ background: on ? SERIES[slot] : OTHER }} />
              {p.nickname}
              {p.userId === meId && ` (${tc("you")})`}
            </button>
          );
        })}
        {fund && (
          <>
            <span className="mx-1 self-center text-line">|</span>
            <button
              type="button"
              onClick={() => setFundOn(!fundOn)}
              aria-pressed={fundOn}
              className={`flex items-center gap-1.5 rounded-full border border-double px-2.5 py-1 text-xs transition ${fundOn ? "border-gold/60 text-ivory" : "border-line/60 text-muted hover:text-ink"}`}
              title={fundOn ? t("fundHide") : t("fundShow")}
            >
              <svg width="18" height="6" aria-hidden>
                <line x1="0" y1="3" x2="18" y2="3" stroke={fundOn ? BENCH : OTHER} strokeWidth="2.5" strokeDasharray="6 2 1.5 2" />
              </svg>
              <FundIcon size={14} className={fundOn ? "" : "opacity-50 grayscale"} /> {fund.name}
            </button>
          </>
        )}
        {library.length > 0 && (
          <>
            <span className="mx-1 self-center text-line">|</span>
            <button
              type="button"
              onClick={() => setBenchVisible(!benchVisible)}
              aria-pressed={benchVisible}
              className={`flex items-center gap-1.5 rounded-full border border-dashed px-2.5 py-1 text-xs transition ${benchVisible ? "border-ivory/60 text-ivory" : "border-line/60 text-muted hover:text-ink"}`}
              title={benchVisible ? t("benchHide") : t("benchShow")}
            >
              <svg width="16" height="6" aria-hidden>
                <line x1="0" y1="3" x2="16" y2="3" stroke={benchVisible ? BENCH : OTHER} strokeWidth="2" strokeDasharray="4 3" />
              </svg>
              {t("benchLabel", { list: benchVisible ? library.map((b) => b.name).join(", ") : t("benchHidden") })}
            </button>
          </>
        )}
        {factors.length > 0 && (
          <>
            <span className="mx-1 self-center text-line">|</span>
            <button
              type="button"
              onClick={() => setFactorsOn(!factorsOn)}
              aria-pressed={factorsOn}
              className={`flex items-center gap-1.5 rounded-full border border-dashed px-2.5 py-1 text-xs transition ${factorsOn ? "border-ivory/60 text-ivory" : "border-line/60 text-muted hover:text-ink"}`}
              title={factorsOn ? t("factorsHide") : t("factorsShow")}
            >
              Factor Team
            </button>
          </>
        )}
      </div>

      {factorsOn && (
        <div className="mb-3 border border-dashed border-ivory/30 p-3" role="group" aria-label="Factor Team">
          <div className="flex flex-wrap gap-1.5">
            {factors.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setFactorId(b.id)}
                aria-pressed={b.id === factorId}
                className={`rounded-full border px-2.5 py-1 text-xs italic ${b.id === factorId ? "border-ivory/60 bg-panel-2 text-ivory" : "border-line/60 text-muted hover:text-ink"}`}
              >
                {b.name}
              </button>
            ))}
          </div>
          {factor && (
            <Link href={`/benchmark/${factor.id}`} className="mt-2 inline-block text-sm text-cyan hover:underline">
              {t("factorOpen", { name: factor.name })}
            </Link>
          )}
        </div>
      )}

      {players.length > 1 && (
        <div className="-mt-1 mb-3 flex gap-3 text-xs text-muted">
          <button type="button" onClick={selectAll} className="underline-offset-2 hover:text-ink hover:underline">
            {t("selectAll")}
          </button>
          <button type="button" onClick={() => setSlots({})} className="underline-offset-2 hover:text-ink hover:underline">
            {t("none")}
          </button>
        </div>
      )}

      <div className="w-full" style={{ height: CHART_HEIGHT }}>
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: MARGIN_TOP, right: RIGHT_MARGIN, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={CHART.grid} strokeDasharray="0" vertical={false} />
            <XAxis dataKey="date" height={X_AXIS_HEIGHT} tickFormatter={fmtDay} stroke={CHART.axis} tick={{ fill: CHART.tick, fontSize: 11, fontFamily: CHART.font }} tickLine={false} minTickGap={24} />
            <YAxis
              domain={domain}
              ticks={ticks}
              allowDataOverflow
              tickFormatter={(v: number) => fmtPct(v, 1)}
              stroke={CHART.axis}
              tick={{ fill: CHART.tick, fontSize: 11, fontFamily: CHART.font }}
              tickLine={false}
              axisLine={false}
              width={64}
            />
            <ReferenceLine y={0} stroke={CHART.ref} />
            {markers.map((m) => (
              <ReferenceLine
                key={m.date}
                x={m.date}
                stroke={CHART.ref}
                strokeDasharray="3 4"
                label={{ value: m.number != null ? t("roundShort", { n: m.number }) : m.label, position: "insideTopLeft", fill: CHART.tick, fontSize: 10, fontFamily: CHART.font }}
              />
            ))}
            <Tooltip
              cursor={{ stroke: CHART.tick, strokeWidth: 1 }}
              content={({ active, label, payload }) => {
                if (!active || !payload?.length) return null;
                const rows = payload
                  .filter((x) => highlighted.some((h) => `u${h.userId}` === x.dataKey))
                  .sort((a, b) => Number(b.value) - Number(a.value));
                const benchRows = payload.filter((x) => benches.some((b) => `b${b.id}` === x.dataKey)).sort((a, b) => Number(b.value) - Number(a.value));
                return (
                  <div className="rounded-lg border border-line bg-panel-2 px-3 py-2 text-xs shadow-xl">
                    <div className="mb-1 font-display text-muted">{fmtDay(String(label))}</div>
                    {rows.map((x) => {
                      const p = highlighted.find((h) => `u${h.userId}` === x.dataKey)!;
                      return (
                        <div key={p.userId} className="flex items-center justify-between gap-4">
                          <span className="flex items-center gap-1.5 text-ink">
                            <span className="h-2 w-3 rounded-full" style={{ background: SERIES[slots[p.userId]] }} />
                            {p.nickname}
                          </span>
                          <span className="num text-ink">{fmtPct(Number(x.value))}</span>
                        </div>
                      );
                    })}
                    {fundShown && payload.some((x) => x.dataKey === FUND_KEY) && (
                      <div className="flex items-center justify-between gap-4 font-semibold">
                        <span className="flex items-center gap-1.5 text-ivory">
                          <FundIcon size={13} /> {fundShown.name}
                        </span>
                        <span className="num text-ivory">{fmtPct(Number(payload.find((x) => x.dataKey === FUND_KEY)!.value))}</span>
                      </div>
                    )}
                    {benchRows.map((x) => {
                      const b = benches.find((h) => `b${h.id}` === x.dataKey)!;
                      return (
                        <div key={`b${b.id}`} className="flex items-center justify-between gap-4 italic">
                          <span className="flex items-center gap-1.5 text-ivory/80">
                            <svg width="12" height="6" aria-hidden>
                              <line x1="0" y1="3" x2="12" y2="3" stroke={BENCH} strokeWidth="2" strokeDasharray="3 2" />
                            </svg>
                            {b.name}
                          </span>
                          <span className="num text-ivory/80">{fmtPct(Number(x.value))}</span>
                        </div>
                      );
                    })}
                  </div>
                );
              }}
            />
            {paleFactors.map((b) => (
              <Line key={`b${b.id}`} type="monotone" dataKey={`b${b.id}`} stroke={BENCH} strokeOpacity={0.25} strokeWidth={1} strokeDasharray={BENCH_DASH} dot={false} isAnimationActive={false} activeDot={false} />
            ))}
            {benches.map((b) => (
              <Line
                key={`b${b.id}`}
                type="monotone"
                dataKey={`b${b.id}`}
                stroke={BENCH}
                strokeOpacity={0.8}
                strokeWidth={1.75}
                strokeDasharray={BENCH_DASH}
                dot={false}
                activeDot={{ r: 4, stroke: CHART.surface, strokeWidth: 2 }}
                isAnimationActive={false}
                label={({ x, y, index }: { x?: number | string; y?: number | string; index?: number }) =>
                  index === data.length - 1 && lastRow[`b${b.id}`] !== undefined ? (
                    <text key={`b${b.id}`} x={Number(x) + 6} y={Number(y) + 4 + (labelOffset[`b${b.id}`] ?? 0)} fill={BENCH} fontSize={11} fontStyle="italic" fontFamily={CHART.font}>
                      {endLabel(b.name)}
                    </text>
                  ) : (
                    <g key={`b${b.id}-${index}`} />
                  )
                }
              />
            ))}
            {fundShown && (
              <Line
                key={FUND_KEY}
                type="monotone"
                dataKey={FUND_KEY}
                stroke={BENCH}
                strokeWidth={2.5}
                strokeDasharray={FUND_DASH}
                dot={false}
                activeDot={{ r: 5, stroke: CHART.surface, strokeWidth: 2 }}
                isAnimationActive={false}
                label={({ x, y, index }: { x?: number | string; y?: number | string; index?: number }) =>
                  index === data.length - 1 && lastRow[FUND_KEY] !== undefined ? (
                    <g key={FUND_KEY}>
                      <image href={FUND_ICON} x={Number(x) + 5} y={Number(y) - 7 + (labelOffset[FUND_KEY] ?? 0)} width={13} height={13} />
                      <text x={Number(x) + 21} y={Number(y) + 4 + (labelOffset[FUND_KEY] ?? 0)} fill={BENCH} fontSize={11} fontWeight={600}>
                        {t("fundShort")}
                      </text>
                    </g>
                  ) : (
                    <g key={`${FUND_KEY}-${index}`} />
                  )
                }
              />
            )}
            {others.map((p) => (
              <Line key={p.userId} type="monotone" dataKey={`u${p.userId}`} stroke={OTHER} strokeWidth={1} dot={false} isAnimationActive={false} activeDot={false} />
            ))}
            {highlighted.map((p) => (
              <Line
                key={p.userId}
                type="monotone"
                dataKey={`u${p.userId}`}
                stroke={SERIES[slots[p.userId]]}
                strokeWidth={p.userId === meId ? 3 : 2}
                dot={false}
                activeDot={{ r: 5, stroke: CHART.surface, strokeWidth: 2 }}
                isAnimationActive={false}
                label={({ x, y, index }: { x?: number | string; y?: number | string; index?: number }) =>
                  index === data.length - 1 && lastRow[`u${p.userId}`] !== undefined ? (
                    <text key={p.userId} x={Number(x) + 6} y={Number(y) + 4 + (labelOffset[`u${p.userId}`] ?? 0)} fill="#ece6d6" fontSize={11} fontFamily={CHART.font}>
                      {endLabel(p.nickname)}
                    </text>
                  ) : (
                    <g key={`${p.userId}-${index}`} />
                  )
                }
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
