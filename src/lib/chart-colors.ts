/**
 * Colori dei grafici: unico posto (restyling 2.4).
 * Validati il 15/11/2026 con il validatore dello strumento «dataviz» sul fondo dei riquadri #05080e
 * (fascia di luminosità, saturazione, separazione per chi distingue male i colori, contrasto): tutti superati.
 * Ordine fisso, mai ciclato: il 1° (oro) è sempre «tu». Il rosso/verde vale anche per i numeri (`gain`/`loss` in globals.css).
 * Se cambia il fondo dei riquadri vanno rivalidati (stessa verifica di contrasto e separazione).
 */

/** Linee del grafico della gara: oro = tu, poi gli altri nell'ordine. */
export const SERIES = ["#c98500", "#3987e5", "#d95926", "#199e70", "#9085e9", "#d55181", "#008300", "#e66767"];
/** Linee spente / altri giocatori oltre gli 8 colori. */
export const SERIES_OTHER = "#3a4a63";
/** Benchmark (avorio tratteggiato). */
export const BENCH = "#e9dfc6";

/** Fette delle torte di composizione (max 6) + «Altre» e liquidità. */
export const PIE = ["#3987e5", "#d95926", "#199e70", "#c98500", "#9085e9", "#d55181"];
export const PIE_OTHER = "#5b6b85";
export const PIE_CASH = "#b9a982";

/** Rialzo e ribasso (uguali a --color-gain / --color-loss). */
export const GAIN = "#33e07a";
export const LOSS = "#ff4a3d";

/** Parti del grafico: griglia, assi, scritte, linee di riferimento, bordo dei punti. */
export const CHART = {
  grid: "#141b27",
  axis: "#222d3d",
  tick: "#8d909a",
  ref: "#3a4558",
  surface: "#05080e",
  font: "var(--font-plex-mono), ui-monospace, monospace",
};
