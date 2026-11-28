ALTER TABLE "stocks" ADD COLUMN "sector" varchar(60);--> statement-breakpoint
ALTER TABLE "stocks" ADD COLUMN "industry" varchar(120);--> statement-breakpoint
ALTER TABLE "stocks" ADD COLUMN "market_cap" double precision;--> statement-breakpoint
ALTER TABLE "stocks" ADD COLUMN "profile_checked_at" timestamp with time zone;