// Testi delle regole scritti una volta sola: la Guida generale li mostra come opzioni del Master (con valori di esempio),
// il Regolamento di una stagione con i valori veri della stagione.
import { CARDS, CARD_TYPES, type CardType } from "@/lib/cards-catalog";
import { cardTexts, optionRule } from "@/lib/card-texts";
import type { Locale } from "@/i18n/locales";
import { translator } from "@/i18n/messages";
import { CardTimingEn, OptionsBoxEn, ParamsGridEn, SpecialRulesEn, SpikeBoxEn, activeSpecialsEn } from "./GuideRulesEn";

// Testi in italiano qui; in inglese in GuideRulesEn.tsx (ogni componente riceve `locale`: quando cambia una regola si aggiornano tutte e due)
const cardIt = cardTexts("it");
const cardEn = cardTexts("en");
const kindEn = translator("en", "cardInfo");
const KIND_EN = (kind: string) => kindEn(`kind.${kind}` as Parameters<typeof kindEn>[0]);
import { optionSchedule } from "@/lib/options";
import { approxDuration, fmtDate, makeFormat, moneyFmt } from "@/lib/format";
import { moneyCurrency } from "@/lib/fx";
import { fmtUsdCap } from "@/lib/market-cap-rules";
import type { Season } from "@/lib/season";
import { CardHowTo } from "@/components/CardHowTo";
import { cardGuideParams } from "@/lib/card-guide";
import { Example, Illo, Pill, Special, pct } from "./GuideBits";

/** Parametri della stagione che servono ai testi (una stagione vera o i valori di esempio della Guida) */
export type GuideParams = Pick<
  Season,
  | "seasonDays"
  | "numStocks"
  | "maxChanges"
  | "sessionDays"
  | "rebalanceDays"
  | "numSessions"
  | "initialCapital"
  | "missingPenaltyPct"
  | "minMarketCap"
  | "rewards"
  | "rewardSharePct"
  | "dailyReward"
  | "enabledCards"
  | "parachuteDailyPct"
  | "parachuteMaxPct"
  | "spikeSigma"
  | "spikeMinPct"
  | "optionMarkupPct"
  | "optionVolFloorPct"
  | "optionNewStockVolPct"
  | "optionRatePct"
  | "fairTiming"
  | "cashMaxPct"
  | "cashRatePct"
  | "fxEnabled"
  | "baseCurrency"
  | "factorTeam"
>;

/** "general" = Guida generale (regole come opzioni del Master); "season" = Regolamento di una stagione (valori veri) */
export type GuideMode = "general" | "season";

export const spikeCardsIn = (p: Pick<GuideParams, "enabledCards">) => p.enabledCards.includes("colpo") || p.enabledCards.includes("robinhood");
export const optionCardsIn = (p: Pick<GuideParams, "enabledCards">) => p.enabledCards.includes("airbag") || p.enabledCards.includes("autostop");

/** Le quattro regole speciali accese in una stagione (nomi brevi) */
export function activeSpecials(p: GuideParams, locale: Locale = "it"): string[] {
  if (locale === "en") return activeSpecialsEn(p);
  return [
    p.fairTiming && "Prezzi senza vantaggio",
    p.cashMaxPct > 0 && "Liquidità remunerata",
    p.fxEnabled && `Effetto cambio (${moneyCurrency(p)})`,
    p.minMarketCap > 0 && "Capitalizzazione minima",
  ].filter((s): s is string => !!s);
}

/**
 * Le quattro regole speciali. Nella Guida generale tutte spiegate come opzioni (valori di esempio);
 * nel Regolamento le attive spiegate con i valori della stagione e le spente in una riga.
 */
