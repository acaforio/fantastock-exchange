"use client";

import { useState } from "react";

// Colore stabile ricavato dal simbolo, per il badge con le iniziali
function hue(symbol: string) {
  let h = 0;
  for (const c of symbol) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

export function StockLogo({ symbol, logoUrl, size = 36 }: { symbol: string; logoUrl: string | null; size?: number }) {
  const [failed, setFailed] = useState(false);
  const initials = symbol.replace(/^\^/, "").split(/[.\-=]/)[0].slice(0, 3);
  if (logoUrl && !failed) {
    return (
      <span className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-1" style={{ width: size, height: size }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- loghi esterni gratuiti */}
        <img src={logoUrl} alt="" className="h-full w-full object-contain" loading="lazy" onError={() => setFailed(true)} />
      </span>
    );
  }
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-lg font-display text-[11px] font-bold text-white"
      style={{ width: size, height: size, background: `linear-gradient(135deg, hsl(${hue(symbol)} 55% 42%), hsl(${hue(symbol)} 60% 25%))` }}
    >
      {initials}
    </span>
  );
}
