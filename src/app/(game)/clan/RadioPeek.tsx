import Link from "@/components/Link";
import { getDb } from "@/db";
import type { CurrentUser } from "@/lib/auth";
import { getMyClanId } from "@/lib/clans";
import { listRadio, radioAccess, radioUnread } from "@/lib/radio";
import { radioHref } from "@/lib/radio-rules";
import { getLocale, getTranslations } from "@/i18n/server";
import { I18nProvider } from "@/i18n/provider";
import { LOCALE_INFO } from "@/i18n/locales";
import { Avatar } from "@/components/Avatar";
import { RadioQuickReply } from "./RadioQuickReply";

/**
 * Portafoglio dell'Arena: gli ultimi 3 messaggi della Radio del proprio clan, con la risposta al volo
 * (è lì che si decide cosa comprare). Niente se il giocatore non ha un clan iscritto a questa Arena.
 */
export async function RadioPeek({ user, seasonId }: { user: CurrentUser; seasonId: number }) {
  if (user.role === "master") return null;
  const db = await getDb();
  const clanId = await getMyClanId(db, user.id);
  if (!clanId) return null;
  const [access, t, locale] = await Promise.all([radioAccess(db, user, seasonId, clanId), getTranslations("radio"), getLocale()]);
  if (!access) return null;
  if (access.mode === "waiting") {
    return <p className="panel px-5 py-3 text-sm text-muted">{t("closedWaitingFull")}</p>;
  }
  const [all, unread] = await Promise.all([listRadio(db, seasonId, clanId, 6), radioUnread(db, user.id)]);
  const last = all.filter((m) => !m.deletedBy).slice(-3);
  const fresh = unread.find((u) => u.seasonId === seasonId && u.clanId === clanId)?.n ?? 0;
  const time = new Intl.DateTimeFormat(LOCALE_INFO[locale].intl, { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit" });

  return (
    <section className="panel" aria-label={t("peekAria", { radio: t("name") })}>
      <div className="band">
        <h2>
          📻 {t("name")} · {access.clan.name}
          {fresh > 0 && <span className="ml-2 rounded-full bg-loss px-2 font-mono text-[10px] font-bold normal-case tracking-normal text-white">{t("new", { count: fresh })}</span>}
        </h2>
        <div className="band-extra">
          <Link href={radioHref(clanId, seasonId)}>{t("open")}</Link>
        </div>
      </div>
      <div className="space-y-3 p-4">
      {last.length === 0 ? (
        <p className="text-sm text-muted">{t("peekNone")}</p>
      ) : (
        <ul className="space-y-2">
          {last.map((m) => (
            <li key={`peek-${m.id}`} className="flex items-start gap-2 text-sm">
              {m.avatar ? <Avatar value={m.avatar} size={24} /> : <span className="h-6 w-6 shrink-0 rounded-full bg-line" />}
              <p className="min-w-0 flex-1 break-words">
                <b className="font-display text-ivory">{m.nickname ?? "—"}</b> <span className="text-xs text-muted">{time.format(new Date(m.createdAt))}</span>{" "}
                <span className="text-ink/90">{m.body.length > 200 ? `${m.body.slice(0, 197)}…` : m.body}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
      {access.canWrite && (
        <I18nProvider namespaces={["radio"]}>
          <RadioQuickReply seasonId={seasonId} clanId={clanId} />
        </I18nProvider>
      )}
      </div>
    </section>
  );
}