export function SpecialRules({ p, mode, locale = "it" }: { p: GuideParams; mode: GuideMode; locale?: Locale }) {
  if (locale === "en") return <SpecialRulesEn p={p} mode={mode} />;
  const general = mode === "general";
  const fmtMoney = moneyFmt(moneyCurrency(p));
  const C = p.initialCapital;
  const fair = general || p.fairTiming;
  const cashOn = general || p.cashMaxPct > 0;
  const fxOn = general || p.fxEnabled;
  const capOn = general || p.minMarketCap > 0;
  // valori degli esempi: quelli veri se la regola è accesa, altrimenti proposte tipiche
  const cash = { pct: p.cashMaxPct > 0 ? p.cashMaxPct : 10, rate: p.cashMaxPct > 0 ? p.cashRatePct : 3 };
  const cashAmount = (C * cash.pct) / 100;
  const euro = general || moneyCurrency(p) === "EUR";
  const cap = p.minMarketCap > 0 ? p.minMarketCap : 1_000_000_000;
  // nel Regolamento il titolo dice che la regola vale in questa stagione (le spente non hanno riquadro)
  const title = (icon: string, name: string, active: string) => (general ? `${icon} ${name}` : `${icon} ${name} · ${active} in questa stagione`);
  const off = [!fair && "Prezzi senza vantaggio", !cashOn && "Liquidità remunerata", !fxOn && "Effetto cambio", !capOn && "Capitalizzazione minima"].filter(
    (s): s is string => !!s,
  );

  return (
    <>
      {fair && (
        <Special id="prezzi-senza-vantaggio" title={title("⚖️", "Prezzi senza vantaggio", "attivi")} on>
          <p>
            {general && <>Se il Master la accende: </>}
            <b>ogni titolo si compra alla chiusura della sua Borsa</b> nel giorno di scadenza: Wall Street alla scadenza, Milano, Parigi, Francoforte e Londra
            alle 17:30, Tokyo all&apos;alba (07:30 d&apos;inverno, 08:30 d&apos;estate). Per questo <b>i titoli di una Borsa si cambiano solo finché quella Borsa
            non ha chiuso</b>: dopo restano come nella tua ultima versione registrata. Così nessuno compra a un prezzo vecchio sapendo già cosa è successo dopo.
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Borsa chiusa per festa il giorno della scadenza: conta la sua ultima seduta e il blocco scatta lì.</li>
            <li>Mezze sedute di Wall Street: la scadenza è alla chiusura vera (es. 19:00 italiane il venerdì dopo il Ringraziamento).</li>
            <li>
              <b>Dalla 2ª sessione il ribilanciamento si apre la sera prima</b> del suo primo giorno, alla chiusura di Wall Street (22:00 italiane, 21:00 nelle
              settimane in cui l&apos;ora legale di Italia e USA non coincide). Così, anche con un solo giorno di ribilanciamento, i titoli delle Borse che
              chiudono all&apos;alba (Wellington, Sydney, Tokyo) si possono cambiare la sera e la notte.
            </li>
            <li>
              Orari d&apos;inverno in ora italiana nel giorno di scadenza: Wellington (.NZ) 4:45, Sydney (.AX) 6:00, Seul (.KS) 7:00, Tokyo (.T) 7:30, Shanghai (.SS .SZ)
              8:00, Hong Kong (.HK) 9:00, Mumbai (.NS .BO) 11:00, Europa (.MI .PA .DE .L …) 17:30, Wall Street (senza suffisso) 22:00. D&apos;estate l&apos;Asia
              chiude più tardi in ora italiana (Tokyo 8:30). Il suffisso del simbolo Yahoo dice la Borsa: 7203<b>.T</b> = Tokyo.
            </li>
            <li>
              Il <b>tabellone</b> della Dashboard ha un conto alla rovescia per le Borse principali e il <b>Portafoglio</b> ha l&apos;«Orologio delle Borse» con tutte le
              Borse (anche prima di scegliere il primo titolo); i titoli già bloccati hanno il lucchetto 🔒 e nella ricerca non si possono aggiungere.
            </li>
            <li>Si possono scegliere solo azioni di Borse di cui il gioco conosce orari e festività (tutte le principali).</li>
            <li>Le carte partono dalla prima chiusura dopo la giocata (vedi «La regola dei tempi» delle carte).</li>
          </ul>
        </Special>
      )}

      {cashOn && (
        <Special id="liquidita" title={title("💵", "Liquidità remunerata", "attiva")} on>
          <p>
            {general ? <>Se il Master la ammette, puoi lasciare una parte del portafoglio (fino alla quota che sceglie lui)</> : <>Puoi lasciare fino al <Pill>{pct(cash.pct)}%</Pill> del portafoglio</>}{" "}
            fuori dalle azioni (che restano comunque {general ? "tutte quelle richieste" : p.numStocks}). Quella parte non sale e non scende, e a fine sessione
            riceve l&apos;interesse: {general ? "un tasso annuo scelto dal Master" : <>il <Pill>{pct(cash.rate)}%</Pill> annuo</>} per i giorni di gara, su un
            anno di 252 giorni di Borsa. Nell&apos;editor la regoli dalla riga «Liquidità».
          </p>
          <Example>
            Con {fmtMoney(C)} e il {pct(cash.pct)}% in liquidità tieni da parte {fmtMoney(cashAmount)}. {general ? `Con un tasso del ${pct(cash.rate)}%, in` : "In"} una
            sessione di {p.sessionDays} giorni l&apos;interesse è {fmtMoney(cashAmount)} × {pct(cash.rate)}% × {p.sessionDays}/252 ={" "}
            <b>{fmtMoney((cashAmount * cash.rate * p.sessionDays) / 100 / 252)}</b>. Quando il mercato scende la liquidità ti protegge; quando sale guadagni un
            po&apos; meno.
          </Example>
        </Special>
      )}

      {fxOn && (
        <Special id="effetto-cambio" title={title("💱", "Effetto cambio", "attivo")} on>
          <p>
            {general ? (
              <>
                Di solito per i titoli esteri conta solo la variazione del prezzo <b>nella loro valuta</b>. Se il Master accende l&apos;effetto cambio, il
                portafoglio vale in <b>euro</b> (o in dollari, a sua scelta)
              </>
            ) : (
              <>
                Il portafoglio vale in <b>{euro ? "euro" : "dollari"}</b>
              </>
            )}
            : per un titolo quotato in un&apos;altra valuta conta il prezzo <b>e</b> il cambio. Si compra al prezzo di chiusura della sua Borsa convertito al
            cambio della chiusura di Wall Street del giorno di scadenza, e ogni giorno si rivaluta con il cambio della chiusura di Wall Street (nelle foto
            provvisorie, il cambio del momento). I cambi vengono da Yahoo; i titoli in valute senza un cambio affidabile non si possono scegliere.
          </p>
          <Example>
            {euro ? (
              <>
                Compri Apple a 200 $ con EUR/USD a <b>1,10</b>: costa 181,82 €. Una settimana dopo Apple vale ancora 200 $ ma l&apos;euro si è indebolito (EUR/USD{" "}
                <b>1,05</b>): ora vale 190,48 €, cioè <Pill tone="gain">+4,76%</Pill> per te, tutto dovuto al cambio (colonna <b>FXSTD</b>). Ferrari, quotata in
                euro, non ha effetto cambio.
              </>
            ) : (
              <>
                Compri Ferrari a 400 € con USD/EUR a <b>0,90</b>: costa 444,44 $. Una settimana dopo Ferrari vale ancora 400 € ma il dollaro si è indebolito
                (USD/EUR <b>0,85</b>): ora vale 470,59 $, cioè <Pill tone="gain">+5,88%</Pill> per te, tutto dovuto al cambio (colonna <b>FXSTD</b>). Apple,
                quotata in dollari, non ha effetto cambio.
              </>
            )}
          </Example>
        </Special>
      )}

      {capOn && (
        <Special id="capitalizzazione" title={title("🏢", "Capitalizzazione minima", "attiva")} on>
          <p>
            {general ? <>Se il Master la fissa (proposta: {fmtUsdCap(cap)}), si</> : <>Si</>} possono scegliere solo azioni da almeno{" "}
            <Pill>{fmtUsdCap(cap)}</Pill> di capitalizzazione: niente small cap estreme e penny stock. Il controllo avviene quando scegli l&apos;azione; quelle già
            in gara possono restare.
          </p>
        </Special>
      )}

      {!general && off.length > 0 && <p className="text-[15px] text-muted">Non attive in questa stagione: {off.join(", ")}.</p>}
    </>
  );
}

