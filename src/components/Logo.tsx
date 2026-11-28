export function Logo({ size = "md", collapseText = false }: { size?: "md" | "xl"; collapseText?: boolean }) {
  const big = size === "xl";
  return (
    <span className="inline-flex items-center gap-3">
      {/* Il Toro, senza sigillo né sfondo (stile «Terminale di lusso», scelta dell'utente del 15/11/2026) */}
      <span className={`relative inline-flex items-center justify-center ${big ? "h-16 w-16" : "h-9 w-9"}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/avatars/a-bull.svg" alt="" className={big ? "h-14 w-14" : "h-8 w-8"} />
      </span>
      {/* collapseText: nella barra del menu, tra tablet e PC piccoli, resta solo il sigillo per far stare il menu su una riga */}
      <span className={`flex-col leading-none ${collapseText ? "flex lg:hidden xl:flex" : "flex"}`}>
        <span className={`font-display font-extrabold tracking-tight ${big ? "text-4xl sm:text-5xl" : "text-xl"}`}>
          <span className="text-ivory">Fanta</span>
          <span className="text-gold">Stock</span>
        </span>
        <span className={`font-mono font-semibold uppercase text-muted ${big ? "mt-2 text-xs tracking-[0.1em]" : "mt-1 text-[10px] tracking-[0.1em] sm:tracking-[0.1em]"}`}>
          Exchange · est. 2026
        </span>
      </span>
    </span>
  );
}
