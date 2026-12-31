// Identikit del «Factor Team» in italiano (l'inglese è in factor-profiles-en.ts: una regola che cambia si corregge in tutte e due).
// `*testo*` = corsivo (titoli delle opere). I criteri devono coincidere con le regole di src/lib/factors.ts.
import type { FactorKey } from "@/lib/factor-catalog";

export type FactorProfile = {
  motto: string;
  /** versione breve: una frase */
  short: string;
  /** racconto: il personaggio, come sceglie, i suoi maestri, il suo tallone d'Achille */
  story: string[];
  /** criteri esatti */
  brief: string;
  /** riferimento della versione breve */
  ref: string;
  sources: string[];
};

export const FACTOR_PROFILES_IT: Record<FactorKey, FactorProfile> = {
  value: {
    motto: "Bello, sì. Ma quanto costa?",
    short: "Compra aziende che costano poco rispetto agli utili e alla cassa che producono.",
    story: [
      "Value Guy porta lo stesso cappotto da vent'anni e ne va fiero: l'ha pagato la metà. In Borsa fa lo stesso. Mentre tutti corrono dietro al titolo del momento, lui fruga nel cesto degli sconti con la lente in mano. Quanto pago per ogni euro di utile? L'azienda incassa davvero? Quanti debiti nasconde sotto il tappeto? Se una risposta non lo convince, rimette tutto a posto e passa oltre.",
      "Sul comodino tiene *Security Analysis* di Graham e Dodd (1934), dove ha imparato che prezzo e valore sono due cose diverse. Accanto c'è lo studio di Fama e French (1992): tra il 1963 e il 1990 le azioni a buon mercato rispetto al patrimonio hanno reso in media più delle altre.",
      "Quando il mercato gli dà ragione e lo sconto sparisce, vende senza nostalgia. Il suo tallone d'Achille è il tempo: certe occasioni restano occasioni per anni, e qualcuna costava poco per un ottimo motivo.",
    ],
    brief: "Utili positivi, prezzo basso rispetto agli utili attesi e al margine operativo lordo (EBITDA), cassa generata pari almeno al 2% del valore di Borsa, debito sotto il 150% del patrimonio. Vende se la cassa va in rosso o se lo sconto è colmato.",
    ref: "Graham e Dodd, 1934",
    sources: ["B. Graham, D. Dodd, *Security Analysis*, 1934", "E. Fama, K. French, *The Cross-Section of Expected Stock Returns*, Journal of Finance, 1992"],
  },
  growth: {
    motto: "Il prezzo? Ne riparliamo quando sarà grande.",
    short: "Compra aziende con ricavi in forte crescita e margini alti.",
    story: [
      "Growth Guy arriva sempre di corsa, con le scarpe da ginnastica sotto l'abito elegante. Alle riunioni salta le prime venti pagine e va dritto alla riga dei ricavi: se non è cresciuta almeno del 15% in un anno, chiude il fascicolo. Poi controlla quanto resta in tasca dopo aver prodotto ciò che si vende, perché crescere regalando la merce sono capaci tutti.",
      "Il suo eroe è Philip Fisher, che in *Common Stocks and Uncommon Profits* (1958) suggeriva di cercare poche aziende eccellenti, capaci di aumentare le vendite per anni, e di studiarle a fondo prima di comprarle.",
      "Con chi rallenta è spietato: sotto il 10% di crescita l'amore finisce. Il suo tallone d'Achille è l'entusiasmo. Lakonishok, Shleifer e Vishny (1994) hanno mostrato che il mercato tende a pagare troppo le aziende di moda, perché immagina che la corsa duri per sempre. Lui lo sa. E corre lo stesso.",
    ],
    brief: "Ricavi cresciuti almeno del 15% in un anno; a parità, preferisce i margini lordi più alti. Non guarda il prezzo. Vende se la crescita scende sotto il 10%.",
    ref: "Fisher, 1958",
    sources: ["P. Fisher, *Common Stocks and Uncommon Profits*, 1958", "J. Lakonishok, A. Shleifer, R. Vishny, *Contrarian Investment, Extrapolation, and Risk*, Journal of Finance, 1994"],
  },
  garp: {
    motto: "Mi piace correre, ma prima guardo lo scontrino.",
    short: "Compra crescita degli utili, purché il prezzo sia ragionevole.",
    story: [
      "Al bar Growth Guy ordina il piatto più caro e Value Guy quello in offerta. GARP Guy prende il menù del giorno, buono e al prezzo giusto. È il paciere della squadra, con la calcolatrice nel taschino e l'abitudine di dire «dipende». Il suo nome è una sigla inglese: *Growth At a Reasonable Price*, crescita a prezzo ragionevole.",
      "Il suo strumento è il PEG: quanti anni di utili paghi, divisi per la velocità con cui quegli utili crescono. Intorno a 1 il conto torna, sopra 1,5 non si siede nemmeno. Diffida anche degli sconti esagerati: sotto 0,5 sospetta un numero sbagliato o una crescita che non si ripeterà. Pretende poi cassa positiva e pochi debiti.",
      "A rendere popolare questo modo di ragionare fu Peter Lynch con *One Up on Wall Street* (1989). Il tallone d'Achille è la calcolatrice stessa: se la crescita prevista non arriva, il prezzo ragionevole non lo era.",
    ],
    brief: "PEG tra 0,5 e 1,5, utili in crescita almeno del 5%, cassa positiva, debito sotto il 150% del patrimonio. Vende se il PEG supera 2 o se gli utili smettono di crescere.",
    ref: "Lynch, 1989",
    sources: ["P. Lynch, *One Up on Wall Street*, 1989"],
  },
  quality: {
    motto: "Chi più spende, meno spende.",
    short: "Compra aziende molto redditizie, solide e con pochi debiti.",
    story: [
      "Quality Guy ha tre camicie in tutto, ma cucite a mano. Passa il pollice sulle cuciture dei bilanci e sente subito se il tessuto è buono. Vuole aziende che facciano fruttare il capitale, che trattengano una bella fetta di ogni vendita e che dormano la notte senza pensare alle rate. Il resto, con educazione, lo chiama «paccottiglia».",
      "Non è solo snobismo. Novy-Marx (2013) ha trovato che la redditività aiuta a prevedere i rendimenti quasi quanto il prezzo conveniente. Asness, Frazzini e Pedersen, in *Quality Minus Junk* (2019), hanno messo la qualità da una parte e la paccottiglia dall'altra: storicamente, a parità di rischio, ha vinto la prima.",
      "Se un'azienda perde smalto, la restituisce al sarto. Il tallone d'Achille è il cartellino: lui il prezzo non lo guarda, e la qualità che tutti riconoscono spesso si paga cara.",
    ],
    brief: "Rendimento del capitale (ROE) almeno del 15%, margine operativo almeno del 20%, debito sotto l'80% del patrimonio. Vende se il ROE scende sotto il 12%, il margine sotto il 15% o il debito supera il 100%.",
    ref: "Novy-Marx, 2013",
    sources: ["R. Novy-Marx, *The Other Side of Value: The Gross Profitability Premium*, Journal of Financial Economics, 2013", "C. Asness, A. Frazzini, L. H. Pedersen, *Quality Minus Junk*, Review of Accounting Studies, 2019"],
  },
  dividend: {
    motto: "Le promesse sono belle, i bonifici di più.",
    short: "Compra aziende con dividendi generosi e sostenibili.",
    story: [
      "Dividend Guy ha un calendario appeso in cucina, con un cerchio rosso su ogni giorno di stacco. Non insegue il colpo della vita: vuole un frutteto che dia frutti ogni anno. Prima di piantare un albero, però, ne controlla le radici. Il dividendo è coperto dalla cassa vera? L'azienda tiene abbastanza utili per sé? Un rendimento sopra il 6% non lo ingolosisce, lo mette in allarme.",
      "Ha studiato Lintner (1956), che osservò quanto i dirigenti siano riluttanti a tagliare un dividendo, e Gordon (1959), che legò il prezzo delle azioni ai dividendi attesi. Salta sempre, con un colpo di tosse, la pagina di Miller e Modigliani (1961): in un mercato perfetto il dividendo, da solo, non crea valore.",
      "Se il bonifico si assottiglia, saluta. E qui sta il suo tallone d'Achille: nel gioco conta solo il prezzo. I dividendi incassati non si sommano, quindi il suo frutteto parte con un piccolo svantaggio.",
    ],
    brief: "Dividendo tra il 2% e il 6%, non più del 70% degli utili distribuito, coperto dalla cassa generata. Vende se il dividendo scende sotto l'1,5% o se assorbe più del 90% degli utili.",
    ref: "Lintner, 1956",
    sources: ["J. Lintner, *Distribution of Incomes of Corporations Among Dividends, Retained Earnings, and Taxes*, American Economic Review, 1956", "M. Gordon, *Dividends, Earnings, and Stock Prices*, Review of Economics and Statistics, 1959", "M. Miller, F. Modigliani, *Dividend Policy, Growth, and the Valuation of Shares*, Journal of Business, 1961"],
  },
  momentum: {
    motto: "Non chiedo dove va il cavallo. Guardo se corre.",
    short: "Compra le azioni salite di più nell'ultimo anno, escluso l'ultimo mese.",
    story: [
      "Momentum Guy ha imparato a cavalcare prima che a leggere i bilanci, e si vede. Entra nel saloon, non saluta nessuno e chiede: «Chi ha corso di più, quest'anno?». Guarda gli ultimi dodici mesi ma ignora l'ultimo, perché chi ha appena fatto uno scatto spesso deve riprendere fiato. Poi sale in sella ai più veloci.",
      "Sembra una scommessa da rodeo, invece ha una biblioteca alle spalle. Jegadeesh e Titman (1993) hanno mostrato che, su orizzonti da tre a dodici mesi, chi aveva vinto tendeva a continuare a vincere. Carhart (1997) ha portato questo effetto tra gli strumenti con cui si giudicano i gestori dei fondi.",
      "Non si affeziona: se il cavallo perde il 10% in un mese o scivola a metà gruppo, cambia sella. Il tallone d'Achille sono le inversioni. Quando il mercato gira all'improvviso, i più veloci sono anche quelli che disarcionano più forte.",
    ],
    brief: "Rialzo di almeno il 20% negli ultimi 12 mesi escluso l'ultimo, con una preferenza per chi è forte anche negli ultimi sei; utili non in calo, quando il dato c'è. Vende se il titolo perde più del 10% in un mese o esce dal 40% più forte.",
    ref: "Jegadeesh e Titman, 1993",
    sources: ["N. Jegadeesh, S. Titman, *Returns to Buying Winners and Selling Losers*, Journal of Finance, 1993", "M. Carhart, *On Persistence in Mutual Fund Performance*, Journal of Finance, 1997"],
  },
  turnaround: {
    motto: "Non è rotto. È solo caduto male.",
    short: "Compra titoli molto scesi, ma con abbastanza liquidità per rialzarsi.",
    story: [
      "Turnaround Guy ha le mani sporche di grasso e un'officina piena di aziende ammaccate. Dove gli altri vedono un rottame, lui apre il cofano. Gli interessa chi ha perso almeno il 30% dal massimo dell'ultimo anno, ma prima di firmare fa due controlli. C'è benzina per arrivare a fine mese, cioè più liquidità a breve che debiti in scadenza? Il telaio regge il peso dei debiti? Se poi il motore ha già dato un colpo nell'ultimo mese, tanto meglio.",
      "Alla parete ha appeso un articolo di De Bondt e Thaler, *Does the Stock Market Overreact?* (1985). Racconta che gli investitori esagerano con le cattive notizie: i titoli più puniti, negli anni successivi, avevano in media recuperato più degli ex campioni.",
      "Quando l'auto torna lucida la vende, perché il suo mestiere è riparare, non collezionare. Il tallone d'Achille: qualche volta il rottame è davvero un rottame.",
    ],
    brief: "Prezzo almeno del 30% sotto il massimo di 52 settimane, liquidità corrente almeno pari a 1, debiti netti sotto metà del valore di Borsa. Vende quando il titolo torna a meno del 10% dal massimo o se la liquidità si assottiglia.",
    ref: "De Bondt e Thaler, 1985",
    sources: ["W. De Bondt, R. Thaler, *Does the Stock Market Overreact?*, Journal of Finance, 1985"],
  },
  special: {
    motto: "Interessante. Qui i conti dicono una cosa e il prezzo un'altra.",
    short: "Compra aziende che valgono in Borsa poco più, o meno, del loro patrimonio.",
    story: [
      "Special Guy indossa l'impermeabile anche ad agosto. Il suo caso è sempre lo stesso: un'azienda possiede palazzi, navi, partecipazioni e contanti, eppure la Borsa la prezza come se valesse poco più dell'arredamento. Chi ha sbagliato i conti? Lui prende il taccuino, confronta prezzo e patrimonio, cerca la cassa e fa un'ultima domanda sulla porta.",
      "La pista l'hanno aperta Rosenberg, Reid e Lanstein (1985), che trovarono rendimenti medi più alti proprio dove il patrimonio era alto rispetto al prezzo. Il suo romanzo preferito è *You Can Be a Stock Market Genius* di Joel Greenblatt (1997), dedicato a scorpori, fusioni e ristrutturazioni.",
      "Va detta la verità: quei casi li legge solo la sera, a letto. Qui lavora con i numeri, non con le notizie, e uno scorporo annunciato ieri gli sfugge. È il suo tallone d'Achille, insieme a certi patrimoni che sulla carta valgono più che nella realtà.",
    ],
    brief: "Prezzo fino a 1,2 volte il patrimonio e cassa generata non negativa; a parità, preferisce chi ha più cassa e meno debiti. Non sceglie titoli di Londra con questa regola, perché il dato non è affidabile. Vende se il prezzo supera 2 volte il patrimonio.",
    ref: "Rosenberg, Reid e Lanstein, 1985",
    sources: ["B. Rosenberg, K. Reid, R. Lanstein, *Persuasive Evidence of Market Inefficiency*, Journal of Portfolio Management, 1985", "J. Greenblatt, *You Can Be a Stock Market Genius*, 1997"],
  },
  quant: {
    motto: "Le opinioni sono finite. Restano i numeri.",
    short: "Dà un voto a ogni azienda su quattro fattori insieme e pesa di più le azioni più calme.",
    story: [
      "Quant Guy non ricorda il nome di nessuna azienda, solo il punteggio. Ha chiesto agli altri della squadra di spiegargli le loro idee, le ha trasformate in quattro colonne e ha smesso di ascoltarli. Prezzo conveniente, qualità, forza recente, tranquillità: ogni azienda prende quattro voti e conta la media. Niente simpatie, niente presentimenti, niente caffè dopo le quattro.",
      "La ricetta ha buoni ingredienti. Asness, Moskowitz e Pedersen, in *Value and Momentum Everywhere* (2013), hanno trovato convenienza e forza in tanti mercati diversi, notando che spesso si muovono in senso opposto e quindi si bilanciano. Ang, Hodrick, Xing e Zhang (2006) hanno mostrato che le azioni più agitate hanno reso in media molto poco.",
      "Perciò dà più peso a chi oscilla meno. Vende senza spiegazioni chi esce dalla parte alta della classifica. Il tallone d'Achille arriva quando i quattro voti sbagliano tutti insieme: allora fissa lo schermo e chiede di riavviare il mercato.",
    ],
    brief: "Media di quattro voti: prezzo e cassa, redditività, rendimento a 12 mesi escluso l'ultimo, bassa volatilità. Pesi inversi alla volatilità. Vende chi esce dai primi posti della classifica (il doppio delle azioni che tiene, almeno 16).",
    ref: "Asness, Moskowitz e Pedersen, 2013",
    sources: ["C. Asness, T. Moskowitz, L. H. Pedersen, *Value and Momentum Everywhere*, Journal of Finance, 2013", "A. Ang, R. Hodrick, Y. Xing, X. Zhang, *The Cross-Section of Volatility and Expected Returns*, Journal of Finance, 2006"],
  },
  megatrend: {
    motto: "Voi guardate il trimestre. Io guardo il 2040.",
    short: "Compra aziende legate a quattro temi: intelligenza artificiale, energia, automazione, longevità.",
    story: [
      "Megatrend Guy parla sempre al futuro. Sulla lavagna ha disegnato quattro frecce: macchine che pensano, energia pulita, fabbriche che si muovono da sole, persone che vivono più a lungo. Per ogni freccia ha un elenco di aziende che ci lavorano davvero, e a ogni giro ne sceglie un po' per tema, così nessuna freccia resta senza arciere. Tra le candidate preferisce chi cresce e chi il mercato sta già premiando.",
      "Di tutta la squadra è l'unico senza una teoria solida alle spalle, e ha l'onestà di ammetterlo: che un tema importante renda di più non è un fatto dimostrato. Anzi, Ben-David, Franzoni, Kim e Moussawi (2023) hanno studiato gli ETF specializzati: nati sull'onda dell'entusiasmo, dopo il lancio hanno in media deluso.",
      "Per questo si è dato un limite: sopra 60 volte gli utili attesi non compra. Il tallone d'Achille è avere ragione troppo presto, o insieme a tutti gli altri.",
    ],
    brief: "Aziende da un elenco fisso per quattro temi, scelte a rotazione tra quelle con ricavi in crescita e buon andamento, sotto 60 volte gli utili attesi. Vende sopra 100 volte.",
    ref: "Critica: Ben-David e altri, 2023",
    sources: ["I. Ben-David, F. Franzoni, B. Kim, R. Moussawi, *Competition for Attention in the ETF Space*, Review of Financial Studies, 2023"],
  },
};

/** nota comune, sotto le schede */
export const FACTOR_NOTE_IT =
  "Se le aziende adatte non bastano a riempire il portafoglio, i criteri si allargano per gradi. A ogni ribilanciamento un fattore cambia al massimo il numero di azioni concesso anche ai giocatori: qualche vendita può quindi slittare. Queste regole sono una versione semplificata, non la replica degli studi citati. Gioco didattico, non consigli d'investimento.";