/** La regola dei tempi delle carte: normale e, con «Prezzi senza vantaggio», dalla prima chiusura dopo la giocata */
export function CardTiming({ p, mode, locale = "it" }: { p: GuideParams; mode: GuideMode; locale?: Locale }) {
  if (locale === "en") return <CardTimingEn p={p} mode={mode} />;
  const general = mode === "general";
  const fullDays = p.sessionDays;
  const laterDays = Math.max(1, p.sessionDays - 1);
  const normal = (
    <>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[16px]">
        <li>
          Una carta giocata oggi vale <b>dal prossimo giorno di Borsa fino a fine sessione</b>, mai sui giorni già passati.
        </li>
        <li>
          &quot;Oggi&quot; è il giorno di New York, che finisce alle <b>6:00 del mattino italiane</b>: una carta giocata la sera in cui la vinci, o nella notte,
          vale per <b>tutta la sessione</b>.
        </li>
        <li>
          Ultimo momento: le <b>6:00 dell&apos;ultimo giorno</b> della sessione. Dopo, scade.
        </li>
      </ul>
      <Example title={`Con sessioni da ${fullDays} giorni di Borsa`}>
        Giocata entro le 6:00 del 1° giorno copre tutti i <b>{fullDays} giorni</b>; giocata durante il 1° giorno copre{" "}
        <b>{laterDays === 1 ? "solo l'ultimo giorno" : `${laterDays} giorni`}</b>, dal 2° in poi.
      </Example>
    </>
  );
  const fair = (
    <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[16px]">
      <li>
        Una carta parte dalla <b>prima chiusura della Borsa del titolo dopo che la giochi</b> e vale dal giorno di Borsa successivo fino a fine sessione. Non
        serve giocare di notte.
      </li>
      <li>
        Le carte vinte a fine sessione valgono quindi <b>dal 2° giorno</b> della sessione nuova.
      </li>
      <li>
        Ultimo momento: la chiusura della Borsa del titolo nel <b>penultimo giorno</b> della sessione (così vale almeno l&apos;ultimo giorno).
      </li>
    </ul>
  );
  const box = (heading: string, body: React.ReactNode) => (
    <div className="rounded-2xl border border-gold/60 bg-gold/5 p-5">
      <div className="flex items-center gap-3">
        <Illo src="/guide/hourglass.svg" size={40} />
        <div className="font-display text-lg font-bold text-gold-bright">{heading}</div>
      </div>
      {body}
    </div>
  );
  if (general)
    return (
      <>
        {box("La regola dei tempi: giochi oggi, vale da domani", normal)}
        {box("Con i Prezzi senza vantaggio: parte dalla prima chiusura dopo la giocata", fair)}
      </>
    );
  return p.fairTiming ? box("La regola dei tempi: parte dalla prima chiusura dopo la giocata", fair) : box("La regola dei tempi: giochi oggi, vale da domani", normal);
}

