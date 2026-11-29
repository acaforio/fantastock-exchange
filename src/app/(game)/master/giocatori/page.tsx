import { asc } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireMaster } from "@/lib/auth";
import { avatarTitle, parseAvatar } from "@/lib/avatars";
import { getTranslations } from "@/i18n/server";
import { asTr } from "@/i18n/tr";
import { Avatar } from "@/components/Avatar";
import { PlayerActions } from "./PlayerActions";
import { getFormat } from "@/i18n/server";
import { I18nProvider } from "@/i18n/provider";

export default async function PlayersPage() {
  const master = await requireMaster();
  const db = await getDb();
  const [users, names, t, f] = await Promise.all([
    db.select().from(schema.users).orderBy(asc(schema.users.createdAt)),
    getTranslations("avatarNames"),
    getTranslations("masterPlayers"),
    getFormat(),
  ]);

  return (
    <section className="panel">
      <div className="band">
        <h2>{t("title")}</h2>
        <div className="band-extra">
          <span className="font-display text-sm text-muted">{users.length} / 100</span>
        </div>
      </div>
      <div className="p-4 sm:p-5">
        <p className="mb-3 text-muted">{t.rich("intro", { b: (c) => <b className="text-ink">{c}</b> })}</p>
        <p className="mb-5 text-muted">{t.rich("secretIntro", { b: (c) => <b className="text-ink">{c}</b> })}</p>
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
          {users.map((u) => {
            const custom = parseAvatar(u.avatar).custom;
            return (
              <li key={u.id} className={`flex flex-wrap items-center gap-4 px-4 py-3 ${u.blocked ? "bg-loss/5" : "bg-panel-2/40"}`}>
                <Avatar value={u.avatar} size={44} />
                <div className="min-w-40 flex-1">
                  <div className="flex flex-wrap items-center gap-2 font-semibold text-ivory">
                    {u.nickname}
                    {u.role === "master" && <span className="text-xs text-gold">♛ Master</span>}
                    {u.role !== "master" && u.privileged && <span className="rounded bg-gold/15 px-1.5 text-xs text-gold-bright">⭐ Privilege</span>}
                    {u.blocked && <span className="rounded bg-loss/20 px-1.5 text-xs text-loss">{t("blocked")}</span>}
                    {u.mustChangePassword && <span className="rounded bg-gold/15 px-1.5 text-xs text-gold-bright">{t("tempPassword")}</span>}
                    {u.secretAnswerHash ? (
                      <span className="text-xs text-muted">{t("secretYes")}</span>
                    ) : (
                      <span className="text-xs text-muted/70">{t("secretNo")}</span>
                    )}
                  </div>
                  <div className="text-sm text-muted">
                    {t("since", { title: avatarTitle(u.avatar, asTr(names)), date: f.fmtDateRome(u.createdAt) })}
                  </div>
                </div>
                {u.id !== master.id && (
                  <I18nProvider namespaces={["masterPlayers"]}>
                    <PlayerActions userId={u.id} nickname={u.nickname} blocked={u.blocked} privileged={u.privileged} customAvatar={custom} />
                  </I18nProvider>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
