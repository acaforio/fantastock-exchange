import { FactorProfileCards } from "@/components/guide/FactorProfiles";
import { OpenOnHash } from "@/components/guide/OpenOnHash";
import Link from "@/components/Link";
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { getMarketSchedule } from "@/lib/settings";
import { LIVE_FROM } from "@/lib/schedule";
import { MAX_PLAYED_PER_SESSION } from "@/lib/cards-catalog";
import { countReadyCards } from "@/lib/cards";
import { getGameContext } from "@/lib/game-context";
import { approxDuration, moneyFmt } from "@/lib/format";
import { moneyCurrency } from "@/lib/fx";
import { CARD_TYPES } from "@/lib/cards-catalog";
import { Logo } from "@/components/Logo";
import { NavBar } from "@/components/NavBar";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { TickerTape } from "@/components/TickerTape";
import { SiteFooter } from "@/components/SiteFooter";
import { FundIcon } from "@/components/FundPanel";
import { Example, Illo, Pill, Section, Sub, Tip, pct } from "@/components/guide/GuideBits";
import { CardTiming, CardsGrid, OptionsBox, RewardsStrip, SpecialRules, SpikeBox, type GuideParams } from "@/components/guide/GuideRules";
import { GuideTabs } from "@/components/guide/GuideTabs";
import { getLocale, getTranslations } from "@/i18n/server";
import { I18nProvider } from "@/i18n/provider";
import { GuideChaptersEn, GuideIntroEn, TOC_EN } from "./GuideEn";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("guideTabs");
  return { title: t("titleGuide") };
}

// Valori di esempio della Guida generale (le regole vere di ogni stagione sono nel suo Regolamento, /guida/stagione/ID)
const DEFAULTS: GuideParams = {
  seasonDays: 252,
  numStocks: 8,
  maxChanges: 3,
  sessionDays: 21,
  rebalanceDays: 5,
  numSessions: 12,
  initialCapital: 100_000,
  missingPenaltyPct: 5,
  minMarketCap: 0,
  rewards: [1000, 720, 600, 480, 400, 320, 240, 160, 80, 40],
  rewardSharePct: 30,
  dailyReward: 50,
  enabledCards: ["jolly", "virus", "scudo", "paracadute", "mercato", "congelamento", "colpo", "robinhood", "airbag", "autostop"] as string[],
  parachuteDailyPct: 1,
  parachuteMaxPct: 5,
  spikeSigma: 3,
  spikeMinPct: 10,
  optionMarkupPct: 20,
  optionVolFloorPct: 10,
  optionNewStockVolPct: 60,
  optionRatePct: 0,
  fairTiming: false,
  cashMaxPct: 0,
  cashRatePct: 0,
  fxEnabled: false,
  baseCurrency: "USD",
  factorTeam: "off",
};

const TOC = [
  ["in-breve", "In 30 secondi"],
  ["stagione", "Stagione, sessioni e orari"],
  ["portafoglio", "Il portafoglio"],
  ["ribilanciamento", "Il ribilanciamento"],
  ["regole-speciali", "Regole speciali"],
  ["classifiche", "Classifiche e premi"],
  ["carte", "Le carte"],
  ["numeri", "Leggere i numeri"],
  ["sito", "Come si usa il sito"],
  ["arena", "Take Profit Arena"],
  ["faq", "Domande frequenti"],
] as const;