/** Schede delle carte, ognuna con «Chi la riceve» e la spiegazione con l'esempio sui numeri della stagione */
export function CardsGrid({ p, types = CARD_TYPES, locale = "it" }: { p: GuideParams; types?: readonly CardType[]; locale?: Locale }) {
  const guide = cardGuideParams(p);
  const en = locale === "en";
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {types.map((t) => {
        const c = { ...CARDS[t], ...(en ? cardEn : cardIt)(t) };
        const kind = en ? `${KIND_EN(c.kind)} card` : `carta ${c.kind}`;
        return (
          <div key={t} className="border border-line bg-bg p-5">
            <div className="flex items-center gap-3">
              <Illo src={c.icon} size={48} alt={c.name} />
              <div>
                <div className="font-display text-lg font-bold text-ivory">{c.name}</div>
                <div className="font-mono font-semibold text-[10px] uppercase tracking-[0.1em] text-muted">{kind}</div>
              </div>
            </div>
            {c.motto && <p className="mt-2 text-[15px] italic text-gold-bright">&laquo;{c.motto}&raquo;</p>}
            <p className="mt-2 text-[15px]">
              <b className="text-gold">{en ? "Who gets it: " : "Chi la riceve: "}</b>
              {c.who}.
            </p>
            <CardHowTo type={t} params={guide} className="mt-3 text-[15px]" />
          </div>
        );
      })}
    </div>
  );
}

