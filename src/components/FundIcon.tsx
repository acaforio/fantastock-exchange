// Icona del Fondo (diamante, Fluent Emoji MIT): la stessa in tutto il sito.
// File a parte, senza codice del server: la usano anche i componenti del browser (grafico della gara).
export const FUND_ICON = "/fondo/diamante.svg";

/** Diamante del Fondo da mettere accanto al testo (al posto di un'emoji) */
export function FundIcon({ size = 16, className = "" }: { size?: number; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- piccolo SVG statico
  return <img src={FUND_ICON} alt="" aria-hidden width={size} height={size} className={`inline-block shrink-0 align-[-0.2em] ${className}`} />;
}

export function FundSeal({ size = 56 }: { size?: number }) {
  return (
    <span aria-hidden className="flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <FundIcon size={Math.round(size * 0.8)} />
    </span>
  );
}
