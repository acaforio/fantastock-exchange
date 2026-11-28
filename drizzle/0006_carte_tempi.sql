ALTER TABLE "power_cards" ADD COLUMN "swap_symbol" varchar(24);--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "parachute_daily_pct" double precision DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "parachute_max_pct" double precision DEFAULT 5 NOT NULL;