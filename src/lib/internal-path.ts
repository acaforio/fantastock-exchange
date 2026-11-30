/**
 * Indirizzo interno del sito da usare in un rimando, altrimenti la Dashboard.
 * «//sito.com» e la barra rovesciata («/\sito.com», che i browser leggono come «//») porterebbero fuori dal sito.
 */
export function internalPath(to: string | null | undefined): string {
  if (!to || !to.startsWith("/") || to.startsWith("//") || to.includes("\\")) return "/";
  return to;
}