export default async function GuidePage() {
  const [user, schedule, locale, t] = await Promise.all([getCurrentUser(), getMarketSchedule(), getLocale(), getTranslations("guideTabs")]);
  // la Guida è scritta per intero in italiano (qui) e in inglese (GuideEn.tsx); le altre lingue vedono l'inglese
  const en = locale !== "it";
  // la Guida generale usa sempre i valori di esempio: i numeri veri sono nel Regolamento di ogni stagione
  const p = DEFAULTS;
  const fmtMoney = moneyFmt(moneyCurrency(p));
  const C = p.initialCapital;
  const rewards = p.rewards;
  const ctx = user ? await getGameContext() : null;
  const readyCards = user && ctx ? await countReadyCards(user.id, ctx.season?.id ?? null, ctx.sessions, ctx.now, ctx.extra, ctx.season?.fairTiming ?? false) : 0;

  // numeri degli esempi
  const stake = C * 0.25;
  const penaltyValue = C * (1 - p.missingPenaltyPct / 100);
  const sessionsShown = Math.min(p.numSessions, 3);

  return (
    <>
      {user ? (
        <>
          <NavBar user={user} readyCards={readyCards} />
          <TickerTape />
        </>
      ) : (
        <header className="border-b border-line bg-bg/90">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
            <Link href="/login" aria-label="Home">
              <Logo />
            </Link>
            <div className="flex gap-2">
              <LanguageSwitch />
              <Link href="/login" className="btn-ghost px-4 py-2 text-xs">
                {t("enter")}
              </Link>
              <Link href="/registrati" className="btn-primary px-4 py-2 text-xs">
                {t("signUp")}
              </Link>
            </div>
          </div>
        </header>
      )}

      <I18nProvider namespaces={["cardGuide"]}>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        {user && <GuideTabs user={user} current={null} />}
        {en ? (
          <GuideIntroEn p={p} loggedIn={!!user} schedule={schedule} />
        ) : (
        <>
        {/* ---------- Copertina ---------- */}
        <section className="panel relative overflow-hidden p-6 sm:p-10">
          <div className="grid items-center gap-8 md:grid-cols-[1.3fr_1fr]">
            <div>
              <p className="kicker">La guida del trader</p>
              <h1 className="headline mt-2 text-4xl sm:text-5xl">Benvenuto a FantaStock Exchange</h1>
              <p className="mt-4 text-lg text-ink/85">
                La Borsa tra amici dove si vincono gloria, prese in giro e <b className="text-gold-bright">soldi finti</b>. Nessuno rischia
                soldi veri: il capitale è virtuale, i prezzi delle azioni invece sono <b>veri</b>, presi dalle Borse di tutto il mondo.
              </p>
              <p className="mt-3 text-muted">Leggi i capitoli in ordine: ognuno aggiunge un pezzo. In 10 minuti sai tutto.</p>
            </div>
            <div className="relative mx-auto flex h-48 w-full max-w-xs items-center justify-center">
              <div className="absolute left-2 top-4 -rotate-6 rounded-2xl border border-gain/40 bg-gradient-to-b from-[#0f5c3e] to-[#08311f] p-4">
                <Illo src="/avatars/a-bull.svg" size={88} alt="Il Toro" />
                <div className="mt-1 text-center font-display text-xs uppercase tracking-widest text-gain">Toro ▲</div>
              </div>
              <div className="absolute bottom-2 right-2 rotate-6 rounded-2xl border border-loss/40 bg-gradient-to-b from-[#6b1d2e] to-[#350b15] p-4">
                <Illo src="/avatars/a-bear.svg" size={88} alt="L'Orso" />
                <div className="mt-1 text-center font-display text-xs uppercase tracking-widest text-loss">Orso ▼</div>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- La stagione in breve ---------- */}
        <section className="panel mt-8 border-gold/50 p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center">
              <Illo src="/guide/crown.svg" size={40} />
            </span>
            <div className="flex-1">
              <p className="kicker">Prima di cominciare</p>
              <h2 className="headline text-2xl sm:text-3xl">Le regole della stagione le sceglie il Master</h2>
            </div>
            <span className="border border-gold/50 bg-gold/10 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-gold-bright">Valori di esempio</span>
          </div>
          <p className="mt-4 text-[17px] text-ink/90">
            Questa è la <b>guida generale</b>: il gioco è sempre lo stesso, ma a ogni stagione il Master sceglie alcuni numeri e quali regole accendere. Qui gli
            esempi usano <b>valori di esempio</b>, che nel testo sono <Pill>evidenziati così</Pill>. Le regole e i numeri veri di ogni stagione sono nel suo{" "}
            <b>Regolamento</b>
            {user ? <>: lo apri dalle schede in cima alla pagina.</> : <>, che vedi dopo essere entrato.</>}
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                ["/guide/briefcase.svg", "Portafoglio", `${p.numStocks} azioni`, `Fino a ${p.maxChanges} cambi a ogni ribilanciamento.`],
                ["/guide/calendar.svg", "Sessioni", `${p.numSessions} × ${p.sessionDays} giorni di Borsa`, `${approxDuration(p.seasonDays)} in tutto.`],
                ["/guide/moneybag.svg", "Capitale iniziale", fmtMoney(C), "Dollari virtuali (o euro, con l'effetto cambio), uguali per tutti."],
                ["/guide/trophy.svg", "Premi", `1° ${fmtMoney(rewards[0])}`, p.dailyReward > 0 ? `Più ${fmtMoney(p.dailyReward)} al Toro del giorno.` : "Toro del giorno non attivo."],
                ["/guide/dice.svg", "Carte", `${CARD_TYPES.length} carte`, "Il Master sceglie quali attivare: le trovi nel capitolo 7."],
                ["/guide/scales.svg", "Regole speciali", "4 da accendere", "Il Master sceglie se accenderle: capitolo 5."],
              ] as const
            ).map(([icon, label, value, note]) => (
              <div key={label} className="flex gap-3 rounded-xl border border-line bg-bg/60 p-3">
                <Illo src={icon} size={32} />
                <div className="min-w-0">
                  <div className="font-mono font-semibold text-[10px] uppercase tracking-[0.1em] text-muted">{label}</div>
                  <div className="font-display font-semibold text-gold-bright">{value}</div>
                  <div className="text-xs text-muted">{note}</div>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm">
            <a href="#parametri" className="text-gold hover:underline">
              Tutti i parametri che il Master sceglie →
            </a>
          </p>
        </section>
        </>
        )}

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
          {/* ---------- Indice ---------- */}
          <nav className="lg:sticky lg:top-28 lg:self-start">
            <div className="panel p-4">
              <div className="mb-2 font-mono font-semibold text-[11px] uppercase tracking-[0.1em] text-gold">{t("toc")}</div>
              <ol className="flex flex-wrap gap-1.5 lg:flex-col lg:gap-0.5">
                {(en ? TOC_EN : TOC).map(([id, label], i) => (
                  <li key={id}>
                    <a href={`#${id}`} className="block rounded-md px-2 py-1 text-sm text-muted transition hover:bg-panel-2 hover:text-ink">
                      <span className="font-display text-gold/70">{String(i + 1).padStart(2, "0")}</span> {label}
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          </nav>

          <div className="space-y-8">
            {en ? (
              <GuideChaptersEn p={p} loggedIn={!!user} schedule={schedule} />
            ) : (
            <>
            {/* ---------- 1. In breve ---------- */}
            <Section id="in-breve" icon="/guide/rocket.svg" kicker="Capitolo 1" title="Il gioco in 30 secondi">
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  ["/guide/briefcase.svg", "1. Costruisci un portafoglio", `Scegli ${p.numStocks} azioni di qualsiasi Borsa e decidi quanto investire in ognuna. Hai ${fmtMoney(C)} virtuali.`],
                  ["/guide/chart.svg", "2. Le azioni si muovono davvero", "Ogni sera il gioco prende i prezzi di chiusura veri e calcola quanto vale il tuo portafoglio."],
                  ["/guide/trophy.svg", "3. Vinci le sessioni", `La stagione è divisa in sessioni da ${p.sessionDays} giorni di Borsa: i migliori di ogni sessione si prendono i premi.`],
                  ["/cards/jolly.svg", "4. Usa le carte", "A fine sessione si vincono carte speciali da giocare nella sessione dopo per ribaltare la classifica."],
                ].map(([icon, title, text]) => (
                  <div key={title} className="flex gap-3 rounded-xl border border-line bg-bg/50 p-4">
                    <Illo src={icon} size={40} />
                    <div>
                      <div className="font-display font-semibold text-ivory">{title}</div>
                      <div className="text-[15px] text-muted">{text}</div>
                    </div>
                  </div>
                ))}
              </div>
              <p>
                A fine stagione si incoronano <b className="text-gold-bright">due campioni</b>: chi ha vinto più premi e chi ha fatto crescere di più il
                capitale.
              </p>
            </Section>

            {/* ---------- 2. Stagione, sessioni e orari ---------- */}
            <Section id="stagione" icon="/guide/calendar.svg" kicker="Capitolo 2" title="Stagione, sessioni e orari">
              <p>
                Una <b>stagione</b> è una serie di <b>sessioni</b> una dopo l&apos;altra, come le giornate di un campionato. Ogni sessione dura{" "}
                <Pill>{p.sessionDays} giorni di Borsa</Pill> ({approxDuration(p.sessionDays)}). Negli{" "}
                <b>ultimi {p.rebalanceDays} giorni</b> di ogni sessione si prepara il portafoglio della sessione dopo (il <b>ribilanciamento</b>, capitolo 4).
              </p>
              <Sub>Più stagioni insieme e iscrizione</Sub>
              <p>
                Il Master può aprire <b>più stagioni in parallelo</b>, anche con regole diverse. Ognuna è una gara a sé: portafogli, carte, classifiche e premi
                non si mescolano mai. Ogni stagione ha il suo <b>Regolamento</b> con i numeri scelti dal Master (in cima a questa Guida, una scheda per stagione).
                In Dashboard, nel riquadro <b>«Stagioni attive»</b>, apri una stagione con «＋» per vederne le regole e premi{" "}
                <Pill>Partecipa</Pill> su quelle che vuoi (oppure su nessuna): alla domanda «Sicuro di partecipare?» rispondi «Sì» e vai subito al portafoglio di
                quella stagione, oppure «Ancora no...» e non succede nulla. Da iscritto, senza portafoglio alla scadenza parti con la penalità; finché la
                gara non è partita puoi premere <b>«Ritirati»</b>. Chi si iscrive a gara già partita entra dalla sessione successiva, con il capitale iniziale. In cima a{" "}
                <b>Portafoglio, Carte e Classifiche</b> ci sono le <b>schede delle stagioni</b>, con il tuo stato in ognuna (scadenza, carte da giocare): quella
                evidenziata è la stagione su cui stai lavorando, e un tocco la cambia per tutte le pagine.
              </p>

              {/* linea del tempo illustrata */}
              <div className="overflow-x-auto rounded-xl border border-line bg-bg/60 p-4">
                <div className="flex min-w-[560px] items-stretch gap-1.5 text-center text-xs">
                  <div className="flex w-24 shrink-0 flex-col justify-center rounded-lg border border-gold/50 bg-gold/15 p-2">
                    <div className="font-display font-semibold text-gold-bright">Pre-stagione</div>
                    <div className="text-muted">scegli il 1° portafoglio</div>
                  </div>
                  {Array.from({ length: sessionsShown }, (_, i) => (
                    <div key={i} className="flex flex-1 flex-col overflow-hidden rounded-lg border border-line">
                      <div className="bg-panel-2 py-1 font-display font-semibold text-ivory">Sessione {i + 1}</div>
                      <div className="flex flex-1">
                        <div className="flex flex-1 items-center justify-center bg-gain/10 px-1 py-3 text-gain" style={{ flexGrow: p.sessionDays - p.rebalanceDays }}>
                          in gara 📈
                        </div>
                        {i < p.numSessions - 1 && (
                          <div className="flex items-center justify-center bg-gold/15 px-1 py-3 text-gold-bright" style={{ flexGrow: p.rebalanceDays }}>
                            ribilancia
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  {p.numSessions > sessionsShown && (
                    <div className="flex w-14 shrink-0 items-center justify-center rounded-lg border border-line text-lg text-muted">…</div>
                  )}
                  <div className="flex w-20 shrink-0 flex-col items-center justify-center rounded-lg border border-gold/50 bg-gold/10 p-2">
                    <Illo src="/guide/trophy.svg" size={28} />
                    <div className="font-display font-semibold text-gold-bright">Finale</div>
                  </div>
                </div>
              </div>

              <Sub>Quando si compra</Sub>
              <p>
                Il portafoglio va <b>registrato entro la scadenza</b>: la chiusura di Wall Street dell&apos;ultimo giorno della sessione, cioè le{" "}
                <Pill tone="cyan">22:00 italiane</Pill> (le 21:00 in un paio di settimane all&apos;anno, quando i cambi d&apos;ora di Europa e USA non coincidono).
                Il tabellone in dashboard ti mostra il conto alla rovescia.
              </p>
              <p>
                Le azioni si comprano al <b>prezzo di chiusura</b> di quel giorno e restano ferme per tutta la sessione (&quot;compra e tieni&quot;). A fine
                sessione si &quot;vende&quot; tutto alla chiusura dell&apos;ultimo giorno e, nello stesso istante, si compra il portafoglio della sessione dopo.
              </p>
              <Example title="Il capitale passa di sessione in sessione">
                Chiudi la sessione 1 a {fmtMoney(C * 1.05)} (<Pill tone="gain">+5%</Pill>)? La sessione 2 la giochi con {fmtMoney(C * 1.05)}. Guadagni e perdite si
                accumulano per tutta la stagione.
              </Example>

              <Sub>Quando si vedono i risultati</Sub>
              <ul className="space-y-2">
                <li>
                  🌙 I <b>risultati ufficiali</b> arrivano ogni sera dopo la chiusura di Wall Street (dalle <Pill tone="cyan">{schedule.officialTime}</Pill>) e
                  vengono ricontrollati il giorno dopo{schedule.checkTimes.length ? ` (alle ${schedule.checkTimes.join(" e alle ")})` : ""}, nel caso Yahoo
                  pubblichi qualche prezzo in ritardo.
                </li>
                <li>
                  📸 Durante la giornata, <b>ogni 15 minuti</b> dalle {LIVE_FROM}, portafogli e classifiche si aggiornano con i <b>prezzi live</b> (etichetta
                  “📸 Provvisoria”). Premi, Toro del giorno e carte contano solo sui valori ufficiali della sera.
                </li>
                <li>
                  ⏸ Nella foto provvisoria un titolo la cui Borsa oggi <b>non ha ancora aperto</b> (es. Wall Street prima delle 15:30) o è <b>chiusa per festa</b> ha il prezzo
                  fermo all&apos;ultima chiusura: i suoi 1D, SSTD e FXSTD sono <b>in grigio con ⏸</b> (il significato del simbolo è scritto sotto la tabella dei titoli). Con la prima foto dopo
                  l&apos;apertura tornano validi come gli altri.
                </li>
                <li>
                  🗽 Contano solo i <b>giorni in cui la Borsa di New York è aperta</b>: weekend e festività americane non esistono nel gioco. Se New York è
                  aperta ma la Borsa di un tuo titolo estero è chiusa, quel titolo sta fermo (0%).
                </li>
                <li>🔒 I portafogli degli altri restano <b>segreti</b> finché la sessione non parte; dopo li vedi dalla loro pagina giocatore.</li>
              </ul>
            </Section>

            {/* ---------- 3. Portafoglio ---------- */}
            <Section id="portafoglio" icon="/guide/briefcase.svg" kicker="Capitolo 3" title="Il tuo portafoglio">
              <ul className="space-y-2">
                <li>
                  🧾 Esattamente <Pill>{p.numStocks} azioni</Pill>, né una di più né una di meno.
                </li>
                <li>
                  ⚖️ Per ognuna scegli il <b>peso</b> in percentuale: minimo <b>1%</b>, e il totale deve fare <b>100%</b> (se il Master ammette la liquidità,
                  anche meno: il resto è liquidità, capitolo 5).
                </li>
                <li>
                  🌍 Solo <b>azioni</b> (niente ETF, fondi od obbligazioni), ma di <b>qualsiasi Borsa</b>: Milano, New York, Tokyo, Parigi…
                </li>
                <li>
                  💵 Parti con <Pill tone="gain">{fmtMoney(C)}</Pill> virtuali. Le azioni si comprano anche &quot;a pezzetti&quot;, quindi i pesi sono rispettati
                  al centesimo.
                </li>
                <li>🏷️ Dai un <b>nome</b> al tuo portafoglio: è quello che gli altri vedranno in classifica.</li>
              </ul>
              <Example>
                Metti Apple al <b>25%</b>: investi {fmtMoney(stake)}. Se Apple sale del <Pill tone="gain">+10%</Pill>, quella parte vale {fmtMoney(stake * 1.1)}{" "}
                e il tuo portafoglio guadagna {fmtMoney(stake * 0.1)}, cioè il <b>+2,5%</b> in tutto.
              </Example>
              <Tip icon="/guide/globe.svg">
                Per i titoli esteri conta la variazione del prezzo <b>nella loro valuta</b> (euro, yen…): il cambio non conta. Se Ferrari sale del 3% a Milano, per il
                gioco ha fatto +3%, punto. Fa eccezione la stagione in cui il Master accende l&apos;
                <a href="#effetto-cambio" className="text-gold hover:underline">
                  effetto cambio
                </a>
                .
              </Tip>
            </Section>

            {/* ---------- 4. Ribilanciamento ---------- */}
            <Section id="ribilanciamento" icon="/guide/cycle.svg" kicker="Capitolo 4" title="Il ribilanciamento">
              <p>
                Negli ultimi <b>{p.rebalanceDays} giorni</b> di ogni sessione prepari il portafoglio della sessione dopo. Puoi cambiarlo e registrarlo quante
                volte vuoi: <b>vale l&apos;ultima versione registrata</b> prima della scadenza. Quello che fai non tocca la sessione in corso.
              </p>
              <ul className="space-y-2">
                <li>
                  🔁 Puoi sostituire al massimo <Pill>{p.maxChanges} azioni</Pill> rispetto al portafoglio in gara; i pesi invece li cambi tutti come vuoi.
                </li>
                <li>
                  🍀 Eccezione: un&apos;azione con il <b>Colpo di K.</b> (ha fatto uno scatto, capitolo 7, se la carta è attiva) deve restare, con un peso non
                  inferiore a quello attuale. L&apos;editor la segna con il lucchetto 🔒.
                </li>
              </ul>
              <Example>
                In gara hai <b>Apple, Ferrari, Eni, Toyota</b>. Per la prossima sessione registri <b>Apple, Ferrari, Eni, Nvidia</b> con pesi diversi: è{" "}
                <Pill>1 cambio</Pill> (Toyota → Nvidia). L&apos;editor segna ogni azione nuova, così sai sempre quanti cambi hai usato.
              </Example>

              <Sub>Se ti dimentichi</Sub>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-loss/40 bg-loss/5 p-4">
                  <div className="font-display font-semibold text-loss">Prima sessione</div>
                  <p className="mt-1 text-[15px]">
                    Niente portafoglio = <b>penalità</b>: perdi il <Pill tone="loss">{p.missingPenaltyPct}%</Pill> del capitale ({fmtMoney(C)} →{" "}
                    {fmtMoney(penaltyValue)}), finisci in fondo alla classifica e niente premi.
                  </p>
                </div>
                <div className="rounded-xl border border-gain/40 bg-gain/5 p-4">
                  <div className="font-display font-semibold text-gain">Dalla seconda in poi</div>
                  <p className="mt-1 text-[15px]">
                    Nessun dramma: il gioco <b>copia il tuo portafoglio</b> (stesse azioni, stessi pesi) e lo ricompra ai nuovi prezzi.
                  </p>
                </div>
              </div>
              <Tip icon="/guide/handshake.svg">
                Ti iscrivi a stagione iniziata? Entri dalla <b>sessione successiva</b> con il capitale iniziale, senza penalità.
              </Tip>
            </Section>

            {/* ---------- 5. Regole speciali ---------- */}
            <Section id="regole-speciali" icon="/guide/scales.svg" kicker="Capitolo 5" title="Le regole speciali della stagione">
              <p>
                Quattro regole il Master le può accendere o spegnere a ogni stagione: qui sono spiegate tutte, con valori di esempio. Quali valgono in una stagione
                lo trovi nel suo <b>Regolamento</b>.
              </p>

              <SpecialRules p={p} mode="general" />

              <Sub>I parametri che il Master sceglie</Sub>
              <div id="parametri" className="grid scroll-mt-28 gap-3 sm:grid-cols-2">
                {(
                  [
                    ["Inizio e durata", "data d'inizio, giorni di Borsa della stagione e di ogni sessione (minimo 2 sessioni da 2 giorni)"],
                    ["Ribilanciamento", `quanti giorni prima della fine di ogni sessione (es. ${p.rebalanceDays})`],
                    ["Azioni per portafoglio", `quante (es. ${p.numStocks}) e quanti cambi a ogni ribilanciamento (es. ${p.maxChanges})`],
                    ["Capitale iniziale", `uguale per tutti (es. ${fmtMoney(C)})`],
                    ["Penalità 1ª sessione", `per chi non consegna (es. −${pct(p.missingPenaltyPct)}%)`],
                    ["Premi di posizione", `la tabella e la quota di premiati (es. il ${pct(p.rewardSharePct)}%)`],
                    ["Toro del giorno", `il premio di ogni giornata (es. ${fmtMoney(p.dailyReward)}), o spento`],
                    ["Carte", `quali delle ${CARD_TYPES.length} attivare, con i valori di Paracadute, scatti e opzioni`],
                    ["Regole speciali", "Prezzi senza vantaggio, Liquidità remunerata, Effetto cambio (valuta base), Capitalizzazione minima"],
                    ["Benchmark", "i portafogli di confronto (indici, ETF, grandi investitori)"],
                    ["Factor Team", "dieci portafogli fuori gara, uno per strategia: spento, Buy & hold o Ribilancia"],
                    ["Modalità", "stagione classica o Take Profit Arena (a clan, capitolo 10)"],
                    ["Stagione di prova", "per provare il gioco: resta nell'Albo d'oro con l'etichetta «prova»"],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label} className="rounded-lg border border-line bg-bg/60 px-3 py-2">
                    <div className="font-mono font-semibold text-[10px] uppercase tracking-[0.1em] text-muted">{label}</div>
                    <div className="text-[15px] text-ink/90">{value}</div>
                  </div>
                ))}
              </div>
              <Sub>Chi organizza le stagioni e fino a quando si cambiano</Sub>
              <p id="organizzatori" className="scroll-mt-28">
                Le stagioni le apre il <b>Master</b> oppure un giocatore <b>⭐ Privilege</b>: ogni giocatore nasce Privilege e il Master può togliere (e ridare) questo stato.
                Il Privilege apre le sue stagioni, di ogni tipo, dalla pagina <b>Organizza</b> (la trovi nel Profilo e nella Dashboard; al massimo 2 aperte insieme) e
                continua a giocare come tutti; le funzioni di amministrazione del gioco restano al Master, che può anche modificare o eliminare le stagioni dei giocatori.
                Lo stato di ognuno (Ordinary o Privilege) è scritto nel suo Profilo.
              </p>
              <p>
                I parametri di una stagione si possono <b>cambiare fino alla scadenza del 1° portafoglio</b> (per esempio date e durata): chi partecipa riceve un messaggio e il
                Regolamento si aggiorna. Iscrizioni, rose dei clan e portafogli già registrati restano; solo se il tuo portafoglio non rispetta più le regole nuove (per
                esempio cambia il numero di azioni) viene annullato e ricevi un messaggio per rifarlo in tempo. Dopo la scadenza i parametri non cambiano più.
              </p>
            </Section>

            {/* ---------- 6. Classifiche e premi ---------- */}
            <Section id="classifiche" icon="/guide/trophy.svg" kicker="Capitolo 6" title="Classifiche e premi">
              <p>
                In ogni sessione vince chi ha la <b>performance % più alta</b> (non chi ha più soldi: conta la bravura, non il capitale accumulato). I premi
                sono soldi virtuali, separati dal portafoglio, e sono di due tipi.
              </p>
              <Sub>1. Premi di posizione (a fine sessione)</Sub>
              <p>
                Una tabella &quot;stile Formula 1&quot;: vincere vale tanto, ma anche chi arriva tra i primi porta a casa qualcosa. Viene premiato il{" "}
                <Pill>{p.rewardSharePct.toLocaleString("it-IT")}% dei giocatori</Pill> in gara (almeno 3, al massimo {rewards.length}); tabella e quota le sceglie il Master.
              </p>
              <RewardsStrip p={p} />
              <Sub>2. 🐂 Toro del giorno (ogni giorno)</Sub>
              <p>
                Ogni giorno di gara chi fa il <b>miglior risultato della giornata</b> si prende <Pill tone="gain">{fmtMoney(p.dailyReward)}</Pill> interi (il Master
                può anche spegnerlo). Anche chi è lontano dal podio può farsi notare. A pari merito ognuno prende il premio intero.
              </p>
              <Sub>I due campioni della stagione</Sub>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex gap-3 rounded-xl border border-gold/40 bg-gold/5 p-4">
                  <Illo src="/guide/medal.svg" size={40} />
                  <div>
                    <div className="font-display font-semibold text-gold-bright">Campione Reward</div>
                    <div className="text-[15px] text-muted">Chi a fine stagione ha messo insieme più premi (posizione + Toro del giorno).</div>
                  </div>
                </div>
                <div className="flex gap-3 rounded-xl border border-gain/40 bg-gain/5 p-4">
                  <Illo src="/guide/chart.svg" size={40} />
                  <div>
                    <div className="font-display font-semibold text-gain">Campione Performance</div>
                    <div className="text-[15px] text-muted">Chi ha fatto crescere di più il capitale dall&apos;inizio alla fine della stagione.</div>
                  </div>
                </div>
              </div>
              <p className="text-[15px] text-muted">
                Le classifiche, i benchmark (i portafogli di confronto) e il Fondo della stagione sono spiegati nel capitolo 8, «Leggere i numeri».
              </p>
            </Section>

            {/* ---------- 7. Carte ---------- */}
            <Section id="carte" icon="/guide/dice.svg" kicker="Capitolo 7" title="Le carte">
              <p>
                Le carte servono a ribaltare la classifica. La regola d&apos;oro è quella dei videogiochi di corsa: <b>le armi a chi insegue, la difesa a chi è in
                testa</b>. Il Master sceglie quali attivare in ogni stagione (le trovi nel Regolamento). Le tue sono nella pagina <b>Carte</b>, dove ognuna ha anche la
                sua spiegazione con un esempio sui numeri della stagione.
              </p>
              <Sub>Le regole di tutte le carte</Sub>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>
                  Si vincono <b>a fine sessione</b> (in base alla classifica) e si usano <b>solo nella sessione successiva</b>: se non le usi, scadono.
                </li>
                <li>
                  Ogni carta va a <b>un solo giocatore</b>; al massimo <b>2 carte in mano</b> (se ne vinci di più, la carta passa al giocatore dopo).
                </li>
                <li>
                  Al massimo <b>{MAX_PLAYED_PER_SESSION} carte usate in ogni sessione</b>, qualunque sia il numero di carte che hai (Scudo e Colpo di K. sono
                  automatici e non contano): se hai 3 carte e ne usi 2, la terza scade.
                </li>
                <li>
                  Gli attacchi (Virus, Congelamento) colpiscono solo <b>chi ti sta davanti</b> nella classifica della sessione, e ognuno ne subisce al massimo{" "}
                  <b>uno andato a segno</b> a sessione.
                </li>
              </ul>
              <CardTiming p={p} mode="general" />

              <Sub>Le carte una per una</Sub>
              <CardsGrid p={p} />
              <SpikeBox p={p} mode="general" />
              <OptionsBox p={p} mode="general" />
              <p className="text-[15px] text-muted">
                Nel portafoglio ogni azione toccata da una carta mostra la sua icona (🃏 🪂 🧊 🔧 🏹 🍀) e, in piccolo, la variazione vera del titolo. Tutte le
                mosse finiscono nelle notizie.
              </p>
            </Section>

            {/* ---------- 8. Leggere i numeri ---------- */}
            <Section id="numeri" icon="/guide/chart.svg" kicker="Capitolo 8" title="Leggere i numeri">
              <Sub>Le colonne del portafoglio</Sub>
              <ul className="space-y-2">
                <li>
                  <b>1D</b>: la variazione del titolo dall&apos;ultima chiusura (il primo giorno: dal prezzo d&apos;acquisto).
                </li>
                <li>
                  <b>SSTD</b>: la variazione dall&apos;inizio della sessione. Nel portafoglio conta anche le carte (in piccolo vedi la variazione vera del
                  titolo).
                </li>
                <li>
                  <b>FXSTD</b> (solo con l&apos;effetto cambio): la parte della variazione dovuta al cambio dall&apos;acquisto (già compresa in 1D e SSTD). Sotto i
                  prezzi, in piccolo, il cambio d&apos;acquisto e quello di oggi.
                </li>
                <li>✎ Un prezzo corretto dal Master (Yahoo sbagliava o non l&apos;aveva) ha questo segno, e la correzione è annunciata nelle notizie.</li>
              </ul>

              <Sub>La contabilità nelle Classifiche</Sub>
              <p>
                Per ogni giocatore trovi la performance <b>senza carte</b>, l&apos;effetto delle carte, la performance finale, i premi di posizione e quelli del
                Toro del giorno, sessione per sessione e per tutta la stagione.
              </p>

              <Sub>Il Registro dei ribilanciamenti</Sub>
              <p>
                Sotto il portafoglio, a ogni nuova sessione (e quando usi il Mercato di riparazione) mostra le azioni scartate, quelle nuove e i pesi cambiati,
                con il <b>contributo</b> della parte che esce alla performance di stagione, in %. Per gli altri giocatori compare solo a sessione partita.
              </p>
              <Example>
                Capitale {fmtMoney(100_000)}, Apple al 30% guadagna {fmtMoney(3_000)} nella sessione 1. Nella sessione 2 la porti al 20%: esce un terzo, quindi il
                contributo della parte uscente è <b>+1,00%</b> ({fmtMoney(1_000)} su {fmtMoney(100_000)}). Gli altri {fmtMoney(2_000)} restano «accumulati» su
                Apple per i ribilanciamenti successivi.
              </Example>

              <Sub>Il Report sessione per sessione</Sub>
              <p>
                Nella pagina di ogni giocatore, sotto il Registro, c&apos;è il <b>report di tutte le sue sessioni</b>: per ogni titolo prezzo d&apos;acquisto e ultimo
                prezzo, variazione (con l&apos;effetto cambio, se la stagione lo prevede), guadagno e <b>contributo</b> al risultato della sessione, più il giorno per
                giorno. I valori sono <b>con le carte</b>, come la colonna SSTD: la somma dei contributi è il rendimento della sessione. In alto il risultato da inizio
                stagione, che è il prodotto dei rendimenti delle sessioni. Per gli altri giocatori valgono le stesse regole del Registro (solo sessioni partite;
                nell&apos;Arena solo i compagni di clan).
              </p>

              <Sub>📊 I benchmark: hai battuto i grandi?</Sub>
              <p>
                Il Master può mettere in confronto alcuni <b>benchmark</b>: un indice (es. l&apos;S&amp;P 500), un ETF, le azioni preferite di grandi investitori
                come Warren Buffett (dal modulo 13F depositato alla SEC) o un portafoglio scelto da lui. Li riconosci dalla cornice tratteggiata e dal nome in
                corsivo; nei grafici sono linee avorio tratteggiate, nascoste all&apos;inizio (pulsante «Benchmark»). Sono <b>fuori gara</b>: niente premi, niente
                carte, non tolgono posizioni a nessuno. Si comprano con la 1ª sessione e restano fermi fino a fine stagione.
              </p>

              <div id="factor-team" className="scroll-mt-28 space-y-4">
                <Sub>🧭 Il Factor Team: dieci strategie, dieci caratteri</Sub>
                <p>
                  Chi organizza la stagione può accendere il <b>Factor Team</b>: dieci portafogli fuori gara, uno per strategia, con lo stesso numero di azioni dei
                  giocatori. Scelgono i titoli da soli, con una regola fissa. In modalità <b>Buy &amp; hold</b> comprano con la 1ª sessione e restano fermi; in
                  modalità <b>Ribilancia</b> a ogni scadenza vendono e ricomprano, alle stesse chiusure dei giocatori. Decidono la notte prima, quindi senza sapere
                  nulla più di te.
                </p>
                <p>
                  In classifica compaiono con il pulsante «Factor Team». I loro portafogli si vedono dopo l&apos;acquisto di ogni sessione, con chi entra, chi esce e
                  perché. Se i dati di mercato mancano alla partenza, il fattore entra alla scadenza successiva con il capitale iniziale, e una nota lo dice. Tocca
                  un nome per conoscerlo.
                </p>
                <OpenOnHash />
                <FactorProfileCards locale="it" />
              </div>

              <Sub>
                <FundIcon size={22} /> Il Fondo della stagione: tutti noi insieme
              </Sub>
              <p>
                Il <b>Fondo</b> mette insieme i portafogli di tutti i giocatori in gara, ognuno con il suo capitale, senza carte: è come se il gruppo avesse un
                unico grande fondo. È fuori gara e conta solo la performance; lo trovi in un riquadro dorato nelle Classifiche e nell&apos;Albo d&apos;oro.
              </p>
              <Example>
                Anna ha {fmtMoney(100_000)} con Apple 50% ed Eni 50%, Bruno {fmtMoney(100_000)} tutto su Apple. Il Fondo vale {fmtMoney(200_000)}: Apple 75%, Eni
                25%. Se Apple fa +10% ed Eni −4%, Anna fa +3%, Bruno +10% e il Fondo +6,5%.
              </Example>
            </Section>

            {/* ---------- 9. Uso del sito ---------- */}
            <Section id="sito" icon="/guide/phone.svg" kicker="Capitolo 9" title="Come si usa il sito">
              <div className="rounded-xl border border-line bg-bg/60 p-5">
                <div className="mb-3 font-display text-sm font-semibold uppercase tracking-widest text-gold">Il tuo primo portafoglio in 5 mosse</div>
                <ol className="space-y-2">
                  {[
                    "Apri “Portafoglio” dal menu (o il pulsante dorato in dashboard).",
                    "Nella casella di ricerca scrivi un nome, per esempio “Ferrari”, e tocca il titolo che ti interessa. Ripeti finché hai tutte le azioni.",
                    "Regola i pesi con i cursori, oppure premi “Pesi uguali” per dividere in parti uguali.",
                    "Scrivi un nome per il portafoglio.",
                    "Premi “Registra il portafoglio”: quando compare “✓ Registrato” sei in gara. Puoi cambiarlo fino alla scadenza.",
                  ].map((s, i) => (
                    <li key={i} className="flex gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gold font-display text-sm font-bold text-bg">{i + 1}</span>
                      <span>{s}</span>
                    </li>
                  ))}
                </ol>
              </div>
              <p>Le pagine del menu:</p>
              <div className="grid gap-3 md:grid-cols-2">
                {[
                  ["/avatars/a-bull.svg", "Dashboard", "Il tabellone con i conti alla rovescia, il podio live, la tua posizione, il riepilogo del portafoglio, le tue carte e le notizie."],
                  ["/guide/briefcase.svg", "Portafoglio", "Costruisci e registri il portafoglio; vedi quello in gara con grafico e performance di ogni titolo, e il registro dei tuoi ribilanciamenti."],
                  ["/guide/trophy.svg", "Classifiche", "La sessione (podio, grafico della gara), la stagione per premi e per performance, e la classifica delle azioni."],
                  ["/guide/medal.svg", "Albo d'oro", "Le stagioni concluse con i campioni (e, per le Arene, il clan vincitore e il vincitore della classifica individuale); nella scheda «Players» le statistiche di carriera di ogni giocatore: titoli, vittorie, podi, rendimento e rischio."],
                  ["/avatars/a-wolf.svg", "Pagina di un giocatore", "Tocca un nickname: portafoglio (dal 1° giorno di gara), grafico della stagione, storico e statistiche di carriera. Se gioca in più stagioni, in alto scegli quale vedere: ogni riquadro dice di quale stagione si tratta."],
                  ["/clan/w01.svg", "Clan", "I clan della Take Profit Arena: crei il tuo (nasce subito, senza approvazione) o entri in uno esistente; il Leader cambia nome, motto e stemma, iscrive il clan alle Arene e sceglie la rosa."],
                  ["/cards/jolly.svg", "Carte", "Le tue carte, con la spiegazione e un esempio per ognuna. Prima di confermare vedi i giorni coperti; Scudo e Colpo di K. funzionano da soli."],
                  ["/guide/bell.svg", "Messaggi", "La campanella in alto, col numero dei messaggi da leggere: nuove stagioni, promemoria il giorno della scadenza del portafoglio, portafoglio copiato o penalità, carte vinte, attacchi subiti o parati, notizie del tuo clan."],
                  ["/guide/key.svg", "Profilo", "Cambi avatar (anche con una tua foto), password, domanda segreta e lingua."],
                  ["/guide/bulb.svg", "About", "In fondo a ogni pagina: chi ha creato il gioco, la versione del sito e le novità di ogni versione."],
                  ["/guide/search.svg", "Pagine dei giocatori", "Clicca un nome in qualsiasi classifica: statistiche, trofei, storico e, a sessione partita, il suo portafoglio."],
                ].map(([icon, title, text]) => (
                  <div key={title} className="flex gap-3 rounded-xl border border-line bg-bg/50 p-4">
                    <Illo src={icon} size={40} />
                    <div>
                      <div className="font-display font-semibold text-ivory">{title}</div>
                      <div className="text-[15px] text-muted">{text}</div>
                    </div>
                  </div>
                ))}
              </div>
              <Tip icon="/guide/crown.svg">
                Il <b>Master</b> (il primo iscritto) organizza il gioco: apre le stagioni, ne decide le regole e aiuta chi ha problemi con l&apos;account. Non gioca:
                niente portafoglio, carte o classifica.
              </Tip>
            </Section>

            {/* ---------- 10. Take Profit Arena ---------- */}
            <Section id="arena" icon="/clan/w01.svg" kicker="Capitolo 10" title="La Take Profit Arena: si gioca in clan">
              <p>
                La <b>Take Profit Arena</b> è una modalità di stagione scelta dal Master. Non gareggiano i singoli ma i <b>clan</b>: ogni giocatore della rosa gioca la sua
                partita con le regole di sempre (portafoglio, ribilanciamenti, prezzi), e il <b>Fondo del Clan</b> (es. «Fondo Lupi») è la somma dei portafogli della
                rosa, penalità comprese. Contano <b>solo le performance</b>: niente premi, niente Toro del giorno, niente carte. <b>Vince solo il clan</b> col Fondo
                migliore a fine stagione: non ci sono 2° e 3° posto. Con il clan vincitore vanno nell&apos;Albo d&apos;oro i suoi <b>Top 3 Contributors</b>, i giocatori che
                hanno portato più punti al Fondo.
              </p>
              <p>
                C&apos;è anche una <b>classifica individuale</b> di tutti i giocatori in gara, ognuno col suo clan (Classifiche → «Giocatori»), con le stesse regole: conta
                solo la performance del proprio portafoglio, si aggiorna durante la gara anche con la foto dei prezzi provvisori, e <b>vince solo il primo</b> (niente 2° né
                3° posto). A parità di rendimento conta il contributo al Fondo; chi è in penalità va in fondo. Il vincitore va nell&apos;Albo d&apos;oro come{" "}
                <b>Campione dell&apos;Arena</b>. Sotto la classifica trovi la <b>gara della sessione</b> (rendimento di sessione, ultimo giorno e valore di ognuno),
                i rendimenti <b>sessione per sessione</b> e il <b>grafico dei portafogli giorno per giorno</b>, tutti da 0% a inizio stagione.
              </p>
              <p className="text-[15px] text-muted">
                Qui le regole di tutte le Arene, con le quote proposte. Le quote vere di un&apos;Arena (quorum, parte visibile del Fondo avversario), la scadenza per
                iscrivere il clan e i clan già iscritti sono nel <b className="text-ink">Regolamento</b> di quell&apos;Arena.
              </p>
              <Sub>Il clan</Sub>
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  Nel menu <b>Clan</b> trovi l&apos;elenco dei clan: «Dettagli» apre la pagina di un clan (membri e Albo d&apos;oro del clan), «Entra» ti iscrive
                  dopo una conferma. Con «Crea un clan» scegli nome, motto e stemma e il clan <b>nasce subito</b>, senza approvazione: chi lo crea è il <b>Leader</b> e
                  può cambiare nome, motto e stemma quando vuole dalla pagina del clan («✏️ Modifica nome, motto e stemma»). Il Master riceve un messaggio a ogni clan
                  nuovo e, se serve, può scioglierlo. Se sei già in un clan, il menu Clan ti porta direttamente alla sua pagina.
                </li>
                <li>
                  <b>Un solo ruolo per giocatore</b>: sei Leader di un clan <i>oppure</i> membro di un clan. Per diventare Leader (creando un clan nuovo) devi prima
                  lasciare il clan in cui sei; il Leader che vuole uscire passa prima il ruolo a un compagno (che diventa Leader, e lui membro) oppure scioglie il clan.
                </li>
                <li>
                  Ogni giocatore sta in un solo clan (al massimo 20 per clan). Creare un clan o entrarci si può <b>sempre</b>, anche con un&apos;Arena aperta (chi entra
                  dopo la scadenza del 1° portafoglio non gioca quell&apos;Arena). Chi è nella <b>rosa</b> di un&apos;Arena aperta resta nel clan fino alla sua fine, e un
                  clan iscritto non si scioglie.
                </li>
                <li>Il Leader iscrive il clan all&apos;Arena e sceglie la <b>rosa</b> (di base tutti i membri) fino alla scadenza del 1° portafoglio.</li>
                <li>
                  Il Fondo del Clan è completo solo quando <b>tutta la rosa</b> ha registrato il portafoglio. Nel Portafoglio dell&apos;Arena, in cima, c&apos;è la tabella
                  della rosa: per ogni compagno se ha inserito (o ribilanciato) il portafoglio della sessione; il Leader può premere <b>«Sollecita»</b> per mandargli un
                  messaggio (al massimo uno all&apos;ora). In Dashboard si vede la situazione di tutti i clan: Fondi completi e clan non ancora iscritti.
                </li>
              </ul>
              <Sub>Il quorum (la tabella di equità)</Sub>
              <p>
                L&apos;Arena parte solo con almeno <b>2 clan</b>. Perché la sfida sia equa, ogni clan deve avere almeno una quota dei giocatori del clan più numeroso (la
                sceglie il Master: proposta il <b>40%</b>, mai meno di 2 giocatori). Con il 40%: fino a 5 giocatori basta averne 2, da 6 a 7 ne servono 3, da 8 a 10 ne
                servono 4, e così via fino a 8 su 20. Se un clan è sotto il quorum il Leader lo vede subito e non può iscriverlo; un giocatore della rosa{" "}
                <b>non può ritirarsi</b> se il clan scenderebbe sotto il quorum. Alla scadenza i clan sotto il quorum restano fuori (senza penalità); se restano meno di 2
                clan l&apos;Arena non parte e il Master la rilancia con una nuova data o la elimina.
              </p>
              <Sub>Cosa si vede</Sub>
              <p>
                I compagni di clan si vedono come sempre. I portafogli dei giocatori degli altri clan restano <b>segreti</b>: del loro Fondo si vedono, dal 1° giorno di
                gara, solo i titoli più pesanti fino alla quota scelta dal Master (proposta il 50% del valore). Nella pagina del tuo clan c&apos;è la <b>sala operativa</b>:
                la gara dei Fondi, il grafico giorno per giorno, il contributo di ogni compagno e la composizione del Fondo, con sotto ogni titolo chi lo possiede
                (la sua parte del peso nel Fondo e la sua quota del titolo). Nella classifica individuale si vedono i
                risultati di tutti, mai i titoli degli altri clan.
              </p>
              <Tip>
                Il contributo di un giocatore è la parte di performance del Fondo che ha portato lui (in punti): pesa di più chi ha più capitale e rende di più, e la somma
                dei contributi è esattamente la performance del Fondo. Una penalità è un contributo negativo per tutto il clan.
              </Tip>
              <Sub>📻 La Radio del Clan</Sub>
              <p>
                Ogni clan in gara ha la sua <b>Radio</b>: la chat privata del clan per quell&apos;Arena. Si apre dalla pagina del clan («📻 Radio del Clan») e, in breve,
                dal Portafoglio dell&apos;Arena, dove leggi gli ultimi messaggi e rispondi al volo. Scrivono tutti i membri del clan (anche chi non è nella rosa); gli altri
                clan non la vedono mai; il <b>Master</b> la legge e può cancellare i messaggi, ma non scrive.
              </p>
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  Si accende solo alla <b>partenza dell&apos;Arena</b>, dopo la scadenza del 1° portafoglio: prima del via nessuno può passarsi i portafogli.
                </li>
                <li>Messaggi fino a 500 caratteri, uno ogni 5 secondi; ognuno può cancellare i suoi. Il Leader può fissare un messaggio in cima (i compagni ricevono un avviso).</li>
                <li>I messaggi nuovi si contano nel menu, accanto a «Clan» (es. «Clan (2)»); la pagina aperta si aggiorna da sola ogni 20 secondi.</li>
                <li>
                  A fine Arena la Radio resta in <b>sola lettura</b> (la trovi nell&apos;Albo d&apos;oro del clan); il Master può cancellarla. Se il clan si scioglie, le sue
                  Radio si cancellano.
                </li>
              </ul>
            </Section>

            {/* ---------- 11. FAQ ---------- */}
            <Section id="faq" icon="/guide/question.svg" kicker="Capitolo 11" title="Domande frequenti">
              <div className="space-y-2">
                {[
                  [
                    "Ho dimenticato la password, che faccio?",
                    "Nella pagina di accesso premi «Password dimenticata?», scrivi il nickname e rispondi alla domanda segreta che hai scelto alla registrazione: ne scegli una nuova da solo (maiuscole, accenti e spazi della risposta non contano) e il Master riceve un avviso. Se il tuo account non ha la domanda segreta (account creati prima della versione 3.1), chiedi al Master: ti darà una password temporanea e al primo accesso ne sceglierai una nuova; poi aggiungi la domanda dal Profilo. Non serve nessuna email.",
                  ],
                  ["Perché il prezzo nell'editor non è quello di acquisto?", "Nell'editor vedi il prezzo di adesso (con qualche minuto di ritardo). L'acquisto vero avviene al prezzo di chiusura del giorno di scadenza."],
                  ["Posso cambiare portafoglio a metà sessione?", "No: il portafoglio resta fermo fino alla fine della sessione e lo cambi nel ribilanciamento. L'unica eccezione è la carta Mercato di riparazione."],
                  ["Non trovo un'azione nella ricerca.", "Prova col nome in inglese o col simbolo esatto (es. ENI.MI per Eni a Milano, 7203.T per Toyota a Tokyo) e usa “Aggiungi il simbolo esatto”. ETF e fondi non sono ammessi."],
                  ["Quando conviene giocare una carta?", "Prima la giochi, più giorni copre: vale dal giorno di Borsa dopo fino a fine sessione. Giocata la sera in cui la vinci (o nella notte, entro le 6:00) vale per tutta la sessione. Con i Prezzi senza vantaggio invece parte dalla prima chiusura della Borsa del titolo dopo la giocata: per un titolo di Wall Street giocarla stasera o domani pomeriggio è lo stesso; per i titoli asiatici giocala prima dell'alba, altrimenti slitta di un giorno."],
                  ["Perché non posso più togliere il mio titolo giapponese?", "Succede nelle stagioni con i Prezzi senza vantaggio: la Borsa di Tokyo ha già chiuso e il prezzo d'acquisto è quella chiusura, già fissata. I titoli di una Borsa si cambiano solo prima della sua chiusura nel giorno di scadenza: l'«Orologio delle Borse» in cima al Portafoglio e il tabellone della Dashboard ti dicono, Borsa per Borsa e in ora italiana, fino a quando puoi farlo (il suffisso del simbolo dice la Borsa: .T = Tokyo)."],
                  ["Dove trovo le regole della mia stagione?", "Nel Regolamento della stagione: in cima a questa Guida c'è una scheda per ogni stagione aperta (dopo essere entrato), e lo apri anche dalla Dashboard, nel riquadro «Stagioni attive»."],
                  ["Perché non riesco a togliere un'azione dal portafoglio?", "Ha il lucchetto 🔒: ha fatto uno scatto mentre l'avevi e hai ricevuto il Colpo di K. Al ribilanciamento successivo deve restare, con un peso almeno uguale a quello attuale."],
                  ["Ho ricevuto una carta: cosa devo fare?", "Apri la pagina Carte: sotto le carte trovi «Come funzionano le tue carte», con cosa fare e un esempio. Lo stesso aiuto c'è nell'avviso in dashboard («Come funziona · esempio»)."],
                  ["Perché la mia opzione costa più di quella di un altro?", "Perché il tuo portafoglio si muove di più (volatilità più alta): è più probabile che l'opzione paghi, quindi costa di più. Nella scheda, sotto «Come è stato calcolato questo prezzo», trovi tutti i numeri del conto."],
                  ["Cosa sono le righe con la cornice tratteggiata in classifica?", "Sono i benchmark: portafogli di confronto scelti dal Master. Ti dicono se stai battendo il mercato, ma sono fuori gara."],
                  ["Il Master gioca?", "No: il Master organizza la gara e non partecipa. Non ha portafoglio, non riceve carte e non è contato tra i giocatori."],
                  ["Cos'è lo stato Privilege?", "Ce l'hanno tutti i giocatori fin dall'iscrizione (il Master può toglierlo e ridarlo): un giocatore Privilege può aprire le sue stagioni (anche Take Profit Arena, al massimo 2 aperte insieme) dalla pagina Organizza e cambiarne i parametri fino alla scadenza del 1° portafoglio. Continua a giocare come tutti; le funzioni di amministrazione restano al Master. Il tuo stato (Ordinary o Privilege) è nel Profilo."],
                  ["Le regole di una stagione possono cambiare dopo che ho registrato il portafoglio?", "Sì, ma solo fino alla scadenza del 1° portafoglio: ricevi un messaggio con le regole nuove. Se il tuo portafoglio non le rispetta più (per esempio cambia il numero di azioni) viene annullato e il messaggio ti chiede di rifarlo. Dopo la scadenza nulla cambia più."],
                  ["Posso vedere il sito in inglese?", "Sì, quando il Master accende le lingue: la scegli con il mappamondo 🌐 in alto o nel Profilo. Nickname, nomi di stagioni e clan, motti e messaggi della Radio restano come sono stati scritti."],
                  ["Posso perdere soldi veri?", "Mai. Tutto è virtuale: l'unica cosa che puoi perdere è l'onore davanti agli amici."],
                ].map(([q, a]) => (
                  <details key={q} className="group rounded-xl border border-line bg-bg/50 px-4 py-3 open:border-gold/50">
                    <summary className="cursor-pointer list-none font-semibold text-ivory marker:hidden">
                      <span className="mr-2 text-gold transition group-open:rotate-90">▸</span>
                      {q}
                    </summary>
                    <p className="mt-2 text-[15px] text-muted">{a}</p>
                  </details>
                ))}
              </div>
            </Section>

            {/* ---------- Chiusura ---------- */}
            <section className="panel flex flex-col items-center gap-4 p-8 text-center">
              <div className="flex -space-x-3">
                {["a-wolf", "a-shark", "a-bull", "a-unicorn", "a-bear"].map((a) => (
                  <span key={a} className="p-0.5">
                    <Illo src={`/avatars/${a}.svg`} size={40} />
                  </span>
                ))}
              </div>
              <h2 className="headline text-3xl">Pronto a suonare la campanella?</h2>
              <p className="max-w-xl text-muted">Ora sai tutto. Il resto è fiuto, coraggio e un pizzico di fortuna. Che vinca il trader migliore!</p>
              {user ? (
                <Link href="/portafoglio" className="btn-primary">
                  📈 Costruisci il portafoglio
                </Link>
              ) : (
                <Link href="/registrati" className="btn-primary">
                  ✍ Iscriviti e gioca
                </Link>
              )}
            </section>
            </>
            )}
          </div>
        </div>
      </main>
      </I18nProvider>
      <SiteFooter />
    </>
  );
}