/** Cos'è uno scatto (Colpo di K. e Robin Hood), con le soglie della stagione */
export function SpikeBox({ p, mode, locale = "it" }: { p: GuideParams; mode: GuideMode; locale?: Locale }) {
  if (locale === "en") return <SpikeBoxEn p={p} mode={mode} />;
  return (
    <div className="rounded-2xl border border-[#e0a458]/60 bg-[#e0a458]/5 p-5">
      <div className="flex items-center gap-3">
        <Illo src="/cards/robinhood.svg" size={40} />
        <div className="font-display text-lg font-bold text-[#e0a458]">Cos&apos;è uno scatto (Colpo di K. e Robin Hood)</div>
      </div>
      <p className="mt-3 text-[16px]">
        Ogni tanto un&apos;azione fa un salto enorme in un solo giorno (un&apos;offerta d&apos;acquisto, risultati clamorosi…). Per il gioco è uno <b>scatto</b>{" "}
        quando il rialzo del giorno supera <b>entrambe</b> le soglie {mode === "general" ? "scelte dal Master (proposta)" : "della stagione"}:{" "}
        <Pill>{pct(p.spikeSigma)} deviazioni standard</Pill> (molto più del movimento normale di quell&apos;azione nei 3 mesi prima) e{" "}
        <Pill>+{pct(p.spikeMinPct)}%</Pill>. La parte oltre la soglia è l&apos;<b>extra</b>: chi aveva l&apos;azione riceve il Colpo di K., gli altri si dividono
        l&apos;extra con la Robin Hood. Lo scatto dell&apos;ultimo giorno di sessione non dà il Colpo di K. (il ribilanciamento è già chiuso).
      </p>
    </div>
  );
}

