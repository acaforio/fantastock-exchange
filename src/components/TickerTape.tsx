import { unstable_cache } from "next/cache";
import { yahoo } from "@/lib/yahoo";

// Nastro delle quotazioni: indici e titoli famosi (dati Yahoo, aggiornati ogni 15 minuti)
const SYMBOLS: [string, string][] = [
  ["^GSPC", "S&P 500"],
  ["^DJI", "DOW JONES"],
  ["^IXIC", "NASDAQ"],
  ["FTSEMIB.MI", "FTSE MIB"],
  ["^STOXX50E", "EURO STOXX 50"],
  ["^N225", "NIKKEI"],
  ["AAPL", "AAPL"],
  ["MSFT", "MSFT"],
  ["NVDA", "NVDA"],
  ["AMZN", "AMZN"],
  ["GOOGL", "GOOGL"],
  ["META", "META"],
  ["TSLA", "TSLA"],
  ["JPM", "JPM"],
  ["RACE.MI", "FERRARI"],
  ["ENI.MI", "ENI"],
  ["ISP.MI", "INTESA SP"],
  ["GC=F", "ORO"],
  ["EURUSD=X", "EUR/USD"],
];

type Tick = { label: string; price: number; change: number };

const getTicks = unstable_cache(
  async (): Promise<Tick[]> => {
    try {
      const quotes = await yahoo().quote(SYMBOLS.map(([s]) => s));
      const bySymbol = new Map(quotes.map((q) => [q.symbol, q]));
      return SYMBOLS.flatMap(([symbol, label]) => {
        const q = bySymbol.get(symbol);
        if (!q?.regularMarketPrice) return [];
        return [{ label, price: q.regularMarketPrice, change: q.regularMarketChangePercent ?? 0 }];
      });
    } catch {
      return [];
    }
  },
  ["ticker-tape"],
  { revalidate: 900 },
);

function TickItem({ t }: { t: Tick }) {
  const up = t.change >= 0;
  return (
    <span className="inline-flex items-center gap-2 px-4">
      <span className="font-semibold text-ivory">{t.label}</span>
      <span className="text-ink/85">{fmtPrice(t.price)}</span>
      <span className={up ? "text-gain" : "text-loss"}>
        {up ? "▲" : "▼"} {fmtChange(t.change)}
      </span>
    </span>
  );
}

const fmtPrice = (p: number) => p.toLocaleString("it-IT", { maximumFractionDigits: p < 10 ? 4 : 2, useGrouping: "always" });
const fmtChange = (c: number) => `${c >= 0 ? "+" : "−"}${Math.abs(c).toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;

export async function TickerTape() {
  const ticks = await getTicks();
  if (ticks.length === 0) return null;
  return (
    <div className="border-b border-line bg-black font-mono text-xs">
      {/* Telefono: i primi 6 indici fermi in una griglia a 3 colonne (niente scorrimento) */}
      <div className="grid grid-cols-3 gap-px bg-line sm:hidden">
        {ticks.slice(0, 6).map((t) => (
          <div key={t.label} className="min-w-0 bg-black px-2 py-1.5 text-[11px] leading-tight">
            <div className="truncate font-semibold text-ivory">{t.label}</div>
            <div className="truncate text-ink/85">{fmtPrice(t.price)}</div>
            <div className={t.change >= 0 ? "text-gain" : "text-loss"}>
              {t.change >= 0 ? "▲" : "▼"} {fmtChange(t.change)}
            </div>
          </div>
        ))}
      </div>
      {/* PC: nastro che scorre (contenuto duplicato per uno scorrimento continuo) */}
      <div className="relative hidden overflow-hidden py-2 sm:block">
        <div className="flex w-max animate-ticker whitespace-nowrap hover:[animation-play-state:paused]">
          {[0, 1].map((copy) => (
            <div key={copy} className="flex" aria-hidden={copy === 1}>
              {ticks.map((t) => (
                <TickItem key={t.label} t={t} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
