CREATE TABLE "radio_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"season_id" integer NOT NULL,
	"clan_id" integer NOT NULL,
	"user_id" integer,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" varchar(10)
);
--> statement-breakpoint
CREATE TABLE "radio_reads" (
	"season_id" integer NOT NULL,
	"clan_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"last_read_id" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "radio_reads_season_id_clan_id_user_id_pk" PRIMARY KEY("season_id","clan_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "season_clans" ADD COLUMN "radio_pinned_id" integer;--> statement-breakpoint
ALTER TABLE "radio_messages" ADD CONSTRAINT "radio_messages_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "radio_messages" ADD CONSTRAINT "radio_messages_clan_id_clans_id_fk" FOREIGN KEY ("clan_id") REFERENCES "public"."clans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "radio_messages" ADD CONSTRAINT "radio_messages_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "radio_reads" ADD CONSTRAINT "radio_reads_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "radio_reads" ADD CONSTRAINT "radio_reads_clan_id_clans_id_fk" FOREIGN KEY ("clan_id") REFERENCES "public"."clans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "radio_reads" ADD CONSTRAINT "radio_reads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "radio_messages_channel_idx" ON "radio_messages" USING btree ("season_id","clan_id","id");