CREATE TABLE "app_settings" (
	"key" varchar(40) PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "daily_snapshots" (
	"portfolio_id" integer NOT NULL,
	"date" varchar(10) NOT NULL,
	"raw_value" double precision NOT NULL,
	"value" double precision NOT NULL,
	"daily_return" double precision NOT NULL,
	"cum_return" double precision NOT NULL,
	CONSTRAINT "daily_snapshots_portfolio_id_date_pk" PRIMARY KEY("portfolio_id","date")
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" serial PRIMARY KEY NOT NULL,
	"season_id" integer,
	"type" varchar(20) NOT NULL,
	"message" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "portfolio_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"portfolio_id" integer NOT NULL,
	"symbol" varchar(24) NOT NULL,
	"weight" double precision NOT NULL,
	"entry_price" double precision,
	"shares" double precision
);
--> statement-breakpoint
CREATE TABLE "portfolios" (
	"id" serial PRIMARY KEY NOT NULL,
	"session_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"name" varchar(40) NOT NULL,
	"status" varchar(10) DEFAULT 'draft' NOT NULL,
	"origin" varchar(10) DEFAULT 'submitted' NOT NULL,
	"start_value" double precision,
	"locked_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "power_cards" (
	"id" serial PRIMARY KEY NOT NULL,
	"season_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"type" varchar(8) NOT NULL,
	"earned_session_id" integer NOT NULL,
	"usable_session_id" integer NOT NULL,
	"source_symbol" varchar(24) NOT NULL,
	"status" varchar(10) DEFAULT 'available' NOT NULL,
	"used_at" timestamp with time zone,
	"target_symbol" varchar(24),
	"target_user_id" integer
);
--> statement-breakpoint
CREATE TABLE "prices" (
	"symbol" varchar(24) NOT NULL,
	"date" varchar(10) NOT NULL,
	"close" double precision NOT NULL,
	CONSTRAINT "prices_symbol_date_pk" PRIMARY KEY("symbol","date")
);
--> statement-breakpoint
CREATE TABLE "seasons" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(60) NOT NULL,
	"status" varchar(12) DEFAULT 'scheduled' NOT NULL,
	"is_test" boolean DEFAULT false NOT NULL,
	"start_date" varchar(10) NOT NULL,
	"season_days" integer NOT NULL,
	"session_days" integer NOT NULL,
	"rebalance_days" integer NOT NULL,
	"num_sessions" integer NOT NULL,
	"num_stocks" integer NOT NULL,
	"max_changes" integer NOT NULL,
	"rewards" jsonb NOT NULL,
	"initial_capital" double precision NOT NULL,
	"missing_penalty_pct" double precision NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session_results" (
	"session_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"portfolio_id" integer NOT NULL,
	"start_value" double precision NOT NULL,
	"end_value" double precision NOT NULL,
	"return_pct" double precision NOT NULL,
	"rank" integer NOT NULL,
	"reward" double precision DEFAULT 0 NOT NULL,
	CONSTRAINT "session_results_session_id_user_id_pk" PRIMARY KEY("session_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"season_id" integer NOT NULL,
	"number" integer NOT NULL,
	"entry_date" varchar(10) NOT NULL,
	"start_date" varchar(10) NOT NULL,
	"end_date" varchar(10) NOT NULL,
	"rebalance_start_date" varchar(10) NOT NULL,
	"status" varchar(10) DEFAULT 'upcoming' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stocks" (
	"symbol" varchar(24) PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"exchange" varchar(40) DEFAULT '' NOT NULL,
	"currency" varchar(8) DEFAULT '' NOT NULL,
	"timezone" varchar(40) DEFAULT 'America/New_York' NOT NULL,
	"logo_url" text,
	"logo_checked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"nickname" varchar(24) NOT NULL,
	"nickname_lower" varchar(24) NOT NULL,
	"password_hash" text NOT NULL,
	"avatar" text NOT NULL,
	"role" varchar(10) DEFAULT 'player' NOT NULL,
	"must_change_password" boolean DEFAULT false NOT NULL,
	"blocked" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "daily_snapshots" ADD CONSTRAINT "daily_snapshots_portfolio_id_portfolios_id_fk" FOREIGN KEY ("portfolio_id") REFERENCES "public"."portfolios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portfolio_items" ADD CONSTRAINT "portfolio_items_portfolio_id_portfolios_id_fk" FOREIGN KEY ("portfolio_id") REFERENCES "public"."portfolios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portfolios" ADD CONSTRAINT "portfolios_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portfolios" ADD CONSTRAINT "portfolios_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "power_cards" ADD CONSTRAINT "power_cards_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "power_cards" ADD CONSTRAINT "power_cards_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_results" ADD CONSTRAINT "session_results_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_results" ADD CONSTRAINT "session_results_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "portfolio_items_portfolio_idx" ON "portfolio_items" USING btree ("portfolio_id");--> statement-breakpoint
CREATE UNIQUE INDEX "portfolios_session_user_idx" ON "portfolios" USING btree ("session_id","user_id");--> statement-breakpoint
CREATE INDEX "power_cards_user_idx" ON "power_cards" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sessions_season_number_idx" ON "sessions" USING btree ("season_id","number");--> statement-breakpoint
CREATE UNIQUE INDEX "users_nickname_lower_idx" ON "users" USING btree ("nickname_lower");