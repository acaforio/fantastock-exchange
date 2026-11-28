import Link from "@/components/Link";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth";
import { getClan, getMyClanId } from "@/lib/clans";
import { CreateClanForm } from "../CreateClanForm";
import { getTranslations } from "@/i18n/server";
import { I18nProvider } from "@/i18n/provider";

/** «Crea un clan»: nome, motto e stemma; la richiesta va al Master */
export default async function NewClanPage() {
  const user = await requireUser();
  const db = await getDb();
  if (user.role === "master") redirect("/clan");
  const myClanId = await getMyClanId(db, user.id);
  // un solo ruolo per giocatore: chi è già in un clan (Leader o membro) prima lo lascia
  const [mine, t, tc] = await Promise.all([myClanId ? getClan(myClanId) : null, getTranslations("clanNew"), getTranslations("clanCommon")]);
  const isLeader = mine?.leaderId === user.id;

  return (
    <div className="space-y-6">
      <Link href="/clan" className="font-display text-sm text-gold hover:underline">
        {tc("back")}
      </Link>
      <section className="panel p-6" aria-label={t("title")}>
        <h1 className="headline text-3xl">{t("title")}</h1>
        <p className="mb-4 mt-1 text-sm text-muted">{t.rich("intro", { b: (c) => <b>{c}</b> })}</p>
        {mine ? (
          <div className="rounded-xl border border-gold/50 bg-gold/10 p-4 text-ink/90">
            {t.rich("hasRole", {
              role: isLeader ? t("roleLeader") : t("roleMember"),
              name: mine.name,
              extra: isLeader ? t("extraLeader") : "",
              gold: (c) => <b className="text-gold-bright">{c}</b>,
            })}{" "}
            <Link href={`/clan/${mine.id}`} className="font-display text-gold hover:underline">
              {t("goMine")}
            </Link>
          </div>
        ) : (
          <I18nProvider namespaces={["clanForm"]}>
            <CreateClanForm />
          </I18nProvider>
        )}
      </section>
    </div>
  );
}
