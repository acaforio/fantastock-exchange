"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Avatar } from "@/components/Avatar";
import type { RadioMessage } from "@/lib/radio";
import { RADIO_MAX_CHARS, RADIO_POLL_MS, radioClosedNote, type RadioMode } from "@/lib/radio-rules";
import { deleteRadioMessage, pinRadio, pollRadio, sendRadio, type RadioUpdate } from "./radio-actions";
import { useLocale, useTranslations } from "@/i18n/client";
import { LOCALE_INFO } from "@/i18n/locales";
import { asTr } from "@/i18n/tr";

type Props = {
  seasonId: number;
  clanId: number;
  meId: number;
  leaderId: number | null;
  initial: RadioMessage[];
  initialPinned: number | null;
  serverTime: string;
  canWrite: boolean;
  mode: RadioMode;
  isLeader: boolean;
  isMaster: boolean;
};


/**
 * La chat: messaggi dal più vecchio al più nuovo, il messaggio fissato in cima, il campo per scrivere in fondo.
 * Le novità arrivano chiedendo al server ogni 20 secondi, solo mentre la pagina è visibile (niente servizi a pagamento).
 */
export function RadioRoom({ seasonId, clanId, meId, leaderId, initial, initialPinned, serverTime, canWrite, mode, isLeader, isMaster }: Props) {
  const t = useTranslations("radio");
  const locale = useLocale();
  // ora dei messaggi, sempre in ora italiana
  const timeFmt = new Intl.DateTimeFormat(LOCALE_INFO[locale].intl, { timeZone: "Europe/Rome", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const [messages, setMessages] = useState<RadioMessage[]>(initial);
  const [pinnedId, setPinnedId] = useState<number | null>(initialPinned);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const since = useRef(serverTime);
  const lastId = useRef(initial.reduce((m, x) => Math.max(m, x.id), 0));
  const listRef = useRef<HTMLOListElement>(null);
  const stick = useRef(true);

  const apply = useCallback((u: RadioUpdate) => {
    if (u.error) setError(u.error);
    since.current = u.serverTime;
    setPinnedId(u.pinnedId);
    if (!u.messages.length) return;
    lastId.current = Math.max(lastId.current, ...u.messages.map((m) => m.id));
    setMessages((prev) => {
      const map = new Map(prev.map((m) => [m.id, m]));
      for (const m of u.messages) map.set(m.id, m);
      return [...map.values()].sort((a, b) => a.id - b.id);
    });
  }, []);

  // novità ogni 20 secondi (e subito quando si torna sulla pagina)
  useEffect(() => {
    let busy = false;
    const tick = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        apply(await pollRadio(seasonId, clanId, lastId.current, since.current));
      } catch {
        // rete assente: si riprova al giro dopo
      } finally {
        busy = false;
      }
    };
    const timer = window.setInterval(tick, RADIO_POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [apply, seasonId, clanId]);

  // in fondo ai messaggi, a meno che non si stia leggendo più in alto
  useEffect(() => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const send = () => {
    setError(null);
    start(async () => {
      const u = await sendRadio(seasonId, clanId, text, lastId.current, since.current);
      if (!u.error) {
        setText("");
        stick.current = true;
      }
      apply(u);
    });
  };
  const remove = (id: number) => {
    setError(null);
    start(async () => apply(await deleteRadioMessage(id, lastId.current, since.current)));
  };
  const pin = (id: number | null) => {
    setError(null);
    start(async () => apply(await pinRadio(seasonId, clanId, id, lastId.current, since.current)));
  };

  const pinned = pinnedId ? messages.find((m) => m.id === pinnedId && !m.deletedBy) : null;
  const left = RADIO_MAX_CHARS - [...text].length;

  return (
    <div className="space-y-3">
      {pinned && (
        <div className="rounded-xl border border-gold/60 bg-gold/10 px-4 py-3" aria-label={t("pinnedAria")}>
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-xs uppercase tracking-widest text-gold">{t("pinnedBy", { nick: pinned.nickname ?? "—" })}</span>
            {isLeader && canWrite && (
              <button type="button" className="text-xs text-muted hover:text-loss" onClick={() => pin(null)} disabled={pending}>
                {t("unpin")}
              </button>
            )}
          </div>
          <p className="mt-1 whitespace-pre-wrap break-words text-ink">{pinned.body}</p>
        </div>
      )}

      <ol
        ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="max-h-[60vh] min-h-48 space-y-3 overflow-y-auto rounded-xl border border-line bg-bg/40 p-3"
        aria-label={t("listAria")}
      >
        {messages.length === 0 && <li className="py-10 text-center text-muted">{t("none")}</li>}
        {messages.map((m) => {
          const mine = m.userId === meId;
          return (
            <li key={`radio-${m.id}`} className={`flex items-end gap-2 ${mine ? "flex-row-reverse" : ""}`}>
              {m.avatar ? <Avatar value={m.avatar} size={30} /> : <span className="h-[30px] w-[30px] shrink-0 rounded-full bg-line" />}
              <div className={`max-w-[80%] rounded-2xl px-3 py-2 ${mine ? "rounded-br-sm bg-gold/15" : "rounded-bl-sm border border-line bg-panel"}`}>
                <div className="flex flex-wrap items-baseline gap-x-2 text-xs">
                  <span className="font-display font-semibold text-ivory">{m.nickname ?? t("deletedPlayer")}</span>
                  {m.userId != null && m.userId === leaderId && <span className="text-gold">♛</span>}
                  <span className="text-muted">{timeFmt.format(new Date(m.createdAt))}</span>
                </div>
                {m.deletedBy ? (
                  <p className="mt-0.5 text-sm italic text-muted">{m.deletedBy === "master" ? t("deletedByMaster") : t("deleted")}</p>
                ) : (
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-ink">{m.body}</p>
                )}
                {!m.deletedBy && (mine || isMaster || (isLeader && canWrite)) && (
                  <div className="mt-1 flex gap-3 text-[11px] text-muted">
                    {isLeader && canWrite && pinnedId !== m.id && (
                      <button type="button" className="hover:text-gold" onClick={() => pin(m.id)} disabled={pending}>
                        {t("pin")}
                      </button>
                    )}
                    {(mine || isMaster) && (
                      <button type="button" className="hover:text-loss" onClick={() => remove(m.id)} disabled={pending} aria-label={t("deleteAria", { id: m.id })}>
                        {t("delete")}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {canWrite ? (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <label htmlFor="radio-text" className="sr-only">
            {t("writeLabel")}
          </label>
          <textarea
            id="radio-text"
            className="input min-h-20"
            value={text}
            maxLength={RADIO_MAX_CHARS * 2}
            placeholder={t("placeholder")}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                send();
              }
            }}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={`text-xs ${left < 0 ? "text-loss" : "text-muted"}`}>{t("charsLeft", { n: left })}</span>
            <button className="btn-primary px-6" disabled={pending || !text.trim() || left < 0}>
              {pending ? "..." : t("send")}
            </button>
          </div>
        </form>
      ) : (
        <p className="rounded-xl border border-line bg-bg/40 px-4 py-3 text-sm text-muted">
          {radioClosedNote(mode, isMaster, asTr(t))}
        </p>
      )}
      {error && <p className="text-sm text-loss">{error}</p>}
    </div>
  );
}
