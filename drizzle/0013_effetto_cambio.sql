ALTER TABLE "portfolio_items" ADD COLUMN "entry_fx" double precision;--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "fx_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "base_currency" varchar(3) DEFAULT 'USD' NOT NULL;