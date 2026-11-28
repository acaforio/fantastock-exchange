import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * Link del sito SENZA precaricamento automatico. Con il precaricamento di Next, aprire la dashboard faceva partire
 * ~25 richieste al server (menu, podio, classifiche, giocatori), ognuna con letture dal database online:
 * la pagina richiesta restava in coda e sembrava congelata. Ora una pagina si chiede solo quando la si apre.
 */
export default function Link({ prefetch = false, ...props }: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={prefetch} {...props} />;
}
