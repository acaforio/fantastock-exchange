// Mini-grafico delle chiusure (ultimi 3 mesi): una sola linea, verde se il periodo è in salita, rossa se in discesa
import { CHART, GAIN, LOSS } from "@/lib/chart-colors";
export function Sparkline({ values, width = 96, height = 30 }: { values: number[] | null; width?: number; height?: number }) {
  if (!values || values.length < 2) return <span className="inline-block text-xs text-muted" style={{ width }}>—</span>;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pad = 2;
  const pts = values.map((v, i) => [pad + (i / (values.length - 1)) * (width - 2 * pad), pad + (1 - (v - min) / span) * (height - 2 * pad)]);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const change = values.at(-1)! / values[0] - 1;
  const color = change >= 0 ? GAIN : LOSS;
  const label = `Ultimi 3 mesi: ${change >= 0 ? "+" : ""}${(change * 100).toLocaleString("it-IT", { maximumFractionDigits: 1 })}%`;
  const [lx, ly] = pts.at(-1)!;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="shrink-0">
      <title>{label}</title>
      <path d={d} fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={lx} cy={ly} r={2.5} fill={color} stroke={CHART.surface} strokeWidth={1} />
    </svg>
  );
}