/** Le opzioni Airbag e Autostop: quando arrivano, come si paga il premio, il metodo di calcolo */
export function OptionsBox({ p, mode, locale = "it" }: { p: GuideParams; mode: GuideMode; locale?: Locale }) {
  if (locale === "en") return <OptionsBoxEn p={p} mode={mode} />;
  const general = mode === "general";
  const at = optionSchedule(p.numSessions);
  return (
    <div id="opzioni" className="scroll-mt-28 rounded-2xl border border-[#ff8a5c]/60 bg-[#ff8a5c]/5 p-5">
      <div className="flex items-center gap-3">
        <Illo src="/cards/airbag.svg" size={40} />
        <Illo src="/cards/autostop.svg" size={40} />
        <div className="font-display text-lg font-bold text-[#ff8a5c]">Le opzioni: Airbag e Autostop</div>
      </div>
      <p className="mt-3 text-[16px]">
        Nelle stagioni con almeno 4 sessioni, alla fine della sessione centrale (e poi a sessioni alterne, mai alla fine della penultima) i <b>primi 2</b> della
        classifica Performance ricevono l&apos;Airbag e gli <b>ultimi 2</b> l&apos;Autostop.{" "}
        {general ? (
          <>Per esempio, in una stagione da {p.numSessions} sessioni arrivano alla fine della sessione {at.join(", ")}.</>
        ) : at.length ? (
          <>
            In questa stagione arrivano alla fine della sessione <Pill>{at.join(", ")}</Pill>.
          </>
        ) : (
          <>In questa stagione non arrivano (servono almeno 4 sessioni).</>
        )}{" "}
        Sono <b>opzioni vere</b>: le <b>compri</b> pagando un <b>premio</b>, calcolato con il modello di <b>Black &amp; Scholes</b> più un{" "}
        <Pill>ricarico del {pct(p.optionMarkupPct)}%</Pill>
        {general && " (proposta)"}. Un portafoglio che si muove tanto costa di più. Il premio si toglie subito dalla performance; ogni giorno il portafoglio mostra
        l&apos;opzione in una riga a parte. Le opzioni usano i prezzi veri, senza le altre carte, e non contano per il Toro del giorno.
        {general
          ? " Con i Prezzi senza vantaggio l'opzione parte dalla prima chiusura dopo l'acquisto, at the money (strike = valore a quella chiusura)."
          : p.fairTiming && " Con i prezzi senza vantaggio l'opzione parte dalla prima chiusura dopo l'acquisto, at the money (strike = valore a quella chiusura)."}
      </p>
      <details className="mt-3 rounded-lg border border-line bg-bg/50 px-4 py-3 text-[15px]">
        <summary className="cursor-pointer font-semibold text-ivory">Per chi vuole i dettagli</summary>
        <p className="mt-2 text-muted">{optionRule(p)}.</p>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-muted">
          <li>
            <b className="text-ink">Modello</b>: Black &amp; Scholes per opzioni europee. Put = K·e<sup>−rT</sup>·N(−d₂) − S·N(−d₁), call = S·N(d₁) −
            K·e<sup>−rT</sup>·N(d₂), con d₁ = [ln(S/K) + (r + σ²/2)·T] ÷ (σ·√T) e d₂ = d₁ − σ·√T. Con r = 0 e S = K call e put costano uguale, circa 0,4 × σ ×
            √T.
          </li>
          <li>
            <b className="text-ink">S, K e T</b>: K (strike) = valore del portafoglio sottostante a inizio sessione; S (spot) = il suo valore nel momento di «Fai
            il prezzo»; T = giorni di Borsa della sessione ÷ 252. Nozionale = il valore del tuo portafoglio a inizio sessione.
          </li>
          <li>
            <b className="text-ink">Volatilità σ del portafoglio</b> = √(wᵀΣw): w sono i pesi dei titoli, Σ le covarianze dei loro rendimenti giornalieri nei 3
            mesi prima. Due stime (normale e media mobile esponenziale con λ = 0,94): vale la <b className="text-ink">più alta</b> tra le due e il minimo del
            Master ({pct(p.optionVolFloorPct)}%). Titoli con meno di 40 giorni di prezzi: {pct(p.optionNewStockVolPct)}% e correlazione 0,3.
          </li>
          <li>
            <b className="text-ink">Premio</b> = prezzo equo × (1 + ricarico {pct(p.optionMarkupPct)}%), in percentuale del nozionale. Tasso r ={" "}
            {pct(p.optionRatePct)}% annuo.
          </li>
          <li>
            <b className="text-ink">Incasso</b>: put = max(0, K − valore finale), call = nozionale × max(0, valore finale ÷ K − 1), sui prezzi veri senza le altre
            carte.
          </li>
        </ul>
      </details>
    </div>
  );
}

/** Premi di posizione stile Formula 1, una pastiglia per posto */
export function RewardsStrip({ p, locale = "it" }: { p: GuideParams; locale?: Locale }) {
  const fmtMoney = makeFormat(locale).moneyFmt(moneyCurrency(p));
  return (
    <div className="flex flex-wrap gap-2">
      {p.rewards.map((r, i) => (
        <div key={i} className="flex items-center gap-2 rounded-xl border border-line bg-bg/60 px-3 py-1.5">
          <span className="text-lg">{["🥇", "🥈", "🥉"][i] ?? (locale === "en" ? `${i + 1}th` : `${i + 1}°`)}</span>
          <span className="font-display font-semibold text-gold-bright">{fmtMoney(r)}</span>
        </div>
      ))}
    </div>
  );
}

