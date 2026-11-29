import Link from "@/components/Link";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth";
import { listMessages } from "@/lib/messages";
import { getFormat, getLocale, getTranslations } from "@/i18n/server";
import { readMessage } from "@/lib/notice-text";
import { openMessage, readAllMessages } from "./actions";

const ICON: Record<string, string> = {
  stagione: "🔔",
  scadenza: "⏰",
  portafoglio: "📈",
  carta: "🃏",
  attacco: "⚔️",
  clan: "🛡️",
  arena: "🏟️",
  account: "🔐",
};

/** Messaggi: notifiche importanti per il gioco, con le non lette in evidenza */
export default async function MessagesPage(props: PageProps<"/messaggi">) {
  const user = await requireUser();
  const sp = await props.searchParams;
  const onlyUnread = sp.filtro === "nonlette";
  const db = await getDb();
  const [rows, t, f, locale] = await Promise.all([listMessages(db, user.id, { onlyUnread, limit: 150 }), getTranslations("messagesPage"), getFormat(), getLocale()]);
  // ogni messaggio nella lingua di chi legge (quelli vecchi, senza chiave, restano in italiano)
  const messages = rows.map((m) => ({ ...m, ...readMessage(locale, m) }));
  const unread = messages.filter((m) => !m.readAt).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="kicker">{t("kicker")}</p>
          <h1 className="headline mt-1 text-3xl">{t("title")}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/messaggi" aria-current={onlyUnread ? undefined : "page"} className={`flex min-h-9 items-center border px-3 font-mono text-xs font-semibold uppercase tracking-[0.08em] ${onlyUnread ? "border-line bg-panel text-ink hover:border-gold" : "border-gold bg-gold text-bg"}`}>
            {t("all")}
          </Link>
          <Link href="/messaggi?filtro=nonlette" aria-current={onlyUnread ? "page" : undefined} className={`flex min-h-9 items-center border px-3 font-mono text-xs font-semibold uppercase tracking-[0.08em] ${onlyUnread ? "border-gold bg-gold text-bg" : "border-line bg-panel text-ink hover:border-gold"}`}>
            {t("unread")}
          </Link>
          {unread > 0 && (
            <form action={readAllMessages}>
              <button className="btn-ghost px-3 py-1.5 text-xs">{t("markAll")}</button>
            </form>
          )}
        </div>
      </div>

      {!messages.length ? (
        <section className="panel p-8 text-center text-muted">
          {onlyUnread ? t("noneUnread") : t("none")}
        </section>
      ) : (
        <ul className="panel divide-y divide-line overflow-hidden p-0" aria-label={t("listAria")}>
          {messages.map((m) => (
            <li key={`msg-${m.id}`} className={`flex gap-4 px-5 py-4 ${m.readAt ? "" : "bg-gold/5"}`}>
              <span className="text-2xl" aria-hidden="true">
                {ICON[m.kind] ?? "✉️"}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className={`font-display ${m.readAt ? "text-ivory/90" : "font-semibold text-ivory"}`}>
                    {!m.readAt && <span className="mr-2 inline-block h-2 w-2 rounded-full bg-gold-bright align-middle" title={t("toRead")} />}
                    {m.title}
                  </h2>
                  <span className="font-display text-[11px] text-muted">{f.fmtDateTimeRome(m.createdAt)}</span>
                </div>
                {m.body && <p className="mt-1 whitespace-pre-line text-sm text-ink/90">{m.body}</p>}
                {(m.link || !m.readAt) && (
                  <form action={openMessage} className="mt-2">
                    <input type="hidden" name="id" value={m.id} />
                    <button className="font-display text-sm text-gold hover:underline">{m.link ? t("open") : t("markRead")}</button>
                  </form>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
