CREATE TABLE "factor_lineups" (
	"id" serial PRIMARY KEY NOT NULL,
	"session_id" integer NOT NULL,
	"factor_key" varchar(12) NOT NULL,
	"items" jsonb NOT NULL,
	"moves" jsonb NOT NULL,
	"prepared_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "factor_stocks" (
	"symbol" varchar(24) PRIMARY KEY NOT NULL,
	"data" jsonb NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "season_benchmark_legs" (
	"id" serial PRIMARY KEY NOT NULL,
	"season_benchmark_id" integer NOT NULL,
	"session_id" integer NOT NULL,
	"entry_date" varchar(10) NOT NULL,
	"start_value" double precision NOT NULL,
	"origin" varchar(8) NOT NULL,
	"items" jsonb NOT NULL,
	"moves" jsonb
);
--> statement-breakpoint
ALTER TABLE "season_benchmarks" ADD COLUMN "factor_key" varchar(12);--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "factor_team" varchar(10) DEFAULT 'off' NOT NULL;--> statement-breakpoint
ALTER TABLE "factor_lineups" ADD CONSTRAINT "factor_lineups_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_benchmark_legs" ADD CONSTRAINT "season_benchmark_legs_season_benchmark_id_season_benchmarks_id_fk" FOREIGN KEY ("season_benchmark_id") REFERENCES "public"."season_benchmarks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_benchmark_legs" ADD CONSTRAINT "season_benchmark_legs_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "factor_lineups_idx" ON "factor_lineups" USING btree ("session_id","factor_key");--> statement-breakpoint
CREATE UNIQUE INDEX "season_benchmark_legs_idx" ON "season_benchmark_legs" USING btree ("season_benchmark_id","session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "season_benchmarks_season_factor_idx" ON "season_benchmarks" USING btree ("season_id","factor_key");