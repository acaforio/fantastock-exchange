"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { groupSlices, sectorLabel, type Slice } from "@/lib/sectors";
import { CHART, PIE, PIE_CASH, PIE_OTHER } from "@/lib/chart-colors";
import { useLocale, useTranslations } from "@/i18n/client";
import { LOCALE_INFO } from "@/i18n/locales";

// Colori verificati sullo sfondo del gioco (validatore dataviz: coppie adiacenti, chiusura del cerchio compresa)
const COLORS = PIE;
const OTHER = PIE_OTHER;
// liquidità remunerata: avorio, sempre come ultimo spicchio (mai dentro "Altre")
const CASH = PIE_CASH;

function Donut({ title, slices, otherLabel, cashLabel }: { title: string; slices: Slice[]; otherLabel: string; cashLabel: string }) {
  const intl = LOCALE_INFO[useLocale()].intl;
  const pct = (v: number) => `${v.toLocaleString(intl, { maximumFractionDigits: 1 })}%`;
  const total = slices.reduce((a, b) => a + b.value, 0) || 1;
  const color = (s: Slice, i: number) => (s.label === cashLabel ? CASH : s.label === otherLabel ? OTHER : COLORS[i % COLORS.length]);
  return (
    <div className="rounded-xl border border-line bg-bg/50 p-4">
      <div className="mb-2 font-mono font-semibold text-[11px] uppercase tracking-[0.1em] text-gold">{title}</div>
      <div className="flex flex-wrap items-center gap-4">
        <div className="h-40 w-40 shrink-0">
          <ResponsiveContainer>
            <PieChart>
              <Pie data={slices} dataKey="value" nameKey="label" innerRadius="58%" outerRadius="100%" paddingAngle={0} stroke={CHART.surface} strokeWidth={2} isAnimationActive={false}>
                {slices.map((s, i) => (
                  <Cell key={s.label} fill={color(s, i)} />
                ))}
              </Pie>
              <Tooltip
                content={({ active, payload }) => {
                  const p = payload?.[0];
                  if (!active || !p) return null;
                  return (
                    <div className="rounded-lg border border-line bg-panel-2 px-3 py-1.5 text-xs shadow-xl">
                      <span className="text-ink">{String(p.name)}</span> <span className="num text-muted">{pct((Number(p.value) / total) * 100)}</span>
                    </div>
                  );
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <ul className="min-w-40 flex-1 space-y-1 text-sm">
          {slices.map((s, i) => (
            <li key={s.label} className="flex items-center gap-2">
              <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: color(s, i) }} />
              <span className="flex-1 truncate text-ink">{s.label}</span>
              <span className="num text-muted">{pct((s.value / total) * 100)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Composizione del portafoglio: per azione e per settore (al massimo 6 spicchi, il resto in "Altre"/"Altri") */
export function CompositionDonuts({ items, cashPct = 0 }: { items: { symbol: string; weight: number; sector: string | null }[]; cashPct?: number }) {
  const t = useTranslations("charts");
  const locale = useLocale();
  if (!items.length) return null;
  const cashLabel = t("cash");
  const cash = cashPct > 0 ? [{ label: cashLabel, value: cashPct }] : [];
  const byStock = [...groupSlices(items.map((i) => ({ label: i.symbol, value: i.weight })), cash.length ? 5 : 6, t("otherStocks")), ...cash];
  const bySector = [...groupSlices(items.map((i) => ({ label: sectorLabel(i.sector, locale), value: i.weight })), cash.length ? 5 : 6, t("otherSectors")), ...cash];
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Donut title={t("byStock")} slices={byStock} otherLabel={t("otherStocks")} cashLabel={cashLabel} />
      <Donut title={t("bySector")} slices={bySector} otherLabel={t("otherSectors")} cashLabel={cashLabel} />
    </div>
  );
}
