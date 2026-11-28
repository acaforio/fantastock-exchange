import "server-only";
import YahooFinance from "yahoo-finance2";

// Un solo client Yahoo per processo
const g = globalThis as unknown as { __yahoo?: InstanceType<typeof YahooFinance> };

export function yahoo() {
  g.__yahoo ??= new YahooFinance({ suppressNotices: ["yahooSurvey"] });
  return g.__yahoo;
}
