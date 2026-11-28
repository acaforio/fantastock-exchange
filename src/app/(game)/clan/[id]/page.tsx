import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getGameContext, sessionStarted } from "@/lib/game-context";
import { getSessions, type Season } from "@/lib/season";
import { arenaDeadline, arenaEnrollOpen, clanOfUser, getClan, getMyClanId, getSeasonClans, openArenas } from "@/lib/clans";
import { clanFundName, getArenaStandings, topThree } from "@/lib/clan-fund";
import { fundRowsAt, fundStartOf, getFundComposition, getFundHoldings } from "@/lib/fund";
import { getLiveInfo } from "@/lib/live";
import { CLAN_MAX_MEMBERS, quorumTable, rosterCheck, visibleHoldings } from "@/lib/arena";
import { getFormat, getLocale, getTranslations } from "@/i18n/server";
import { I18nProvider } from "@/i18n/provider";
import { LOCALE_INFO } from "@/i18n/locales";
import { moneyCurrency } from "@/lib/fx";
import { getStockInfos } from "@/lib/stocks";
import { Avatar } from "@/components/Avatar";
import { ClanBadge } from "@/components/ClanBadge";
import { ActionForm } from "@/components/ActionForm";
import { ArenaBoard } from "@/components/ArenaBoard";
import { FundCompositionTable, type FundOwnerLine } from "@/components/FundCompositionTable";
import { RaceChart } from "@/components/charts/RaceChart";
import { dissolveClan, leaveClan, leaveRoster, transferLeadership, unenrollClan } from "../actions";
import { RosterForm } from "../RosterForm";
import { CreateClanForm } from "../CreateClanForm";
import { JoinClanButton } from "../JoinClanButton";
import { radioUnread } from "@/lib/radio";
import { radioHref } from "@/lib/radio-rules";

const tone = (v: number) => (v > 0 ? "text-gain" : v < 0 ? "text-loss" : "text-ink");

