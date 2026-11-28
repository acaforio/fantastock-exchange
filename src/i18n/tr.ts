// Traduttore minimo per le funzioni pure: `t("chiave", { valori })`.
// Le funzioni usate anche nel browser NON importano i dizionari (il browser scaricherebbe tutte le lingue):
// ricevono il traduttore da chi le chiama (`useTranslations(area)` nel browser, `translator(lingua, area)` sul server e nel motore).
export type Tr = (key: string, values?: Record<string, string | number>) => string;

/** Il traduttore di use-intl come `Tr` (le sue chiavi tipizzate non si assegnano direttamente a `string`) */
export const asTr = (t: unknown): Tr => t as Tr;
