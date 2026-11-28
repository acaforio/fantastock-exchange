CREATE TABLE "option_quotes" (
	"id" serial PRIMARY KEY NOT NULL,
	"card_id" integer NOT NULL,
	"number" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"offers" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "daily_snapshots" ADD COLUMN "option_value" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "live_snapshots" ADD COLUMN "option_value" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "power_cards" ADD COLUMN "notional" double precision;--> statement-breakpoint
ALTER TABLE "power_cards" ADD COLUMN "premium_pct" double precision;--> statement-breakpoint
ALTER TABLE "power_cards" ADD COLUMN "sigma" double precision;--> statement-breakpoint
ALTER TABLE "power_cards" ADD COLUMN "quotes_used" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "power_cards" ADD COLUMN "offers" jsonb;--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "option_markup_pct" double precision DEFAULT 20 NOT NULL;--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "option_vol_floor_pct" double precision DEFAULT 10 NOT NULL;--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "option_new_stock_vol_pct" double precision DEFAULT 60 NOT NULL;--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "option_rate_pct" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "option_quotes" ADD CONSTRAINT "option_quotes_card_id_power_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."power_cards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "option_quotes_card_idx" ON "option_quotes" USING btree ("card_id");