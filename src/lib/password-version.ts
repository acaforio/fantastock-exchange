import { createHash } from "node:crypto";

/**
 * «Versione» della password scritta nel biglietto di accesso: quando la password cambia (da sola, col recupero
 * o col reset del Master) i biglietti vecchi non valgono più, anche quelli aperti su altri dispositivi.
 * È un'impronta della password già cifrata: dal biglietto non si risale alla password.
 */
export function passwordVersion(passwordHash: string): string {
  return createHash("sha256").update(passwordHash).digest("hex").slice(0, 16);
}
