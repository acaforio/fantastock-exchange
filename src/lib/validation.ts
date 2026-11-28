import { z } from "zod";

// I messaggi sono chiavi del dizionario (area «auth»): l'azione li traduce nella lingua di chi ha scritto
export const nicknameSchema = z
  .string()
  .trim()
  .min(3, "errors.nicknameMin")
  .max(20, "errors.nicknameMax")
  .regex(/^[A-Za-z0-9_.-]+$/, "errors.nicknameChars");

export const passwordSchema = z.string().min(6, "errors.passwordMin").max(72, "errors.passwordMax");

// `values` ripopola i campi dopo un errore (React svuota il modulo a ogni invio)
export type FormState = { error?: string; ok?: boolean; message?: string; values?: Record<string, string> } | undefined;
