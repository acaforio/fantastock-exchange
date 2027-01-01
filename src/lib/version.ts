// VERSIONE DEL SITO E NOTE DI RILASCIO (pagina /about e piè di pagina).
// A ogni pubblicazione: una voce nuova in cima a RELEASES (Grande.Media.Piccola, scelte con l'utente il 4/11/2026):
// Grande = cambia il modo di giocare · Media = funzioni nuove · Piccola = correzioni o sicurezza, nessuna novità visibile.

export type Release = {
  version: string;
  date: string; // giorno della pubblicazione (AAAA-MM-GG)
  title: string;
  kind: "major" | "feature" | "fix";
  items: string[]; // in parole semplici, per i giocatori
};

export const RELEASES: Release[] = [
  {
    version: "3.4.1",
    date: "2027-01-01",
    title: "Calendari delle Borse 2027 completi",
    kind: "fix",
    items: [
      "🗓️ Le Borse dell'India e di Shanghai hanno ora tutte le festività del 2027: i loro titoli restano giocabili nelle stagioni con «Prezzi senza vantaggio».",
      "Aggiunte anche le festività del 2027 che mancavano per Taiwan e Indonesia e le chiusure anticipate di Milano e Singapore. Nessun cambiamento nei risultati già calcolati.",
    ],
  },
  {
    version: "3.4",
    date: "2026-12-31",
    title: "Il Factor Team",
    kind: "feature",
    items: [
      "🧭 Arriva il Factor Team: dieci portafogli fuori gara, uno per strategia (Value Guy, Momentum Guy, Quant Guy…). Chi organizza una stagione nuova può accenderlo fino alla scadenza del 1° portafoglio, in modalità Buy & hold o Ribilancia. Scelgono i titoli da soli e comprano alle stesse chiusure dei giocatori: niente premi né carte, e nessuno perde posizioni.",
      "Nelle classifiche e nel grafico compaiono con il pulsante «Factor Team»; in Dashboard leggi quanti ne stai battendo. Il nome apre la pagina del fattore: identikit con i riferimenti agli studi, portafoglio di ogni sessione, chi entra, chi esce e perché.",
      "Se alla partenza mancano i dati di mercato di un fattore, una nota lo dice e spiega quando entrerà in gara.",
      "📖 In Guida ci sono i dieci personaggi, uno per scheda.",
      "Nelle stagioni nuove un frazionamento delle azioni non falsa più i valori dei benchmark. Le stagioni già partite non cambiano.",
    ],
  },
  {
    version: "3.3.1",
    date: "2026-12-04",
    title: "Calendari delle Borse per il 2027",
    kind: "fix",
    items: [
      "🗓️ Calendari delle Borse aggiornati: Singapore ha ora le festività del 2027, così i suoi titoli restano giocabili nelle stagioni con «Prezzi senza vantaggio» anche dopo il 31 dicembre.",
      "Aggiunte anche alcune festività che mancavano per l'Indonesia e la Corea del Sud, e allungato il calendario dell'Arabia Saudita. Nessun cambiamento nei risultati delle stagioni già giocate.",
    ],
  },
  {
    version: "3.3",
    date: "2026-12-02",
    title: "Il report sessione per sessione",
    kind: "feature",
    items: [
      "📑 Nella pagina di ogni giocatore, sotto il Registro dei ribilanciamenti, c'è il «Report sessione per sessione»: in alto il risultato da inizio stagione (i rendimenti delle sessioni moltiplicati tra loro), poi una riga per sessione da aprire con un clic.",
      "Per ogni titolo: prezzo d'acquisto e ultimo prezzo, variazione nella valuta della Borsa, effetto cambio (se la stagione lo prevede), SSTD, valore iniziale e finale, guadagno e contributo al risultato della sessione. Ci sono anche la liquidità con i suoi interessi, le carte che toccano tutto il portafoglio (Virus, opzioni) e il giorno per giorno di ogni titolo.",
      "I valori sono con le carte, come la colonna SSTD: la somma dei contributi è il rendimento della sessione. Per gli altri giocatori valgono le stesse regole del Registro: solo sessioni già partite e, nell'Arena, solo i compagni di clan.",
    ],
  },
  {
    version: "3.2.1",
    date: "2026-11-30",
    title: "Più sicurezza, meno messaggi inutili",
    kind: "fix",
    items: [
      "🔒 Se cambi la password (dal Profilo, con la domanda segreta o con il reset del Master), gli accessi aperti con la password vecchia su altri telefoni o computer si chiudono da soli.",
      "I collegamenti del sito (messaggi, schede delle stagioni) portano sempre e solo a pagine di FantaStock.",
      "Quando chi organizza una stagione ne cambia i parametri, il messaggio «Regole aggiornate» arriva solo a chi partecipa a quella stagione, non più a tutti.",
      "Il motore chiede i prezzi di ogni titolo una volta sola anche se il titolo è in più stagioni, e alcune librerie sono state aggiornate con le ultime correzioni di sicurezza. Nessun cambiamento nei risultati.",
    ],
  },
  {
    version: "3.2",
    date: "2026-11-29",
    title: "Tutti possono organizzare una stagione",
    kind: "feature",
    items: [
      "⭐ Ogni giocatore è «Privilege»: dalla pagina Organizza (nel Profilo e nella Dashboard) puoi aprire le tue stagioni, anche Take Profit Arena, e modificarle fino alla scadenza del 1° portafoglio. Continui a giocare come sempre. Al massimo 2 stagioni aperte create da te nello stesso momento.",
      "Il Master resta il responsabile del gioco: può togliere (e ridare) il Privilege, modificare o eliminare qualsiasi stagione, bloccare o eliminare un account. Riceve un messaggio quando si iscrive un giocatore nuovo e quando un giocatore apre una stagione.",
      "Se viene eliminato l'account del Leader di un clan, il ruolo passa al membro entrato per primo (prima il clan restava senza Leader).",
    ],
  },
  {
    version: "3.1",
    date: "2026-11-29",
    title: "Password dimenticata? Ci pensi da solo",
    kind: "feature",
    items: [
      "🔐 Domanda segreta: chi si iscrive sceglie una domanda e la sua risposta. Se dimentichi la password, nella pagina di accesso premi «Password dimenticata?», rispondi e ne scegli una nuova da solo, senza email e senza aspettare il Master (che riceve comunque un avviso). Maiuscole, accenti e spazi della risposta non contano.",
      "Sei già iscritto? Aggiungi la tua domanda segreta dal Profilo (serve la password attuale): finché non ce l'hai, per una password dimenticata devi chiedere al Master.",
      "Per sicurezza la risposta è salvata cifrata (nessuno può leggerla, nemmeno il Master), dopo 5 risposte sbagliate il recupero si ferma per un'ora e, se la password viene cambiata così, lo trovi scritto nella campanella.",
      "🌐 Con le lingue accese, chi non è ancora entrato vede accesso, registrazione, Guida e About in inglese; con il mappamondo può passare all'italiano. Chi è già iscritto continua a vedere la sua lingua.",
    ],
  },
  {
    version: "3.0",
    date: "2026-11-28",
    title: "FantaStock parla anche inglese",
    kind: "major",
    items: [
      "🌐 Il sito è pronto in italiano e in inglese: menu, pagine, messaggi della campanella, notizie, Guida, Regolamento delle stagioni e note di versione. Il Master accende le lingue da Master → Impostazioni; da quel momento ognuno sceglie la sua con il mappamondo in alto o nel Profilo.",
      "In inglese numeri, date e importi si scrivono all'inglese ($3,020 · +5.74% · Mon 16 Nov); gli orari restano sempre in ora italiana. Nickname, nomi di stagioni e clan, motti e messaggi della Radio restano come sono stati scritti.",
      "Messaggi e notizie si leggono nella lingua di chi li apre (quelli arrivati prima di questa versione restano in italiano).",
      "🔒 Aggiornamento di sicurezza del motore del sito (Next.js 16.4.6), nessun cambiamento nel gioco.",
    ],
  },
  {
    version: "2.5",
    date: "2026-11-21",
    title: "Arena: la gara dei giocatori nel dettaglio",
    kind: "feature",
    items: [
      "🏟️ Classifiche → Giocatori: sotto la classifica di stagione trovi la gara della sessione (rendimento di sessione, ultimo giorno e valore di ognuno), i rendimenti sessione per sessione e il grafico dei portafogli giorno per giorno, tutti da 0% a inizio stagione, aggiornato con i prezzi provvisori e la sera con i risultati ufficiali.",
      "👥 Nella composizione del Fondo del tuo clan, sotto ogni titolo, vedi chi lo possiede: la sua parte del peso nel Fondo e la sua quota del titolo. Nel Fondo dei clan avversari i nomi restano segreti.",
    ],
  },
  {
    version: "2.4.1",
    date: "2026-11-21",
    title: "Più leggibile sul telefono",
    kind: "fix",
    items: [
      "📱 Portafoglio sul telefono: ogni titolo è una scheda ordinata, con valore e SSTD accanto al nome e poi peso, 1D, cambio, acquisto e prezzo. Niente più numeri che vanno a capo, anche con prezzi molto alti; il significato del ⏸ è spiegato una volta sola sotto la tabella.",
      "🏟️ Take Profit Arena: il riquadro dei Fondi mostra in evidenza il tuo clan («★ Il tuo clan»), il rendimento in grande e valore e 1D allineati; la classifica dei giocatori ha rendimento, distacco e contributo su una riga.",
      "📋 Nella pagina del clan la composizione del Fondo ha tutte le informazioni del Fondo della stagione: pesi all'acquisto e di oggi, investito, valore, variazione e contributo di ogni titolo.",
      "👥 La tabella della rosa nel Portafoglio dice la scadenza e, una volta sola, cosa succede a chi non ribilancia; nel grafico della gara i nomi dei clan non vengono più tagliati.",
    ],
  },
  {
    version: "2.4",
    date: "2026-11-18",
    title: "Nuovo look «Terminale di lusso»",
    kind: "feature",
    items: [
      "🖥️ Tutto il sito ha un aspetto nuovo, stile terminale di Borsa: fondo nero, fasce blu notte, etichette ambra, numeri in carattere da terminale e frecce ▲▼ accanto a ogni rialzo e ribasso. Le regole del gioco non cambiano.",
      "📊 In Dashboard trovi subito in cima la tua posizione e il tuo portafoglio; poi stagioni e carte, il tabellone, la classifica e le notizie.",
      "📱 Sul telefono il menu è una griglia sempre visibile e le tabelle diventano schede da leggere senza scorrere di lato.",
      "⏸ Nella foto provvisoria, i titoli la cui Borsa oggi non ha ancora aperto (es. Wall Street prima delle 15:30) o è chiusa per festa hanno 1D, SSTD e FXSTD in grigio con ⏸: tornano validi con la prima foto dopo l'apertura.",
      "📈 Corretto il grafico della gara (anche quella tra i clan): tutte le linee partono da 0% il giorno dell'acquisto e il grafico c'è già dal primo giorno.",
    ],
  },
  {
    version: "2.3",
    date: "2026-11-11",
    title: "Organizzatori e classifica dei singoli nell'Arena",
    kind: "feature",
    items: [
      "✏️ Le regole di una stagione (date, durata e tutti i parametri) si possono cambiare fino alla scadenza del 1° portafoglio: tutti ricevono un messaggio. Se il tuo portafoglio non rispetta più le regole nuove, il messaggio ti chiede di rifarlo.",
      "⭐ Stato «Privilege»: il Master può darlo a un giocatore, che potrà aprire le sue stagioni (anche Take Profit Arena) dalla pagina Organizza, continuando a giocare. Il tuo stato (Ordinary o Privilege) è nel Profilo.",
      "🛡️ I clan nascono subito, senza aspettare l'approvazione del Master; il Leader può cambiare nome, motto e stemma quando vuole.",
      "🏟️ Take Profit Arena: oltre al clan vincitore, la classifica individuale di tutti i giocatori col loro clan (solo performance, anche durante la gara con i prezzi provvisori). Vince solo il primo, il Campione dell'Arena, che va nell'Albo d'oro.",
    ],
  },
  {
    version: "2.2",
    date: "2026-11-08",
    title: "L'orologio delle Borse",
    kind: "feature",
    items: [
      "🕰️ Orologio delle Borse nel Portafoglio (stagioni con «Prezzi senza vantaggio»): per ogni Borsa il suffisso del ticker (es. .T = Tokyo), fino a quando puoi cambiarne i titoli in ora italiana e il conto alla rovescia. Si vede già dal primo portafoglio, prima di scegliere.",
      "Nella ricerca i titoli di una Borsa già chiusa hanno il lucchetto; se stai per perdere delle modifiche compare «Registra prima di…», e «Ripristina» rimette a posto i titoli di una Borsa chiusa.",
      "In Dashboard, sotto il timer della scadenza, i timer più piccoli delle Borse principali (Tokyo, Europa, Wall Street…).",
      "Con «Prezzi senza vantaggio», dalla 2ª sessione il ribilanciamento si apre la sera prima, alla chiusura di Wall Street: così anche con un solo giorno c'è tempo per i titoli di Sydney, Tokyo e delle altre Borse asiatiche.",
    ],
  },
  {
    version: "2.1",
    date: "2026-11-07",
    title: "La Radio del Clan",
    kind: "feature",
    items: [
      "📻 Radio del Clan: la chat privata del clan per ogni Arena. Si accende alla partenza dell'Arena, la scrivono tutti i membri del clan e a fine Arena resta da rileggere.",
      "I messaggi nuovi si contano nel menu («Clan (2)»); nel Portafoglio dell'Arena leggi gli ultimi messaggi e rispondi al volo; il Leader può fissarne uno in cima.",
      "Portafoglio dell'Arena: se non sei nella rosa, ti dice cosa manca (entrare in un clan, l'iscrizione del Leader, la rosa) e dove andare.",
    ],
  },
  {
    version: "2.0.1",
    date: "2026-11-07",
    title: "Clan sempre aperti",
    kind: "fix",
    items: [
      "Creare un clan o entrarci si può sempre, anche con un'Arena già aperta: prima il pulsante «Crea un clan» spariva.",
      "Chi è nella rosa di un'Arena resta nel clan fino alla sua fine; il Master trova nella pagina Clan dove si creano i clan.",
    ],
  },
  {
    version: "2.0",
    date: "2026-11-07",
    title: "Più stagioni insieme e la Take Profit Arena",
    kind: "major",
    items: [
      "Il Master può aprire più stagioni insieme: scegli a quali partecipare con «Partecipa» e passi da una all'altra con le schede in cima alle pagine.",
      "Take Profit Arena: si gioca in clan, vince il Fondo del Clan migliore, con i Top 3 Contributors nell'Albo d'oro.",
      "Messaggi: la campanella con promemoria delle scadenze, carte vinte, attacchi subiti e notizie del clan.",
      "Albo d'oro → Players: le statistiche di carriera di ogni giocatore.",
      "Guida generale per tutti e Regolamento di ogni stagione con i suoi numeri; pagina About con le note di rilascio.",
      "Correzione: una Borsa estera chiusa per festa (come Tokyo il 3/11) non ritarda più la chiusura della sessione.",
    ],
  },
  {
    version: "1.11",
    date: "2026-10-31",
    title: "Liquidità ed effetto cambio",
    kind: "feature",
    items: ["Regole nuove a scelta del Master: liquidità remunerata ed effetto cambio in euro o dollari.", "Guida riorganizzata e spiegazione con esempio di ogni carta."],
  },
  {
    version: "1.10",
    date: "2026-10-31",
    title: "Classifica di stagione in diretta",
    kind: "feature",
    items: ["Classifica di stagione provvisoria durante la giornata, contributo in % nel Registro, avatar «Gerarchia»."],
  },
  { version: "1.9", date: "2026-10-31", title: "Prezzi senza vantaggio", kind: "feature", items: ["Ogni titolo si compra alla chiusura della sua Borsa (regola a scelta del Master)."] },
  { version: "1.8", date: "2026-10-31", title: "Carte opzioni", kind: "feature", items: ["Airbag e Autostop: opzioni vere sul portafoglio, con premio calcolato con Black & Scholes."] },
  { version: "1.7", date: "2026-10-24", title: "Grafici della gara liberi", kind: "feature", items: ["Scegli chi vedere nel grafico; il diamante diventa l'icona del Fondo."] },
  { version: "1.6.1", date: "2026-10-24", title: "Aggiornamento di sicurezza", kind: "fix", items: ["Motore del sito aggiornato, nessun cambiamento nel gioco."] },
  {
    version: "1.6",
    date: "2026-10-23",
    title: "Colonne 1D e SSTD, Registro dei ribilanciamenti",
    kind: "feature",
    items: ["Variazione del giorno e della sessione per ogni titolo; cosa hai cambiato a ogni sessione e quanto ti ha reso."],
  },
  { version: "1.5", date: "2026-10-20", title: "Fondo della stagione", kind: "feature", items: ["Il Fondo di tutti noi insieme; benchmark con indici ed ETF."] },
  { version: "1.4", date: "2026-10-18", title: "Carte degli scatti", kind: "feature", items: ["Colpo di K. e Robin Hood; al massimo 2 carte usate a sessione."] },
  {
    version: "1.3",
    date: "2026-10-18",
    title: "Benchmark e Master organizzatore",
    kind: "feature",
    items: ["Confronto con Warren Buffett e gli altri grandi dal modulo 13F; capitalizzazione minima."],
  },
  { version: "1.2", date: "2026-10-18", title: "Carte riviste", kind: "feature", items: ["Regola dei tempi unica per tutte le carte, foto provvisorie ogni 15 minuti."] },
  { version: "1.1", date: "2026-10-14", title: "Prezzi più affidabili", kind: "fix", items: ["Prezzi di Yahoo in ritardo gestiti, pagine più veloci, sveglia automatica."] },
  { version: "1.0", date: "2026-10-11", title: "FantaStock è online", kind: "feature", items: ["Portafogli, motore serale, classifiche, premi, carte e Guida."] },
];

/** Versione pubblicata (la prima delle note di rilascio) */
export const APP_VERSION = RELEASES[0].version;
export const APP_RELEASE_DATE = RELEASES[0].date;
/** Giorno della messa online */
export const ONLINE_SINCE = RELEASES.at(-1)!.date;
