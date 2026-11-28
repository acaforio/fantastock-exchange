CREATE TABLE "benchmark_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"benchmark_id" integer NOT NULL,
	"position" integer NOT NULL,
	"symbol" varchar(24) NOT NULL,
	"weight" double precision NOT NULL,
	"aum_pct" double precision,
	"cusip" varchar(9),
	"issuer" text
);
--> statement-breakpoint
CREATE TABLE "benchmark_snapshots" (
	"season_benchmark_id" integer NOT NULL,
	"date" varchar(10) NOT NULL,
	"value" double precision NOT NULL,
	"daily_return" double precision NOT NULL,
	"cum_return" double precision NOT NULL,
	"provisional" boolean DEFAULT false NOT NULL,
	CONSTRAINT "benchmark_snapshots_season_benchmark_id_date_pk" PRIMARY KEY("season_benchmark_id","date")
);
--> statement-breakpoint
CREATE TABLE "benchmarks" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(40) NOT NULL,
	"kind" varchar(8) NOT NULL,
	"avatar" text NOT NULL,
	"description" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"cik" varchar(10),
	"filer_name" text,
	"report_period" varchar(10),
	"filed_at" varchar(10),
	"accession" varchar(24),
	"checked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cusip_symbols" (
	"cusip" varchar(9) PRIMARY KEY NOT NULL,
	"symbol" varchar(24) NOT NULL,
	"issuer" text,
	"set_by" varchar(8) DEFAULT 'auto' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "season_benchmarks" (
	"id" serial PRIMARY KEY NOT NULL,
	"season_id" integer NOT NULL,
	"benchmark_id" integer,
	"name" varchar(40) NOT NULL,
	"avatar" text NOT NULL,
	"kind" varchar(8) NOT NULL,
	"source" text NOT NULL,
	"entry_date" varchar(10) NOT NULL,
	"start_value" double precision NOT NULL,
	"items" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "benchmark_ids" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "stocks" ADD COLUMN "quote_type" varchar(16) DEFAULT 'EQUITY' NOT NULL;--> statement-breakpoint
ALTER TABLE "benchmark_items" ADD CONSTRAINT "benchmark_items_benchmark_id_benchmarks_id_fk" FOREIGN KEY ("benchmark_id") REFERENCES "public"."benchmarks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "benchmark_snapshots" ADD CONSTRAINT "benchmark_snapshots_season_benchmark_id_season_benchmarks_id_fk" FOREIGN KEY ("season_benchmark_id") REFERENCES "public"."season_benchmarks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_benchmarks" ADD CONSTRAINT "season_benchmarks_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_benchmarks" ADD CONSTRAINT "season_benchmarks_benchmark_id_benchmarks_id_fk" FOREIGN KEY ("benchmark_id") REFERENCES "public"."benchmarks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "benchmark_items_benchmark_idx" ON "benchmark_items" USING btree ("benchmark_id");--> statement-breakpoint
CREATE UNIQUE INDEX "season_benchmarks_season_benchmark_idx" ON "season_benchmarks" USING btree ("season_id","benchmark_id");