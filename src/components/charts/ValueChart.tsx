"use client";

import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useFormat, useLocale, useTranslations } from "@/i18n/client";
import { LOCALE_INFO } from "@/i18n/locales";
import { CHART, GAIN, LOSS } from "@/lib/chart-colors";


/** Valore del portafoglio giorno per giorno sulle chiusure (una sola serie: niente legenda) */
export function ValueChart({
  points,
  startValue,
  startDate,
  currency = "USD",
}: {
  points: { date: string; value: number; provisional?: boolean }[];
  startValue: number;
  startDate: string;
  currency?: "USD" | "EUR"; // valuta degli importi della stagione
}) {
  const t = useTranslations("charts");
  const f = useFormat();
  const { fmtPct } = f;
  const fmtMoney = f.moneyFmt(currency);
  const dayFmt = new Intl.DateTimeFormat(LOCALE_INFO[useLocale()].intl, { day: "numeric", month: "short", timeZone: "UTC" });
  const fmtDay = (d: string) => dayFmt.format(new Date(`${d}T00:00:00Z`));
  if (points.length === 0) return <p className="py-8 text-center text-muted">{t("noData")}</p>;
  // l'ultimo tratto verso il punto provvisorio (foto dei prezzi live) è tratteggiato
  type Row = { date: string; value?: number; live?: number; start?: boolean; provisional?: boolean };
  const data: Row[] = [{ date: startDate, value: startValue, start: true }, ...points.map((p) => (p.provisional ? { date: p.date, live: p.value, provisional: true } : { date: p.date, value: p.value }))];
  const firstLive = data.findIndex((r) => r.provisional);
  if (firstLive > 0) data[firstLive - 1] = { ...data[firstLive - 1], live: data[firstLive - 1].value };
  const up = points.at(-1)!.value >= startValue;
  const color = up ? GAIN : LOSS;
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 8, right: 24, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="valueFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.28} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={CHART.grid} vertical={false} />
          <XAxis dataKey="date" tickFormatter={(d: string, i: number) => (i === 0 ? t("purchase") : fmtDay(d))} stroke={CHART.axis} tick={{ fill: CHART.tick, fontSize: 11, fontFamily: CHART.font }} tickLine={false} minTickGap={24} />
          <YAxis
            domain={["auto", "auto"]}
            tickFormatter={(v: number) => fmtMoney(v)}
            stroke={CHART.axis}
            tick={{ fill: CHART.tick, fontSize: 11, fontFamily: CHART.font }}
            tickLine={false}
            axisLine={false}
            width={84}
          />
          <ReferenceLine y={startValue} stroke={CHART.ref} strokeDasharray="4 4" />
          <Tooltip
            cursor={{ stroke: CHART.tick, strokeWidth: 1 }}
            content={({ active, payload }) => {
              const row = payload?.[0]?.payload as Row | undefined;
              const v = row?.provisional ? row.live : row?.value;
              if (!active || !row || v == null) return null;
              return (
                <div className="rounded-lg border border-line bg-panel-2 px-3 py-2 text-xs shadow-xl">
                  <div className="font-display text-muted">{row.start ? "Acquisto" : `${fmtDay(row.date)}${row.provisional ? " · provvisorio (foto)" : ""}`}</div>
                  <div className="num text-sm text-ink">{fmtMoney(v)}</div>
                  <div className={`num ${v >= startValue ? "text-gain" : "text-loss"}`}>{fmtPct(v / startValue - 1)}</div>
                </div>
              );
            }}
          />
          <Area type="monotone" dataKey="value" stroke={color} strokeWidth={2} fill="url(#valueFill)" isAnimationActive={false} activeDot={{ r: 5, stroke: CHART.surface, strokeWidth: 2 }} />
          {firstLive > 0 && (
            <Area type="monotone" dataKey="live" stroke={color} strokeWidth={2} strokeDasharray="5 4" fill="none" isAnimationActive={false} activeDot={{ r: 5, stroke: CHART.surface, strokeWidth: 2 }} />
          )}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