/** Pagina del clan: membri, iscrizione alle Arene (rosa e quorum) e, in gara, la sala operativa del Fondo */
export default async function ClanPage(props: PageProps<"/clan/[id]">) {
  const user = await requireUser();
  const { id } = await props.params;
  const clan = await getClan(Number(id));
  if (!clan || clan.status === "rejected") notFound();
  const db = await getDb();
  const [ctx, t, tc, tr, f, locale] = await Promise.all([
    getGameContext(),
    getTranslations("clanPage"),
    getTranslations("clanCommon"),
    getTranslations("radio"),
    getFormat(),
    getLocale(),
  ]);
  const { fmtDateTimeRome, fmtPct } = f;
  const radioName = tr("name");
  const bold = (c: React.ReactNode) => <b>{c}</b>;
  const isMember = clan.members.some((m) => m.userId === user.id);
  const isLeader = clan.leaderId === user.id;
  const isMaster = user.role === "master";

  // Arene aperte (iscrizione, rosa, sala operativa) e Arene concluse a cui il clan ha partecipato (Albo d'oro del clan)
  const [played, open, myClanId, unread] = await Promise.all([
    db
      .select({ season: schema.seasons, excluded: schema.seasonClans.excluded })
      .from(schema.seasonClans)
      .innerJoin(schema.seasons, eq(schema.seasons.id, schema.seasonClans.seasonId))
      .where(and(eq(schema.seasonClans.clanId, clan.id), eq(schema.seasons.status, "finished")))
      .orderBy(desc(schema.seasons.id)),
    openArenas(db),
    getMyClanId(db, user.id),
    isMember ? radioUnread(db, user.id) : Promise.resolve([]),
  ]);
  // Radio del Clan: per i membri e per il Master
  const radioOpen = isMember || isMaster;
  const unreadIn = (seasonId: number) => unread.find((u) => u.seasonId === seasonId && u.clanId === clan!.id)?.n ?? 0;
  const blocks = await Promise.all(open.map((season) => arenaBlock(season)));
  const hall = await Promise.all(
    played.map(async ({ season, excluded }) => {
      const sessions = await getSessions(season.id);
      const end = sessions.reduce((m, x) => (x.endDate > m ? x.endDate : m), season.startDate);
      const standings = excluded ? [] : await getArenaStandings(season, sessions, end, null);
      return { season, excluded, standings, mine: standings.find((x) => x.clan.id === clan!.id) ?? null, winner: standings[0] ?? null };
    }),
  );
  const canJoin = !myClanId && !isMaster && clan.status === "approved" && clan.members.length < CLAN_MAX_MEMBERS;

  async function arenaBlock(season: Season) {
    const [sessions, clans] = await Promise.all([getSessions(season.id), getSeasonClans(season.id)]);
    const entry = clans.find((c) => c.clan.id === clan!.id) ?? null;
    const enrollOpen = arenaEnrollOpen(season, sessions, ctx.now);
    const others = clans.filter((c) => c.clan.id !== clan!.id && !c.excluded).map((c) => c.roster.length);
    const myClan = clanOfUser(clans, user.id);
    const started = sessions.some((s) => s.status !== "upcoming");
    const live = season.status === "active" ? await getLiveInfo(season.id) : null;
    const standings = started && entry && !entry.excluded ? await getArenaStandings(season, sessions, ctx.upTo, live) : [];
    const mine = standings.find((s) => s.clan.id === clan!.id) ?? null;
    // composizione del Fondo nella sessione da seguire: completa per il proprio clan (e il Master), parziale per gli altri, solo a sessione partita
    const focus = sessions.filter((s) => s.status !== "upcoming").sort((a, b) => b.number - a.number)[0] ?? null;
    const canSee = !!focus && (season.status === "finished" || sessionStarted(focus, ctx.today));
    const full = isMaster || myClan?.id === clan!.id;
    const rosterIds = entry ? entry.roster.map((m) => m.userId) : [];
    const [lines, holdings] = canSee && entry
      ? await Promise.all([
          getFundComposition(focus!.id, season.initialCapital, rosterIds),
          // chi possiede cosa: solo nel Fondo del proprio clan (e per il Master)
          full ? getFundHoldings(focus!.id, season.initialCapital, rosterIds) : Promise.resolve([]),
        ])
      : [[], []];
    const shown = full ? { shown: lines, hiddenWeight: 0, hiddenCount: 0 } : visibleHoldings(lines, season.arenaVisiblePct);
    // valori di oggi (anche foto provvisoria) di tutti i titoli: il «Peso oggi» si calcola sul Fondo intero, anche con i titoli nascosti
    const last = mine?.date && focus && mine.date >= focus.entryDate ? { date: mine.date, provisional: mine.provisional } : null;
    const [infos, allRows] = shown.shown.length
      ? await Promise.all([getStockInfos(shown.shown.map((l) => l.symbol)), fundRowsAt(season, focus!.entryDate, lines, last)])
      : [new Map(), []];
    const start = fundStartOf(lines);
    const cash = Math.max(0, start - lines.reduce((s, l) => s + l.invested, 0));
    const fundCash = cash >= 0.005 ? cash : 0;
    const composition = {
      rows: allRows.filter((r) => shown.shown.some((l) => l.symbol === r.symbol)),
      start,
      total: allRows.reduce((s, r) => s + r.value, fundCash),
      cash: full ? fundCash : 0,
      owners: (() => {
        const map = new Map<string, FundOwnerLine[]>();
        if (!full || start <= 0) return map;
        for (const l of lines) {
          const list = holdings
            .filter((h) => h.symbol === l.symbol)
            .map((h) => ({
              nickname: entry!.roster.find((m) => m.userId === h.userId)?.nickname ?? "?",
              weight: (100 * h.invested) / start,
              share: l.invested > 0 ? h.invested / l.invested : 0,
            }))
            .sort((a, b) => b.weight - a.weight || a.nickname.localeCompare(b.nickname));
          if (list.length) map.set(l.symbol, list);
        }
        return map;
      })(),
    };
    const deadline = arenaDeadline(season, sessions);
    return { season, sessions, clans, entry, enrollOpen, others, myClan, standings, mine, focus, canSee, full, shown, infos, composition, deadline };
  }

  return (
    <I18nProvider namespaces={["clanForm"]}>
    <div className="space-y-6">
      <Link href="/clan?elenco=1" className="font-display text-sm text-gold hover:underline">
        {tc("back")}
      </Link>
      <section className="panel flex flex-col items-center gap-4 p-5 text-center sm:flex-row sm:flex-wrap sm:gap-6 sm:p-8 sm:text-left">
        <ClanBadge logo={clan.logo} size={96} title={clan.name} className="sm:h-[120px] sm:w-[120px]" />
        <div className="w-full min-w-0 sm:w-auto sm:flex-1">
          <p className="kicker">{t("kicker", { dissolved: clan.status === "dissolved" ? t("dissolved") : "" })}</p>
          <h1 className="headline mt-1 break-words text-3xl leading-tight sm:text-4xl">{clan.name}</h1>
          {clan.motto && <p className="mt-1 text-base italic text-gold-bright sm:text-lg">«{clan.motto}»</p>}
          <p className="mt-2 text-sm text-muted">
            {tc("membersLine", { count: clan.members.length, max: CLAN_MAX_MEMBERS, leader: clan.members.find((m) => m.userId === clan.leaderId)?.nickname ?? "—" })}
          </p>
          {isMember && (
            <p className="mt-1 font-display text-sm text-gold">{t("yourRole", { role: isLeader ? tc("leaderTag") : t("roleMember") })}</p>
          )}
        </div>
        {canJoin && <JoinClanButton clanId={clan.id} name={clan.name} />}
      </section>

      <section className="panel" aria-label={t("membersAria")}>
        <div className="band">
          <h2>{t("members")}</h2>
        </div>
        <div className="p-4 sm:p-5">
          <ul className="mt-3 flex flex-wrap gap-3">
            {clan.members.map((m) => (
              <li key={`membro-${m.userId}`}>
                <Link href={`/giocatore/${encodeURIComponent(m.nickname)}`} className="flex items-center gap-2 border border-line bg-bg py-1 pl-1 pr-3 hover:border-gold/60">
                  <Avatar value={m.avatar} size={30} />
                  <span className="font-display text-ivory">{m.nickname}</span>
                  {m.userId === clan.leaderId && <span className="text-xs text-gold">{tc("leaderTag")}</span>}
                </Link>
              </li>
            ))}
          </ul>
          {isMember && clan.status !== "dissolved" && (
            <div className="mt-5 grid gap-4 border-t border-line pt-4 md:grid-cols-3">
              {(!isLeader || clan.members.length === 1) && (
                <ActionForm action={leaveClan} hidden={{ clanId: clan.id }} label={isLeader ? t("leaveDissolve") : t("leave")} className="btn-ghost" />
              )}
              {isLeader && clan.members.length > 1 && (
                <ActionForm action={transferLeadership} label={t("transfer")} className="btn-ghost">
                  <select name="userId" className="input" aria-label={t("newLeaderAria")} defaultValue="">
                    <option value="" disabled>
                      {t("pickMember")}
                    </option>
                    {clan.members
                      .filter((m) => m.userId !== user.id)
                      .map((m) => (
                        <option key={`leader-${m.userId}`} value={m.userId}>
                          {m.nickname}
                        </option>
                      ))}
                  </select>
                </ActionForm>
              )}
              {isLeader && (
                <details className="md:col-span-3" aria-label={t("editAria")}>
                  <summary className="cursor-pointer font-display text-sm text-gold hover:text-gold-bright">{t("edit")}</summary>
                  <div className="mt-3">
                    <CreateClanForm clan={{ id: clan.id, name: clan.name, motto: clan.motto, logo: clan.logo }} />
                  </div>
                </details>
              )}
              {isLeader && (
                <details>
                  <summary className="cursor-pointer text-sm text-muted hover:text-loss">{t("dissolve")}</summary>
                  <div className="mt-3">
                    <ActionForm action={dissolveClan} hidden={{ clanId: clan.id }} label={t("dissolve")} className="btn-danger" confirm={clan.name} />
                  </div>
                </details>
              )}
            </div>
          )}
          {isMember && (
            <p className="mt-3 text-xs text-muted">{t("rosterNote")}</p>
          )}
        </div>
      </section>

      <section className="panel" aria-label={t("hallAria")}>
        <div className="band">
          <h2>{t("hallTitle")}</h2>
        </div>
        <div className="p-4 sm:p-5">
          {hall.length === 0 ? (
            <p className="mt-2 text-muted">{t("hallNone")}</p>
          ) : (
            <>
              <p className="mt-1 text-sm text-muted">
                {t.rich("hallCount", {
                  played: hall.filter((h) => !h.excluded).length,
                  won: hall.filter((h) => h.winner?.clan.id === clan.id).length,
                  b: (c) => <b className="text-ivory">{c}</b>,
                  gold: (c) => <b className="text-gold-bright">{c}</b>,
                })}
              </p>
              <ul className="mt-3 space-y-2">
                {hall.map((h) => {
                  const won = h.winner?.clan.id === clan.id;
                  return (
                    <li key={`albo-${h.season.id}`} className={`rounded-xl border px-4 py-3 ${won ? "border-gold/60 bg-gold/10" : "border-line bg-bg/40"}`}>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        <Link href={`/classifiche?vista=arena&stagione=${h.season.id}`} className="min-w-44 flex-1 font-display font-semibold text-ivory hover:underline">
                          {h.season.name}
                        </Link>
                        {h.excluded ? (
                          <span className="text-sm text-muted">{t("excludedQuorum")}</span>
                        ) : won ? (
                          <span className="font-display text-sm font-bold text-gold-bright">{t("winner")}</span>
                        ) : (
                          <span className="text-sm text-muted">
                            {t("wonBy", {
                              name: h.winner?.clan.name ?? "—",
                              gap: h.mine && h.winner ? t("gap", { pts: f.fmtDecimal(Math.abs((h.mine.cumReturn - h.winner.cumReturn) * 100)) }) : "",
                            })}
                          </span>
                        )}
                        {h.mine && <span className={`num font-semibold ${tone(h.mine.cumReturn)}`}>{fmtPct(h.mine.cumReturn)}</span>}
                        {radioOpen && (
                          <Link href={radioHref(clan.id, h.season.id)} className="text-sm text-gold hover:underline">
                            {t("radioLink")}
                          </Link>
                        )}
                      </div>
                      {won && h.mine && (
                        <div className="mt-1 text-sm text-ink/90">
                          {t("top3", {
                            list: topThree(h.mine)
                              .map((x, i) => `${["🥇", "🥈", "🥉"][i]} ${h.mine!.roster.find((m) => m.userId === x.userId)?.nickname ?? "?"}`)
                              .join(" · "),
                          })}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </section>

      {blocks.map((b) => {
        const { season, entry } = b;
        const finished = season.status === "finished";
        const iPlay = !!entry?.roster.some((m) => m.userId === user.id);
        return (
          <section key={`arena-${season.id}`} className="panel space-y-5 p-4 sm:p-6" aria-label={t("arenaAria", { name: season.name })}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="kicker">{t("arenaKicker", { state: finished ? t("stateFinished") : season.status === "noquorum" ? t("stateNoQuorum") : "" })}</p>
                <h2 className="headline text-2xl">{season.name}</h2>
              </div>
              {b.deadline && b.enrollOpen && <span className="text-sm text-muted">{t("rosterUntil", { at: fmtDateTimeRome(b.deadline) })}</span>}
            </div>

            {entry && radioOpen && (season.status === "scheduled" || season.status === "noquorum") && (
              <p className="text-sm text-muted">{t("radioLater", { radio: radioName })}</p>
            )}
            {entry && radioOpen && season.status !== "scheduled" && season.status !== "noquorum" && (
              <Link href={radioHref(clan.id, season.id)} className="btn-primary inline-flex items-center gap-2 px-4 py-2 text-sm">
                📻 {radioName}
                {unreadIn(season.id) > 0 && <span className="rounded-full bg-loss px-2 text-xs font-bold text-white">{t("radioNew", { count: unreadIn(season.id) })}</span>}
              </Link>
            )}

            {/* iscrizione e rosa (fino alla scadenza del 1° portafoglio) */}
            {b.enrollOpen && (
              <div className="space-y-3">
                <p className="text-sm text-ink/90">
                  {entry
                    ? t.rich("enrolled", { name: clan.name, count: entry.roster.length, list: entry.roster.map((m) => m.nickname).join(", "), b: bold })
                    : t("notEnrolled")}{" "}
                  {t("enrolledClans", { list: b.clans.length ? b.clans.map((c) => `${c.clan.name} (${c.roster.length})`).join(", ") : t("enrolledNone") })}
                </p>
                <details className="rounded-lg border border-line bg-bg/40 p-3 text-sm">
                  <summary className="cursor-pointer font-display text-gold">{t("quorumHow")}</summary>
                  <p className="mt-2 text-ink/90">{t.rich("quorumText", { pct: f.fmtNumber(season.arenaQuorumPct), b: bold })}</p>
                  <ul className="mt-2 grid grid-cols-2 gap-x-6 sm:grid-cols-4">
                    {quorumTable(season.arenaQuorumPct).map((r) => (
                      <li key={`q-${r.from}`} className="num">
                        {r.from === r.to ? r.from : `${r.from}–${r.to}`} → <b className="text-ivory">{r.quorum}</b>
                      </li>
                    ))}
                  </ul>
                </details>
                {isLeader && clan.status === "approved" && (
                  <RosterForm
                    seasonId={season.id}
                    members={clan.members.map((m) => ({ userId: m.userId, nickname: m.nickname }))}
                    initial={entry ? entry.roster.map((m) => m.userId) : clan.members.map((m) => m.userId)}
                    others={b.others}
                    quorumPct={season.arenaQuorumPct}
                    enrolled={!!entry}
                  />
                )}
                {isLeader && entry && <ActionForm action={unenrollClan} hidden={{ seasonId: season.id }} label={t("unenroll")} className="btn-ghost text-xs" />}
                {!isLeader && iPlay && (
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-sm text-gain">{t("inRoster")}</span>
                    <ActionForm action={leaveRoster} hidden={{ seasonId: season.id }} label={t("leaveRoster")} className="btn-ghost px-3 py-1.5 text-xs" />
                  </div>
                )}
                {!isLeader && isMember && !iPlay && entry && <p className="text-sm text-muted">{t("notInRoster")}</p>}
                {entry && !rosterCheck(entry.roster.length, b.others, season.arenaQuorumPct).ok && (
                  <p className="text-sm text-loss">{t("underQuorum")}</p>
                )}
              </div>
            )}

            {entry?.excluded && <p className="text-loss">{t("excluded")}</p>}

            {/* sala operativa */}
            {b.standings.length > 0 && (
              <>
                <ArenaBoard standings={b.standings} myClanId={b.myClan?.id ?? null} finished={finished} currency={moneyCurrency(season)} provisionalNote />
                {b.standings[0]?.points.length > 1 && (
                  <RaceChart
                    players={b.standings.map((s) => ({ userId: s.clan.id, nickname: s.clan.name, points: s.points }))}
                    meId={b.myClan?.id ?? null}
                    initialSelected={b.standings.map((s) => s.clan.id)}
                  />
                )}
                {b.mine && (
                  <div>
                    <h3 className="font-display text-lg font-semibold text-ivory">{t("whoMoves", { fund: clanFundName(clan, locale) })}</h3>
                    <p className="mb-2 text-xs text-muted">{t("contribNote")}</p>
                    <div className="-mx-4 border-y border-line sm:mx-0 sm:border-x md:overflow-x-auto">
                      <table className="data-table table-cards md:min-w-[480px]" aria-label={t("contribAria")}>
                        <thead>
                          <tr>
                            <th className="text-left">{t("colPlayer")}</th>
                            <th className="text-right">{t("colReturn")}</th>
                            <th className="text-right">{t("colContribution")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[...b.mine.roster]
                            .sort((x, y) => y.contribution - x.contribution)
                            .map((m) => (
                              <tr key={`contrib-${m.userId}`}>
                                <td data-wide>
                                  <Link href={`/giocatore/${encodeURIComponent(m.nickname)}`} className="flex min-w-0 items-center gap-2 text-ivory hover:underline">
                                    <Avatar value={m.avatar} size={24} />
                                    <span className="min-w-0 truncate">{m.nickname}</span>
                                    {m.status === "penalty" && <span className="text-xs text-loss">{t("penalty")}</span>}
                                  </Link>
                                </td>
                                <td data-label={t("colReturn")} className={`num whitespace-nowrap text-right ${tone(m.ownReturn)}`}>{fmtPct(m.ownReturn)}</td>
                                <td data-label={t("colContribution")} className={`num whitespace-nowrap text-right font-semibold ${tone(m.contribution)}`}>
                                  {f.fmtPoints(m.contribution)}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                {b.canSee && b.focus && (
                  <div>
                    <h3 className="font-display text-lg font-semibold text-ivory">{t("composition", { n: b.focus.number })}</h3>
                    {!b.full && <p className="text-xs text-muted">{t("rivalNote", { pct: f.fmtNumber(season.arenaVisiblePct) })}</p>}
                    <div className="-mx-4 mt-2 border-y border-line sm:mx-0 sm:border-x md:overflow-x-auto">
                      <FundCompositionTable
                        rows={b.composition.rows}
                        infos={b.infos}
                        start={b.composition.start}
                        total={b.composition.total}
                        cash={b.composition.cash}
                        currency={moneyCurrency(season)}
                        showHolders={b.full}
                        owners={b.composition.owners}
                      />
                    </div>
                    {b.shown.hiddenCount > 0 && (
                      <p className="mt-2 text-sm text-muted">
                        {t("hidden", { count: b.shown.hiddenCount, pct: b.shown.hiddenWeight.toLocaleString(LOCALE_INFO[locale].intl, { maximumFractionDigits: 1 }) })}
                      </p>
                    )}
                    <p className="mt-2 text-xs text-muted">
                      {t("compNote", {
                        currency: season.fxEnabled ? t("currencyFx", { cur: moneyCurrency(season) === "EUR" ? t("euro") : t("dollars") }) : t("currencyLocal"),
                        owners: b.composition.owners.size > 0 ? t("ownersNote") : "",
                      })}
                    </p>
                  </div>
                )}
              </>
            )}
            {!b.enrollOpen && !b.standings.length && !entry?.excluded && (
              <p className="text-muted">{entry ? t("notStarted") : t("notPlaying")}</p>
            )}
          </section>
        );
      })}
    </div>
    </I18nProvider>
  );
}

