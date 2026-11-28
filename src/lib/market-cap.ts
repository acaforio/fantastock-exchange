import "server-only";
// Capitalizzazione minima (scelta dal Master per la stagione): confronto in dollari, con il cambio di Yahoo.
import { unstable_cache } from "next/cache";
import { yahoo } from "./yahoo";
import { majorCurrency, type CapCheck } from "./market-cap-rules";

/** Cambio verso il dollaro (es. EURUSD=X), conservato 12 ore */
const usdRate = unstable_cache(
  async (currency: string): Promise<number | null> => {
    if (currency === "USD") return 1;
    try {
      const q = (await yahoo().quote(`${currency}USD=X`, {}, { validateResult: false })) as { regularMarketPrice?: number };
      return q.regularMarketPrice && q.regularMarketPrice > 0 ? q.regularMarketPrice : null;
    } catch {
      return null;
    }
  },
  ["usd-rate"],
  { revalidate: 12 * 3600 },
);

/** Capitalizzazione in dollari (Yahoo la dà nella valuta "intera": sterline anche per i titoli quotati in pence) */
export async function marketCapUsd(marketCap: number | null | undefined, currency: string | null | undefined): Promise<number | null> {
  if (marketCap == null || !(marketCap > 0)) return null;
  const major = majorCurrency(currency ?? "USD");
  const rate = await usdRate(major);
  return rate ? marketCap * rate : null;
}

/** Controllo del minimo: `minUsd` 0 = nessun limite */
export async function checkMarketCap(symbol: string, marketCap: number | null | undefined, currency: string | null | undefined, minUsd: number): Promise<CapCheck> {
  if (!(minUsd > 0)) return { ok: true, usd: null };
  const usd = await marketCapUsd(marketCap, currency);
  if (usd == null) return { ok: false, usd: null, symbol, minUsd };
  return usd >= minUsd ? { ok: true, usd } : { ok: false, usd, symbol, minUsd };
}