/** Tutti i parametri di una stagione, valore per valore (nel Regolamento: i valori veri) */
export function ParamsGrid({
  p,
  startDate,
  arena,
  organizer,
  locale = "it",
}: {
  p: GuideParams;
  startDate?: string;
  arena?: { quorumPct: number; visiblePct: number } | null;
  /** Chi ha creato la stagione (il Master o un giocatore «Privilege») */
  organizer?: string;
  locale?: Locale;
}) {
  if (locale === "en") return <ParamsGridEn p={p} startDate={startDate} arena={arena} organizer={organizer} />;
  const fmtMoney = moneyFmt(moneyCurrency(p));
  const activeCards = CARD_TYPES.filter((t) => p.enabledCards.includes(t)).map((t) => cardIt(t));
  const optionAt = optionSchedule(p.numSessions);
  const rows: [string, string][] = [
    ...(organizer ? ([["Organizzata da", organizer]] as [string, string][]) : []),
    ["Inizio della stagione", startDate ? fmtDate(startDate) : "a scelta del Master"],
    ["Durata della stagione", `${p.seasonDays} giorni di Borsa (${approxDuration(p.seasonDays)}), ${p.numSessions} sessioni`],
    ["Durata di ogni sessione", `${p.sessionDays} giorni di Borsa`],
    ["Ribilanciamento", `ultimi ${p.rebalanceDays} giorni di ogni sessione`],
    ["Azioni per portafoglio", `esattamente ${p.numStocks}, fino a ${p.maxChanges} cambi`],
    ["Capitale iniziale", fmtMoney(p.initialCapital)],
    ["Penalità 1ª sessione", `−${pct(p.missingPenaltyPct)}%`],
    ...(arena
      ? ([
          ["Quorum dei clan", `il ${pct(arena.quorumPct)}% del clan più numeroso (almeno 2)`],
          ["Fondo avversario visibile", `i titoli più pesanti fino al ${pct(arena.visiblePct)}%`],
          ["Classifica individuale", "solo performance, un solo vincitore (Campione dell'Arena)"],
        ] as [string, string][])
      : ([
          ["Premi di posizione", p.rewards.map((r, i) => `${i + 1}° ${fmtMoney(r)}`).join(" · ")],
          ["Giocatori premiati", `il ${pct(p.rewardSharePct)}% (almeno 3, al massimo ${p.rewards.length})`],
          ["Toro del giorno", p.dailyReward > 0 ? `${fmtMoney(p.dailyReward)} a giornata` : "non attivo"],
          ["Carte attive", activeCards.length ? activeCards.map((c) => c.name).join(", ") : "nessuna"],
          ...(p.enabledCards.includes("paracadute") ? [["Paracadute", `−${pct(p.parachuteDailyPct)}% al giorno, al massimo −${pct(p.parachuteMaxPct)}%`]] : []),
          ...(spikeCardsIn(p) ? [["Scatti", `oltre ${pct(p.spikeSigma)} deviazioni standard e +${pct(p.spikeMinPct)}% in un giorno`]] : []),
          ...(optionCardsIn(p)
            ? [["Opzioni", `ricarico ${pct(p.optionMarkupPct)}% · ${optionAt.length ? `alla fine della sessione ${optionAt.join(", ")}` : "non arrivano (servono 4 sessioni)"}`]]
            : []),
        ] as [string, string][])),
    ["Prezzi senza vantaggio", p.fairTiming ? "attivi" : "non attivi"],
    ["Liquidità remunerata", p.cashMaxPct > 0 ? `fino al ${pct(p.cashMaxPct)}% · ${pct(p.cashRatePct)}% annuo` : "non ammessa"],
    ["Effetto cambio", p.fxEnabled ? `sì · valuta base ${moneyCurrency(p)}` : "no"],
    ...(arena ? [] : ([["Factor Team", p.factorTeam === "hold" ? "attivo · Buy & hold" : p.factorTeam === "rebalance" ? "attivo · Ribilancia" : "non attivo"]] as [string, string][])),
    ["Capitalizzazione minima", p.minMarketCap > 0 ? `almeno ${fmtUsdCap(p.minMarketCap)}` : "nessun limite"],
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label} className="rounded-lg border border-line bg-bg/60 px-3 py-2">
          <div className="font-mono font-semibold text-[10px] uppercase tracking-[0.1em] text-muted">{label}</div>
          <div className="font-display text-[15px] font-semibold text-gold-bright">{value}</div>
        </div>
      ))}
    </div>
  );
}
