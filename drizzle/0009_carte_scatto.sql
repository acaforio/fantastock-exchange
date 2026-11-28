CREATE TABLE "stock_spikes" (
	"session_id" integer NOT NULL,
	"date" varchar(10) NOT NULL,
	"symbol" varchar(24) NOT NULL,
	"daily_return" double precision NOT NULL,
	"sigma" double precision,
	"threshold" double precision NOT NULL,
	"extra" double precision NOT NULL,
	"holders" jsonb NOT NULL,
	"recipients" jsonb NOT NULL,
	CONSTRAINT "stock_spikes_session_id_date_symbol_pk" PRIMARY KEY("session_id","date","symbol")
);
--> statement-breakpoint
ALTER TABLE "power_cards" ADD COLUMN "bonus_pct" double precision;--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "spike_sigma" double precision DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "spike_min_pct" double precision DEFAULT 10 NOT NULL;--> statement-breakpoint
ALTER TABLE "stock_spikes" ADD CONSTRAINT "stock_spikes_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;