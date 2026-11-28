CREATE TABLE "live_prices" (
	"symbol" varchar(24) PRIMARY KEY NOT NULL,
	"date" varchar(10) NOT NULL,
	"price" double precision NOT NULL,
	"market_time" timestamp with time zone,
	"taken_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "live_snapshots" (
	"portfolio_id" integer PRIMARY KEY NOT NULL,
	"date" varchar(10) NOT NULL,
	"raw_value" double precision NOT NULL,
	"value" double precision NOT NULL,
	"daily_return" double precision NOT NULL,
	"cum_return" double precision NOT NULL,
	"taken_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "price_corrections" (
	"id" serial PRIMARY KEY NOT NULL,
	"symbol" varchar(24) NOT NULL,
	"date" varchar(10) NOT NULL,
	"action" varchar(8) NOT NULL,
	"old_close" double precision,
	"new_close" double precision,
	"note" text,
	"user_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "prices" ADD COLUMN "source" varchar(8) DEFAULT 'yahoo' NOT NULL;--> statement-breakpoint
ALTER TABLE "live_snapshots" ADD CONSTRAINT "live_snapshots_portfolio_id_portfolios_id_fk" FOREIGN KEY ("portfolio_id") REFERENCES "public"."portfolios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_corrections" ADD CONSTRAINT "price_corrections_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;