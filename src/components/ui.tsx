import type { HTMLAttributes, ReactNode } from "react";

/**
 * Mattoni comuni dello stile «Terminale di lusso» (restyling 2.4).
 * - PageHeader: sopratitolo ambra (es. la stagione) + titolo della pagina + eventuali azioni a destra.
 * - Panel: riquadro con la fascia blu notte in testa (titolo ambra in Plex Mono) e un'azione a destra.
 * - StatTile: riquadro con un'etichetta e un numero grande.
 */

export function PageHeader({ kicker, title, actions, children }: { kicker?: ReactNode; title: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {kicker && <div className="kicker">{kicker}</div>}
        <h1 className="headline mt-1 text-3xl sm:text-[32px]">{title}</h1>
        {children && <div className="mt-1.5 text-sm text-muted">{children}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-1.5">{actions}</div>}
    </header>
  );
}

export function Panel({
  title,
  action,
  children,
  className = "",
  bodyClassName = "p-4",
  tone = "default",
  ...rest
}: {
  title?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** default = riquadro normale; warn = avviso con bordo oro (es. «Hai una carta da giocare!») */
  tone?: "default" | "warn";
} & Omit<HTMLAttributes<HTMLElement>, "title">) {
  const frame = tone === "warn" ? "border border-gold bg-tint-warn" : "panel";
  return (
    <section className={`${frame} ${className}`} {...rest}>
      {title && (
        <div className={tone === "warn" ? "band border-gold/50 bg-transparent" : "band"}>
          <h2 className="min-w-0">{title}</h2>
          {action && <div className="font-sans text-xs font-medium normal-case tracking-normal text-gold">{action}</div>}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

export function StatTile({
  label,
  value,
  sub,
  tone = "default",
  className = "",
}: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "default" | "gain" | "loss" | "gold";
  className?: string;
}) {
  const color = tone === "gain" ? "text-gain" : tone === "loss" ? "text-loss" : tone === "gold" ? "text-gold-bright" : "text-ivory";
  return (
    <div className={`border border-line bg-panel px-4 py-3 ${className}`}>
      <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-amber">{label}</div>
      <div className={`num mt-1.5 text-3xl font-medium leading-none ${color}`}>{value}</div>
      {sub && <div className="mt-1.5 text-xs text-muted">{sub}</div>}
    </div>
  );
}
