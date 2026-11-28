import type { StockLine } from "@/lib/portfolio";
import type { Format } from "@/lib/format";
import { getFormat, getTranslations } from "@/i18n/server";

type MarksT = Awaited<ReturnType<typeof getTranslations<"stockTable">>>;

const ICON: Record<string, string> = { jolly: "🃏", paracadute: "🪂", congelamento: "🧊", mercato: "🔧", robinhood: "🏹", colpo: "🍀" };

/** Spiegazione di una carta sul titolo, es. "🧊 Congelata da Rossi dal 16/10: i rialzi contano 0%" */
export function cardMarkText(c: StockLine["cards"][number], t: MarksT, f: Format): string {
  const from = f.fmtDate(c.from, true);
  switch (c.type) {
    case "jolly":
      return t("mark.jolly", { from });
    case "paracadute":
      return t("mark.paracadute", { from });
    case "congelamento":
      return t("mark.congelamento", { by: c.by ? t("mark.by", { nick: c.by }) : "", from });
    case "mercato":
      return t("mark.mercato", { note: c.note ?? "", from });
    case "robinhood":
      return t("mark.robinhood", { note: c.note ?? "" });
    case "colpo":
      return t("mark.colpo", { from });
    default:
      return c.type;
  }
}

/** Icone delle carte che toccano un titolo, con spiegazione al passaggio del mouse (e per i lettori di schermo) */
export async function CardMarks({ line }: { line: StockLine }) {
  if (!line.cards.length && !line.boughtOn && !line.soldOn) return null;
  const [t, f] = await Promise.all([getTranslations("stockTable"), getFormat()]);
  const marks = [...line.cards.map((c) => ({ icon: ICON[c.type] ?? "★", text: cardMarkText(c, t, f) }))];
  if (line.boughtOn) marks.push({ icon: "🔧", text: t("mark.boughtMarket", { date: f.fmtDate(line.boughtOn, true) }) });
  if (line.soldOn) marks.push({ icon: "🔧", text: t("mark.soldMarket", { date: f.fmtDate(line.soldOn, true) }) });
  if (!marks.length) return null;
  return (
    <span className="ml-1 inline-flex gap-0.5 align-middle">
      {marks.map((m, i) => (
        <span key={`m-${i}`} title={m.text} aria-label={m.text} className="cursor-help">
          {m.icon}
        </span>
      ))}
    </span>
  );
}

/** Se le carte cambiano la variazione del titolo: quella vera in piccolo */
export async function RealReturnNote({ line }: { line: StockLine }) {
  if (Math.abs(line.returnPct - line.realReturn) < 1e-9) return null;
  const [t, f] = await Promise.all([getTranslations("stockTable"), getFormat()]);
  return <div className="text-[11px] font-normal text-muted">{t("realReturn", { pct: f.fmtPct(line.realReturn) })}</div>;
}
