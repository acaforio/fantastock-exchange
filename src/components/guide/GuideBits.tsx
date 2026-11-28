// Cornici comuni della Guida generale e del Regolamento di ogni stagione (capitoli, esempi, consigli, valori evidenziati)
import Link from "@/components/Link";

export function Illo({ src, size = 56, className = "", alt = "" }: { src: string; size?: number; className?: string; alt?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- piccole illustrazioni SVG statiche
  return <img src={src} alt={alt} width={size} height={size} className={`inline-block shrink-0 ${className}`} />;
}

export function Section({ id, icon, kicker, title, children }: { id: string; icon: string; kicker: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="panel scroll-mt-28 p-6 sm:p-8">
      <div className="mb-5 flex items-center gap-4">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center">
          <Illo src={icon} size={40} />
        </span>
        <div>
          <p className="kicker">{kicker}</p>
          <h2 className="headline text-2xl sm:text-3xl">{title}</h2>
        </div>
      </div>
      <div className="space-y-4 text-[17px] leading-relaxed text-ink/90">{children}</div>
    </section>
  );
}

export function Sub({ children }: { children: React.ReactNode }) {
  return <h3 className="pt-2 font-display text-lg font-semibold text-ivory">{children}</h3>;
}

export function Example({ title = "Esempio", children }: { title?: string; children: React.ReactNode }) {
  return (
    <div className="relative rounded-xl border border-dashed border-gold/50 bg-gold/5 p-4 pl-5">
      <div className="mb-1 font-display text-xs font-semibold uppercase tracking-[0.2em] text-gold">📊 {title}</div>
      <div className="text-ink/90">{children}</div>
    </div>
  );
}

export function Tip({ icon = "/guide/bulb.svg", children }: { icon?: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 rounded-xl border border-cyan/30 bg-cyan/5 p-4">
      <Illo src={icon} size={28} />
      <div className="text-ink/90">{children}</div>
    </div>
  );
}

export function Pill({ children, tone = "gold" }: { children: React.ReactNode; tone?: "gold" | "gain" | "loss" | "cyan" }) {
  const cls = { gold: "bg-gold/15 text-gold-bright", gain: "bg-gain/15 text-gain", loss: "bg-loss/15 text-loss", cyan: "bg-cyan/15 text-cyan" }[tone];
  return <span className={`rounded-md px-1.5 py-0.5 font-display text-[0.9em] font-semibold ${cls}`}>{children}</span>;
}

/** Riquadro di una regola speciale: in evidenza se attiva (o se la Guida la spiega come opzione), una riga se non lo è */
export function Special({ id, title, on, children }: { id: string; title: string; on: boolean; children: React.ReactNode }) {
  return (
    <div id={id} className={`scroll-mt-28 rounded-2xl border p-5 ${on ? "border-gold/50 bg-gold/5" : "border-line bg-bg/40"}`}>
      <div className={`font-display text-lg font-bold ${on ? "text-gold-bright" : "text-ivory/80"}`}>{title}</div>
      <div className="mt-2 space-y-2 text-[16px]">{children}</div>
    </div>
  );
}

/** Rimando dal Regolamento di una stagione al capitolo della Guida generale */
export function MoreInGuide({ anchor, label = "Approfondisci nella Guida" }: { anchor: string; label?: string }) {
  return (
    <p className="text-sm">
      <Link href={`/guida#${anchor}`} className="text-gold hover:underline">
        {label} →
      </Link>
    </p>
  );
}

/** Numeri fino a 2 decimali (in italiano con la virgola) */
export const pct = (v: number, locale: "it" | "en" = "it") => v.toLocaleString(locale === "en" ? "en-US" : "it-IT", { maximumFractionDigits: 2 });
