// «Factor Team»: i 10 personaggi (nomi uguali in tutte le lingue) e le modalità del pacchetto. Modulo leggero, usabile anche nel browser.

export const FACTOR_KEYS = ["value", "growth", "garp", "quality", "dividend", "momentum", "turnaround", "special", "quant", "megatrend"] as const;
export type FactorKey = (typeof FACTOR_KEYS)[number];
export const isFactorKey = (v: unknown): v is FactorKey => (FACTOR_KEYS as readonly unknown[]).includes(v);

/** off = spento · hold = comprato con la 1ª sessione e tenuto fermo · rebalance = riportato alla sua regola a ogni scadenza */
export const FACTOR_MODES = ["off", "hold", "rebalance"] as const;
export type FactorMode = (typeof FACTOR_MODES)[number];
export const isFactorMode = (v: unknown): v is FactorMode => (FACTOR_MODES as readonly unknown[]).includes(v);

export const FACTORS: Record<FactorKey, { name: string; avatar: string }> = {
  value: { name: "Value Guy", avatar: "c-nonno:slate" },
  growth: { name: "Growth Guy", avatar: "f-cool:navy" },
  garp: { name: "GARP Guy", avatar: "p-broker-m-medium:emerald" },
  quality: { name: "Quality Guy", avatar: "f-monocle:burgundy" },
  dividend: { name: "Dividend Guy", avatar: "c-cumenda:gold" },
  momentum: { name: "Momentum Guy", avatar: "f-cowboy:burgundy" },
  turnaround: { name: "Turnaround Guy", avatar: "c-meccanico:navy" },
  special: { name: "Special Guy", avatar: "p-analyst-m-medium:slate" },
  quant: { name: "Quant Guy", avatar: "f-nerd:emerald" },
  megatrend: { name: "Megatrend Guy", avatar: "c-genio:navy" },
};

export const factorGuideHref = (key: FactorKey) => `/guida#factor-${key}`;
