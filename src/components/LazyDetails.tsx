"use client";

import { useState } from "react";

/**
 * Riquadro apribile che disegna il contenuto solo quando è aperto (es. il modulo «Modifica i parametri»):
 * così la pagina non ha due moduli con gli stessi campi finché non serve.
 */
export function LazyDetails({
  summary,
  children,
  className = "",
  summaryClassName = "",
  label,
}: {
  summary: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  summaryClassName?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <details className={className} aria-label={label} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary className={summaryClassName}>{summary}</summary>
      {open && children}
    </details>
  );
}
