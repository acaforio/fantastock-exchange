"use client";

import { useActionState, useState } from "react";
import { createClan, updateClan } from "./actions";
import { ClanLogoPicker } from "@/components/ClanLogoPicker";
import { useTranslations } from "@/i18n/client";

type EditableClan = { id: number; name: string; motto: string; logo: string };

/**
 * «Crea un clan» (creazione libera, senza approvazione del Master) oppure, con `clan`, la modifica di nome, motto e stemma
 * da parte del Leader. Campi controllati: un errore non cancella quello che si è scritto.
 */
export function CreateClanForm({ clan }: { clan?: EditableClan }) {
  const t = useTranslations("clanForm");
  const [state, action, pending] = useActionState(clan ? updateClan : createClan, undefined);
  const [name, setName] = useState(clan?.name ?? "");
  const [motto, setMotto] = useState(clan?.motto ?? "");
  const prefix = clan ? `clan-${clan.id}` : "clan";
  return (
    <form action={action} className="space-y-4">
      {clan && <input type="hidden" name="clanId" value={clan.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`${prefix}-name`}>
            {t("name")}
          </label>
          <input id={`${prefix}-name`} name="name" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required />
        </div>
        <div>
          <label className="label" htmlFor={`${prefix}-motto`}>
            {t("motto")}
          </label>
          <input id={`${prefix}-motto`} name="motto" className="input" value={motto} onChange={(e) => setMotto(e.target.value)} maxLength={80} placeholder={t("mottoPlaceholder")} />
        </div>
      </div>
      <div>
        <span className="label">{t("crest")}</span>
        <ClanLogoPicker initial={clan?.logo} />
      </div>
      <button className="btn-primary" disabled={pending}>
        {clan ? (pending ? t("saving") : t("save")) : pending ? t("creating") : t("create")}
      </button>
      {state?.error && <p className="text-loss">{state.error}</p>}
      {state?.ok && <p className="text-gain">✓ {state.message}</p>}
    </form>
  );
}
