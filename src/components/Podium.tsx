"use client";

import Link from "@/components/Link";
import { motion } from "motion/react";
import { Avatar } from "./Avatar";
import { signOf } from "@/lib/format";
import { useFormat, useTranslations } from "@/i18n/client";

export type PodiumEntry = { userId: number; nickname: string; avatar: string; name: string; cumReturn: number; reward: number; rank: number };

const STYLE = {
  // glow = alone dietro il gradino (richiesta dell'utente: come nella versione 2.3)
  1: { h: "h-28 sm:h-32", color: "text-gold-bright", ring: "ring-gold", medal: "🥇", top: "border-t-gold", glow: "rgb(240 205 120 / .35)" },
  2: { h: "h-20 sm:h-24", color: "text-silver", ring: "ring-silver", medal: "🥈", top: "border-t-silver", glow: "rgb(195 204 217 / .25)" },
  3: { h: "h-14 sm:h-16", color: "text-bronze", ring: "ring-bronze", medal: "🥉", top: "border-t-bronze", glow: "rgb(201 132 80 / .25)" },
} as const;

/** Podio dei primi tre (ordine visivo: 2° - 1° - 3°) */
export function Podium({ entries, highlightUserId, currency = "USD" }: { entries: PodiumEntry[]; highlightUserId?: number; currency?: "USD" | "EUR" }) {
  const f = useFormat();
  const tc = useTranslations("common");
  const { fmtPct } = f;
  const fmtMoney = f.moneyFmt(currency);
  const byPlace = [entries.find((e) => e.rank === 2) ?? entries[1], entries.find((e) => e.rank === 1) ?? entries[0], entries.find((e) => e.rank === 3) ?? entries[2]];
  return (
    <div className="grid grid-cols-3 items-end gap-2 sm:gap-4">
      {byPlace.map((e, i) => {
        if (!e) return <div key={`vuoto-${i}`} />;
        const place = (Math.min(e.rank, 3) as 1 | 2 | 3) ?? 3;
        const s = STYLE[place];
        const me = e.userId === highlightUserId;
        return (
          <motion.div
            key={`u-${e.userId}`}
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: [0.15, 0.35, 0][i], type: "spring", stiffness: 120, damping: 14 }}
            className="flex min-w-0 flex-col items-center text-center"
          >
            <Link href={`/giocatore/${encodeURIComponent(e.nickname)}`} className="group flex w-full min-w-0 flex-col items-center">
              <div className="relative">
                <Avatar value={e.avatar} size={place === 1 ? 64 : 52} />
                <span className="absolute -right-2 -top-3 text-2xl">{s.medal}</span>
              </div>
              <div className={`mt-2 max-w-full truncate text-sm font-semibold group-hover:underline sm:text-base ${me ? "text-gold-bright" : "text-ivory"}`}>
                {e.nickname}
                {me && ` (${tc("you")})`}
              </div>
              <div className="max-w-full truncate text-xs text-muted">{e.name}</div>
            </Link>
            <div className={`num mt-1 whitespace-nowrap text-base font-semibold sm:text-lg ${signOf(e.cumReturn) > 0 ? "text-gain" : signOf(e.cumReturn) < 0 ? "text-loss" : "text-ink"}`}>
              {signOf(e.cumReturn) > 0 ? "▲ " : signOf(e.cumReturn) < 0 ? "▼ " : ""}
              {fmtPct(e.cumReturn)}
            </div>
            <div
              className={`mt-2 flex w-full flex-col items-center justify-start border border-b-0 border-t-2 border-line bg-gradient-to-b from-panel-2 to-bg pt-2 ${s.top} ${s.h}`}
              style={{ boxShadow: `0 -10px 30px ${s.glow}` }}
            >
              <span className={`num text-3xl font-medium ${s.color}`}>{e.rank}</span>
              {e.reward > 0 && <span className="num text-xs text-gold">{fmtMoney(e.reward)}</span>}
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
