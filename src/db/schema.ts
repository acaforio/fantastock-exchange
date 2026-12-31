import {
  pgTable,
  serial,
  integer,
  text,
  varchar,
  boolean,
  timestamp,
  doublePrecision,
  jsonb,
  primaryKey,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import type { FactorStock } from "../lib/factors";
import type { StoredText } from "../lib/notice-text";

// Le date di borsa sono salvate come testo "YYYY-MM-DD" (giorno di borsa USA).

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    nickname: varchar("nickname", { length: 24 }).notNull(),
    nicknameLower: varchar("nickname_lower", { length: 24 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    avatar: text("avatar").notNull(), // "stile:seme" DiceBear
    role: varchar("role", { length: 10 }).notNull().default("player"), // master | player
    // stato «Privilege» (di base per tutti dalla 3.2; il Master lo toglie e lo ridà): il giocatore può anche creare e gestire le sue stagioni; resta un giocatore in tutto il resto
    privileged: boolean("privileged").notNull().default(true),
    mustChangePassword: boolean("must_change_password").notNull().default(false),
    blocked: boolean("blocked").notNull().default(false),
    // protezione dai tentativi a raffica: errori di password consecutivi e blocco temporaneo dell'accesso
    failedLogins: integer("failed_logins").notNull().default(0),
    loginLockedUntil: timestamp("login_locked_until", { withTimezone: true }),
    // lingua scelta dal giocatore (Profilo o icona 🌐); vuota = segue la lingua predefinita del sito
    locale: varchar("locale", { length: 8 }),
    // password dimenticata: domanda segreta scritta dal giocatore e risposta normalizzata e cifrata (vuote negli account nati prima della 3.1)
    secretQuestion: varchar("secret_question", { length: 120 }),
    secretAnswerHash: text("secret_answer_hash"),
    // risposte sbagliate di fila e blocco temporaneo del recupero (separati dagli errori di login)
    recoveryFailed: integer("recovery_failed").notNull().default(0),
    recoveryLockedUntil: timestamp("recovery_locked_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("users_nickname_lower_idx").on(t.nicknameLower)],
);

export const seasons = pgTable("seasons", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 60 }).notNull(),
  // scheduled (pre-stagione) | active | finished | noquorum (Arena non partita)
  status: varchar("status", { length: 12 }).notNull().default("scheduled"),
  isTest: boolean("is_test").notNull().default(false),
  startDate: varchar("start_date", { length: 10 }).notNull(), // primo giorno della sessione 1
  seasonDays: integer("season_days").notNull(),
  sessionDays: integer("session_days").notNull(),
  rebalanceDays: integer("rebalance_days").notNull(),
  numSessions: integer("num_sessions").notNull(),
  numStocks: integer("num_stocks").notNull(),
  maxChanges: integer("max_changes").notNull(),
  rewards: jsonb("rewards").$type<number[]>().notNull(),
  rewardSharePct: doublePrecision("reward_share_pct").notNull().default(30), // % di giocatori premiati (min 3, max = righe della tabella)
  dailyReward: doublePrecision("daily_reward").notNull().default(50), // "Toro del giorno": premio al miglior risultato di ogni giornata
  // carte attive in questa stagione (jolly, virus, scudo, paracadute, mercato, congelamento)
  enabledCards: jsonb("enabled_cards").$type<string[]>().notNull().default(["jolly", "virus", "scudo", "paracadute", "mercato", "congelamento"]),
  // Paracadute: perdita massima dell'azione protetta = parachuteDailyPct% per ogni giorno coperto dalla carta, al massimo parachuteMaxPct%
  parachuteDailyPct: doublePrecision("parachute_daily_pct").notNull().default(1),
  parachuteMaxPct: doublePrecision("parachute_max_pct").notNull().default(5),
  // benchmark di confronto scelti dal Master (id della libreria `benchmarks`): congelati all'acquisto della 1ª sessione
  benchmarkIds: jsonb("benchmark_ids").$type<number[]>().notNull().default([]),
  // «Factor Team»: 10 fattori fuori gara. off | hold (comprati e tenuti fermi) | rebalance (riportati alla loro regola a ogni scadenza)
  factorTeam: varchar("factor_team", { length: 10 }).$type<"off" | "hold" | "rebalance">().notNull().default("off"),
  // capitalizzazione minima (in dollari) delle azioni che i giocatori possono scegliere; 0 = nessun limite
  minMarketCap: doublePrecision("min_market_cap").notNull().default(0),
  // Scatti (carte Colpo di K. e Robin Hood): rialzo di un giorno oltre spikeSigma deviazioni standard (3 mesi) E oltre spikeMinPct %
  spikeSigma: doublePrecision("spike_sigma").notNull().default(3),
  spikeMinPct: doublePrecision("spike_min_pct").notNull().default(10),
  // Opzioni (Airbag e Autostop): premio = Black & Scholes × (1 + ricarico); volatilità minima del portafoglio e dei titoli con poca storia; tasso r
  optionMarkupPct: doublePrecision("option_markup_pct").notNull().default(20),
  optionVolFloorPct: doublePrecision("option_vol_floor_pct").notNull().default(10),
  optionNewStockVolPct: doublePrecision("option_new_stock_vol_pct").notNull().default(60),
  optionRatePct: doublePrecision("option_rate_pct").notNull().default(0),
  // «Prezzi senza vantaggio»: blocco per Borsa nel ribilanciamento, carte e opzioni dalla prima chiusura dopo la giocata
  fairTiming: boolean("fair_timing").notNull().default(false),
  // Liquidità remunerata: le azioni possono pesare in tutto tra 100 − cashMaxPct e 100%; il resto rende cashRatePct% annuo
  // (giorni di gara / 252), accreditato a fine sessione. 0 = niente liquidità
  cashMaxPct: doublePrecision("cash_max_pct").notNull().default(0),
  cashRatePct: doublePrecision("cash_rate_pct").notNull().default(0),
  // Effetto cambio: valori, premi e performance nella valuta base (EUR o USD); spento = prezzi in valuta locale e importi in $ come sempre
  fxEnabled: boolean("fx_enabled").notNull().default(false),
  baseCurrency: varchar("base_currency", { length: 3 }).notNull().default("USD"),
  // Iscrizione: false = come sempre (alla 1ª sessione entrano tutti i giocatori registrati), true = gioca solo chi si iscrive (`season_entries`)
  enrollment: boolean("enrollment").notNull().default(false),
  // Modalità: classic | arena (Take Profit Arena: gareggiano i Fondi dei Clan, solo performance, niente carte né premi)
  mode: varchar("mode", { length: 10 }).notNull().default("classic"),
  // Arena: quota del Fondo avversario visibile (titoli più pesanti fino a coprire X% del valore) e quorum (% del clan più numeroso, minimo 2)
  arenaVisiblePct: doublePrecision("arena_visible_pct").notNull().default(50),
  arenaQuorumPct: doublePrecision("arena_quorum_pct").notNull().default(40),
  initialCapital: doublePrecision("initial_capital").notNull(),
  missingPenaltyPct: doublePrecision("missing_penalty_pct").notNull(),
  // chi l'ha creata: null = il Master (stagioni di prima), altrimenti l'utente (Master o giocatore «Privilege»)
  createdBy: integer("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: serial("id").primaryKey(),
    seasonId: integer("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    entryDate: varchar("entry_date", { length: 10 }).notNull(), // chiusura d'acquisto
    startDate: varchar("start_date", { length: 10 }).notNull(),
    endDate: varchar("end_date", { length: 10 }).notNull(),
    rebalanceStartDate: varchar("rebalance_start_date", { length: 10 }).notNull(),
    // upcoming | active | closed
    status: varchar("status", { length: 10 }).notNull().default("upcoming"),
  },
  (t) => [uniqueIndex("sessions_season_number_idx").on(t.seasonId, t.number)],
);

export const stocks = pgTable("stocks", {
  symbol: varchar("symbol", { length: 24 }).primaryKey(),
  name: text("name").notNull(),
  exchange: varchar("exchange", { length: 40 }).notNull().default(""),
  currency: varchar("currency", { length: 8 }).notNull().default(""),
  timezone: varchar("timezone", { length: 40 }).notNull().default("America/New_York"),
  logoUrl: text("logo_url"),
  logoCheckedAt: timestamp("logo_checked_at", { withTimezone: true }),
  sector: varchar("sector", { length: 60 }), // settore Yahoo (in inglese, tradotto in pagina)
  industry: varchar("industry", { length: 120 }),
  marketCap: doublePrecision("market_cap"), // capitalizzazione nella valuta del titolo (ultimo valore noto)
  // EQUITY (azione: sceglibile dai giocatori) | INDEX (indice: solo per i benchmark)
  quoteType: varchar("quote_type", { length: 16 }).notNull().default("EQUITY"),
  profileCheckedAt: timestamp("profile_checked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const prices = pgTable(
  "prices",
  {
    symbol: varchar("symbol", { length: 24 }).notNull(),
    date: varchar("date", { length: 10 }).notNull(),
    close: doublePrecision("close").notNull(),
    // yahoo (chiusura dello storico) | last (ultimo prezzo a mercato chiuso, in attesa dello storico) | manual (inserito dal Master)
    source: varchar("source", { length: 8 }).$type<"yahoo" | "last" | "manual">().notNull().default("yahoo"),
  },
  (t) => [primaryKey({ columns: [t.symbol, t.date] })],
);

// Correzioni dei prezzi fatte dal Master (registro visibile, per trasparenza)
export const priceCorrections = pgTable("price_corrections", {
  id: serial("id").primaryKey(),
  symbol: varchar("symbol", { length: 24 }).notNull(),
  date: varchar("date", { length: 10 }).notNull(),
  action: varchar("action", { length: 8 }).notNull(), // manual (prezzo inserito) | remove (tolta: torna Yahoo)
  oldClose: doublePrecision("old_close"),
  newClose: doublePrecision("new_close"),
  note: text("note"),
  userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Foto provvisoria dei prezzi durante la giornata (solo l'ultima; sostituita dal dato ufficiale della sera)
export const livePrices = pgTable("live_prices", {
  symbol: varchar("symbol", { length: 24 }).primaryKey(),
  date: varchar("date", { length: 10 }).notNull(), // giorno di Borsa USA a cui si riferisce la foto
  price: doublePrecision("price").notNull(),
  marketTime: timestamp("market_time", { withTimezone: true }), // ora dell'ultimo scambio secondo Yahoo
  takenAt: timestamp("taken_at", { withTimezone: true }).notNull().defaultNow(),
});

// Iscritti a una stagione (solo stagioni con `enrollment`): chi si iscrive dopo l'acquisto della 1ª sessione entra dalla successiva.
// Nell'Arena `clanId` = il clan per cui gioca (la rosa scelta dal Leader)
export const seasonEntries = pgTable(
  "season_entries",
  {
    seasonId: integer("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
    clanId: integer("clan_id").references(() => clans.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.seasonId, t.userId] })],
);

// Clan (Take Profit Arena): creati liberamente da un giocatore (il Leader), senza approvazione. Stemma = codice di src/lib/clan-logos.ts
export const clans = pgTable(
  "clans",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 40 }).notNull(),
    nameLower: varchar("name_lower", { length: 40 }).notNull(),
    motto: varchar("motto", { length: 80 }).notNull().default(""),
    logo: varchar("logo", { length: 8 }).notNull(),
    leaderId: integer("leader_id").references(() => users.id, { onDelete: "set null" }),
    // approved (attivo) | dissolved; pending/rejected solo nei dati di prima della 2.3 (approvazione del Master, tolta)
    status: varchar("status", { length: 10 }).notNull().default("approved"),
    note: text("note"), // motivo del Master (rifiuto, scioglimento)
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("clans_name_lower_idx").on(t.nameLower)],
);

// Membri dei clan: un giocatore in un solo clan (massimo 20 per clan, controllato dal codice)
export const clanMembers = pgTable(
  "clan_members",
  {
    clanId: integer("clan_id")
      .notNull()
      .references(() => clans.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.clanId, t.userId] }), uniqueIndex("clan_members_user_idx").on(t.userId)],
);

// Clan iscritti a una stagione Arena (dal Leader); `excluded` = rimasto fuori alla scadenza perché sotto il quorum
export const seasonClans = pgTable(
  "season_clans",
  {
    seasonId: integer("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "cascade" }),
    clanId: integer("clan_id")
      .notNull()
      .references(() => clans.id, { onDelete: "cascade" }),
    enrolledAt: timestamp("enrolled_at", { withTimezone: true }).notNull().defaultNow(),
    excluded: boolean("excluded").notNull().default(false),
    radioPinnedId: integer("radio_pinned_id"), // Radio del Clan: messaggio fissato in cima dal Leader (vuoto = nessuno)
  },
  (t) => [primaryKey({ columns: [t.seasonId, t.clanId] })],
);

// RADIO DEL CLAN (dal 7/11/2026, scelte dell'utente): un canale per clan e Arena, scrivono tutti i membri del clan,
// il Master legge tutto e cancella; a fine Arena resta in sola lettura; se il clan si scioglie i messaggi si cancellano.
export const radioMessages = pgTable(
  "radio_messages",
  {
    id: serial("id").primaryKey(),
    seasonId: integer("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "cascade" }),
    clanId: integer("clan_id")
      .notNull()
      .references(() => clans.id, { onDelete: "cascade" }),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: varchar("deleted_by", { length: 10 }), // author | master
  },
  (t) => [index("radio_messages_channel_idx").on(t.seasonId, t.clanId, t.id)],
);

// Fin dove ogni giocatore ha letto la Radio di un canale (numero dei non letti nel menu)
export const radioReads = pgTable(
  "radio_reads",
  {
    seasonId: integer("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "cascade" }),
    clanId: integer("clan_id")
      .notNull()
      .references(() => clans.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lastReadId: integer("last_read_id").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.seasonId, t.clanId, t.userId] })],
);

export const portfolios = pgTable(
  "portfolios",
  {
    id: serial("id").primaryKey(),
    sessionId: integer("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 40 }).notNull(),
    // draft (bozza in ribilanciamento) | live (in gara) | penalty (non consegnato)
    status: varchar("status", { length: 10 }).notNull().default("draft"),
    // submitted | copied | penalty
    origin: varchar("origin", { length: 10 }).notNull().default("submitted"),
    startValue: doublePrecision("start_value"),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("portfolios_session_user_idx").on(t.sessionId, t.userId)],
);

// Storico delle bozze: una riga a ogni registrazione (ora del gioco). Con «Prezzi senza vantaggio» il motore controlla
// che i titoli di una Borsa non siano cambiati dopo la sua chiusura vera.
export const portfolioVersions = pgTable(
  "portfolio_versions",
  {
    id: serial("id").primaryKey(),
    sessionId: integer("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    savedAt: timestamp("saved_at", { withTimezone: true }).notNull(),
    name: varchar("name", { length: 40 }).notNull(),
    items: jsonb("items").$type<{ symbol: string; weight: number }[]>().notNull(),
    // submitted (registrata dal giocatore) | repaired (corretta dal sito per il Colpo di K.)
    origin: varchar("origin", { length: 10 }).notNull().default("submitted"),
  },
  (t) => [index("portfolio_versions_session_user_idx").on(t.sessionId, t.userId)],
);

export const portfolioItems = pgTable(
  "portfolio_items",
  {
    id: serial("id").primaryKey(),
    portfolioId: integer("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "cascade" }),
    symbol: varchar("symbol", { length: 24 }).notNull(),
    weight: doublePrecision("weight").notNull(), // percentuale 1..100
    entryPrice: doublePrecision("entry_price"), // prezzo d'acquisto nella valuta della Borsa
    shares: doublePrecision("shares"),
    // effetto cambio: valuta base per 1 unità di prezzo del titolo all'acquisto (null = senza effetto cambio)
    entryFx: doublePrecision("entry_fx"),
  },
  (t) => [index("portfolio_items_portfolio_idx").on(t.portfolioId)],
);

// Valori giornalieri (ricalcolati dal motore serale e quando si usa una carta)
export const dailySnapshots = pgTable(
  "daily_snapshots",
  {
    portfolioId: integer("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "cascade" }),
    date: varchar("date", { length: 10 }).notNull(),
    rawValue: doublePrecision("raw_value").notNull(), // senza effetto carte
    value: doublePrecision("value").notNull(), // effettivo (con Jolly/Virus)
    dailyReturn: doublePrecision("daily_return").notNull(),
    cumReturn: doublePrecision("cum_return").notNull(),
    optionValue: doublePrecision("option_value").notNull().default(0), // opzione comprata: incasso se finisse oggi − premio (già dentro `value`)
  },
  (t) => [primaryKey({ columns: [t.portfolioId, t.date] })],
);

// Valori provvisori dell'ultima foto dei prezzi (uno per portafoglio in gara)
export const liveSnapshots = pgTable("live_snapshots", {
  portfolioId: integer("portfolio_id")
    .primaryKey()
    .references(() => portfolios.id, { onDelete: "cascade" }),
  date: varchar("date", { length: 10 }).notNull(),
  rawValue: doublePrecision("raw_value").notNull(),
  value: doublePrecision("value").notNull(),
  dailyReturn: doublePrecision("daily_return").notNull(),
  cumReturn: doublePrecision("cum_return").notNull(),
  optionValue: doublePrecision("option_value").notNull().default(0),
  takenAt: timestamp("taken_at", { withTimezone: true }).notNull().defaultNow(),
});

export const powerCards = pgTable(
  "power_cards",
  {
    id: serial("id").primaryKey(),
    seasonId: integer("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: varchar("type", { length: 14 }).notNull(), // jolly | virus | scudo | paracadute | mercato | congelamento | colpo | robinhood
    earnedSessionId: integer("earned_session_id").notNull(),
    usableSessionId: integer("usable_session_id").notNull(),
    sourceSymbol: varchar("source_symbol", { length: 24 }).notNull(),
    // available | used | expired
    status: varchar("status", { length: 10 }).notNull().default("available"),
    usedAt: timestamp("used_at", { withTimezone: true }),
    targetSymbol: varchar("target_symbol", { length: 24 }),
    targetUserId: integer("target_user_id"),
    startDate: varchar("start_date", { length: 10 }), // primo giorno di Borsa in cui la carta vale (il giorno dopo la giocata), fino a fine sessione
    swapSymbol: varchar("swap_symbol", { length: 24 }), // Mercato di riparazione: titolo comprato al posto di targetSymbol
    blocked: boolean("blocked").notNull().default(false), // attacco parato da uno Scudo
    effectPct: doublePrecision("effect_pct"), // effetto della carta sulla performance di sessione del portafoglio colpito
    bonusPct: doublePrecision("bonus_pct"), // Robin Hood: quota di extra-rendimento (frazione) da aggiungere a un titolo a fine sessione
    // Opzioni (Airbag e Autostop): nozionale = valore del portafoglio a inizio sessione; premio pagato (frazione del nozionale, null = non comprata);
    // volatilità annua usata; richieste di prezzo fatte (max 2); proposte calcolate all'assegnazione (per l'Autostop una per ognuno dei 4 riferimenti)
    notional: doublePrecision("notional"),
    premiumPct: doublePrecision("premium_pct"),
    sigma: doublePrecision("sigma"),
    quotesUsed: integer("quotes_used").notNull().default(0),
    offers: jsonb("offers").$type<OptionOffer[]>(),
  },
  (t) => [index("power_cards_user_idx").on(t.userId)],
);

/** Proposta di un'opzione: portafoglio sottostante (per l'Airbag il proprio), volatilità e premio indicativo (spot = strike) */
export type OptionOffer = {
  userId: number; // giocatore del portafoglio sottostante
  portfolioId: number;
  strike: number; // valore del portafoglio sottostante a inizio sessione
  sigma: number; // volatilità annua usata (la più alta tra 3 mesi, media esponenziale e minimo)
  sigma3m: number | null;
  sigmaEwma: number | null;
  premiumPct: number; // premio indicativo (frazione del nozionale)
  fairPct: number; // prezzo equo senza ricarico
  stocks: { symbol: string; weight: number; sigma: number; fallback: boolean }[];
};

/** Richiesta di prezzo «Fai il prezzo»: valore del momento e premio di ogni proposta, valido 5 minuti */
export type OptionQuoteOffer = {
  userId: number;
  spot: number;
  strike: number;
  sigma: number;
  fairPct: number;
  premiumPct: number;
  prices: { symbol: string; price: number }[];
  // «Prezzi senza vantaggio»: partenza differita (base = chiusura di `base`, vale da `start`); strike = valore a quella chiusura
  base?: string;
  start?: string;
};

export const optionQuotes = pgTable(
  "option_quotes",
  {
    id: serial("id").primaryKey(),
    cardId: integer("card_id")
      .notNull()
      .references(() => powerCards.id, { onDelete: "cascade" }),
    number: integer("number").notNull(), // 1 o 2 (la 2ª è definitiva)
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    offers: jsonb("offers").$type<OptionQuoteOffer[]>().notNull(),
  },
  (t) => [index("option_quotes_card_idx").on(t.cardId)],
);

export const sessionResults = pgTable(
  "session_results",
  {
    sessionId: integer("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    portfolioId: integer("portfolio_id").notNull(),
    startValue: doublePrecision("start_value").notNull(),
    endValue: doublePrecision("end_value").notNull(),
    returnPct: doublePrecision("return_pct").notNull(),
    rank: integer("rank").notNull(),
    reward: doublePrecision("reward").notNull().default(0), // premio di posizione
    dailyReward: doublePrecision("daily_reward").notNull().default(0), // somma dei premi "Toro del giorno"
    rawEndValue: doublePrecision("raw_end_value"), // valore finale senza l'effetto delle carte
  },
  (t) => [primaryKey({ columns: [t.sessionId, t.userId] })],
);

// Premi "Toro del giorno": miglior risultato di ogni giornata di gara (a pari merito, premio intero a ciascuno)
export const dailyAwards = pgTable(
  "daily_awards",
  {
    sessionId: integer("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    date: varchar("date", { length: 10 }).notNull(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    dailyReturn: doublePrecision("daily_return").notNull(),
    amount: doublePrecision("amount").notNull(),
  },
  (t) => [primaryKey({ columns: [t.sessionId, t.date, t.userId] })],
);

// Scatti: rialzi eccezionali di un'azione in gara in un giorno (carte Colpo di K. e Robin Hood), ricalcolati dal motore finché la sessione è in gara
export const stockSpikes = pgTable(
  "stock_spikes",
  {
    sessionId: integer("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    date: varchar("date", { length: 10 }).notNull(),
    symbol: varchar("symbol", { length: 24 }).notNull(),
    dailyReturn: doublePrecision("daily_return").notNull(), // rialzo del giorno (frazione)
    sigma: doublePrecision("sigma"), // deviazione standard dei rendimenti giornalieri dei 3 mesi prima (null = storia troppo corta)
    threshold: doublePrecision("threshold").notNull(), // soglia superata (la più alta tra N×σ e il minimo %)
    extra: doublePrecision("extra").notNull(), // rialzo oltre la soglia, da dividere con le Robin Hood
    holders: jsonb("holders").$type<number[]>().notNull(), // giocatori che avevano l'azione (Colpo di K.)
    recipients: jsonb("recipients").$type<number[]>().notNull(), // giocatori in gara senza l'azione (Robin Hood)
  },
  (t) => [primaryKey({ columns: [t.sessionId, t.date, t.symbol] })],
);

// Notizie di gioco per la dashboard
export const events = pgTable("events", {
  id: serial("id").primaryKey(),
  seasonId: integer("season_id").references(() => seasons.id, { onDelete: "cascade" }),
  type: varchar("type", { length: 20 }).notNull(),
  message: text("message").notNull(),
  // frase nel dizionario e suoi valori: la notizia si compone nella lingua di chi la legge
  // (`message` resta sempre scritto in italiano, così la versione precedente del sito continua a mostrarla)
  textKey: varchar("text_key", { length: 80 }),
  textParams: jsonb("text_params"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Messaggi per un utente (sezione Messaggi, pallino delle non lette): notifiche di gioco;
// `senderId` è pronto per la futura messaggistica tra utenti (oggi sempre vuoto = il sito)
export const messages = pgTable(
  "messages",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    senderId: integer("sender_id").references(() => users.id, { onDelete: "set null" }),
    seasonId: integer("season_id").references(() => seasons.id, { onDelete: "cascade" }),
    clanId: integer("clan_id"),
    kind: varchar("kind", { length: 20 }).notNull(), // scadenza | portafoglio | carta | attacco | clan | arena | stagione | account
    title: varchar("title", { length: 160 }).notNull(),
    body: text("body"),
    link: varchar("link", { length: 200 }),
    // frase nel dizionario e suoi valori: il messaggio si compone nella lingua di chi lo legge
    // (`title`/`body` restano sempre scritti in italiano, così la versione precedente del sito continua a mostrarli)
    textKey: varchar("text_key", { length: 80 }),
    textParams: jsonb("text_params"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    readAt: timestamp("read_at", { withTimezone: true }),
  },
  (t) => [index("messages_user_read_idx").on(t.userId, t.readAt)],
);

export const appSettings = pgTable("app_settings", {
  key: varchar("key", { length: 40 }).primaryKey(),
  value: jsonb("value").notNull(),
});

// Immagine avatar caricata dal giocatore (già ridimensionata nel browser, max ~200 KB)
export const userAvatars = pgTable("user_avatars", {
  userId: integer("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  mime: varchar("mime", { length: 20 }).notNull(),
  data: text("data").notNull(), // base64
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------------------------------------------------------------- benchmark
// Portafogli di confronto: fuori gara (niente premi, carte, Toro del giorno), non contano tra i giocatori.

// Libreria del Master, indipendente dalle stagioni
export const benchmarks = pgTable("benchmarks", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 40 }).notNull(),
  kind: varchar("kind", { length: 8 }).$type<"manual" | "index" | "13f">().notNull(), // manual | index | 13f
  avatar: text("avatar").notNull(), // "id:sfondo" del catalogo avatar
  description: text("description"),
  sortOrder: integer("sort_order").notNull().default(0),
  // solo 13F: investitore e ultimo modulo applicato
  cik: varchar("cik", { length: 10 }),
  filerName: text("filer_name"),
  reportPeriod: varchar("report_period", { length: 10 }), // trimestre del 13F (YYYY-MM-DD)
  filedAt: varchar("filed_at", { length: 10 }), // data di deposito alla SEC
  accession: varchar("accession", { length: 24 }),
  checkedAt: timestamp("checked_at", { withTimezone: true }), // ultima "Verifica e aggiorna"
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// Composizione configurata (max 10 titoli): vale per le stagioni che partono dopo la modifica
export const benchmarkItems = pgTable(
  "benchmark_items",
  {
    id: serial("id").primaryKey(),
    benchmarkId: integer("benchmark_id")
      .notNull()
      .references(() => benchmarks.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    symbol: varchar("symbol", { length: 24 }).notNull(),
    weight: doublePrecision("weight").notNull(), // % (somma 100)
    aumPct: doublePrecision("aum_pct"), // 13F: % sul patrimonio dichiarato
    cusip: varchar("cusip", { length: 9 }),
    issuer: text("issuer"),
  },
  (t) => [index("benchmark_items_benchmark_idx").on(t.benchmarkId)],
);

// Foto congelata di un benchmark per una stagione (nome e icona copiati: l'archivio non cambia se il benchmark viene modificato)
export const seasonBenchmarks = pgTable(
  "season_benchmarks",
  {
    id: serial("id").primaryKey(),
    seasonId: integer("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "cascade" }),
    benchmarkId: integer("benchmark_id").references(() => benchmarks.id, { onDelete: "set null" }),
    name: varchar("name", { length: 40 }).notNull(),
    avatar: text("avatar").notNull(),
    kind: varchar("kind", { length: 8 }).notNull(),
    source: text("source").notNull(), // es. "13F di Berkshire Hathaway al 30/06/2026"
    factorKey: varchar("factor_key", { length: 12 }), // solo Factor Team: value, growth…
    entryDate: varchar("entry_date", { length: 10 }).notNull(), // chiusura d'acquisto (1ª sessione)
    startValue: doublePrecision("start_value").notNull(),
    items: jsonb("items").$type<{ symbol: string; weight: number; entryPrice: number | null; shares: number | null; entryFx?: number | null }[]>().notNull(),
  },
  (t) => [
    uniqueIndex("season_benchmarks_season_benchmark_idx").on(t.seasonId, t.benchmarkId),
    uniqueIndex("season_benchmarks_season_factor_idx").on(t.seasonId, t.factorKey),
  ],
);

// Tappe dei benchmark: una per sessione, ognuna riparte dal valore finale della precedente. Così uno split non falsa più i valori
// e il Factor Team può ribilanciare. I benchmark congelati prima della 3.4 non hanno tappe: per loro vale l'unico acquisto della 1ª sessione
export const seasonBenchmarkLegs = pgTable(
  "season_benchmark_legs",
  {
    id: serial("id").primaryKey(),
    seasonBenchmarkId: integer("season_benchmark_id")
      .notNull()
      .references(() => seasonBenchmarks.id, { onDelete: "cascade" }),
    sessionId: integer("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    entryDate: varchar("entry_date", { length: 10 }).notNull(), // chiusura d'acquisto della sessione
    startValue: doublePrecision("start_value").notNull(),
    // drift = titoli e pesi del momento (buy & hold) · plan = composizione preparata · reset = stessi titoli con i pesi riportati a posto
    origin: varchar("origin", { length: 8 }).$type<"drift" | "plan" | "reset">().notNull(),
    items: jsonb("items").$type<{ symbol: string; weight: number; entryPrice: number | null; shares: number | null; entryFx?: number | null }[]>().notNull(),
    moves: jsonb("moves").$type<FactorMoves>(), // chi entra, chi esce e perché (solo Factor Team)
  },
  (t) => [uniqueIndex("season_benchmark_legs_idx").on(t.seasonBenchmarkId, t.sessionId)],
);

export type FactorMoves = { sells: { symbol: string; reason: StoredText }[]; buys: { symbol: string; reason: StoredText }[] };

// Composizioni del Factor Team preparate prima della scadenza di una sessione (le vede solo il Master, che non gioca)
export const factorLineups = pgTable(
  "factor_lineups",
  {
    id: serial("id").primaryKey(),
    sessionId: integer("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    factorKey: varchar("factor_key", { length: 12 }).notNull(),
    items: jsonb("items").$type<{ symbol: string; weight: number }[]>().notNull(),
    moves: jsonb("moves").$type<FactorMoves>().notNull(),
    preparedAt: timestamp("prepared_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("factor_lineups_idx").on(t.sessionId, t.factorKey)],
);

// Ultimi dati scaricati di ogni azienda per il Factor Team
export const factorStocks = pgTable("factor_stocks", {
  symbol: varchar("symbol", { length: 24 }).primaryKey(),
  data: jsonb("data").$type<FactorStock>().notNull(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
});

// Valori giornalieri dei benchmark (provisional = foto dei prezzi durante la giornata)
export const benchmarkSnapshots = pgTable(
  "benchmark_snapshots",
  {
    seasonBenchmarkId: integer("season_benchmark_id")
      .notNull()
      .references(() => seasonBenchmarks.id, { onDelete: "cascade" }),
    date: varchar("date", { length: 10 }).notNull(),
    value: doublePrecision("value").notNull(),
    dailyReturn: doublePrecision("daily_return").notNull(),
    cumReturn: doublePrecision("cum_return").notNull(),
    provisional: boolean("provisional").notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.seasonBenchmarkId, t.date] })],
);

// CUSIP (codice dei titoli nei 13F) → simbolo Yahoo: trovato in automatico o associato dal Master, riusato ogni trimestre
export const cusipSymbols = pgTable("cusip_symbols", {
  cusip: varchar("cusip", { length: 9 }).primaryKey(),
  symbol: varchar("symbol", { length: 24 }).notNull(),
  issuer: text("issuer"),
  setBy: varchar("set_by", { length: 8 }).$type<"auto" | "master">().notNull().default("auto"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
