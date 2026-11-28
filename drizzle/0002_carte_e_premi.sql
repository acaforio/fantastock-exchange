CREATE TABLE "daily_awards" (
	"session_id" integer NOT NULL,
	"date" varchar(10) NOT NULL,
	"user_id" integer NOT NULL,
	"daily_return" double precision NOT NULL,
	"amount" double precision NOT NULL,
	CONSTRAINT "daily_awards_session_id_date_user_id_pk" PRIMARY KEY("session_id","date","user_id")
);
--> statement-breakpoint
ALTER TABLE "power_cards" ALTER COLUMN "type" SET DATA TYPE varchar(14);--> statement-breakpoint
ALTER TABLE "power_cards" ADD COLUMN "start_date" varchar(10);--> statement-breakpoint
ALTER TABLE "power_cards" ADD COLUMN "blocked" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "power_cards" ADD COLUMN "effect_pct" double precision;--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "reward_share_pct" double precision DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "daily_reward" double precision DEFAULT 50 NOT NULL;--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "enabled_cards" jsonb DEFAULT '["jolly","virus","scudo","paracadute","mercato","congelamento"]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "session_results" ADD COLUMN "daily_reward" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "session_results" ADD COLUMN "raw_end_value" double precision;--> statement-breakpoint
ALTER TABLE "daily_awards" ADD CONSTRAINT "daily_awards_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_awards" ADD CONSTRAINT "daily_awards_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;