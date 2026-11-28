CREATE TABLE "clan_members" (
	"clan_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clan_members_clan_id_user_id_pk" PRIMARY KEY("clan_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "clans" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(40) NOT NULL,
	"name_lower" varchar(40) NOT NULL,
	"motto" varchar(80) DEFAULT '' NOT NULL,
	"logo" varchar(8) NOT NULL,
	"leader_id" integer,
	"status" varchar(10) DEFAULT 'pending' NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "season_clans" (
	"season_id" integer NOT NULL,
	"clan_id" integer NOT NULL,
	"enrolled_at" timestamp with time zone DEFAULT now() NOT NULL,
	"excluded" boolean DEFAULT false NOT NULL,
	CONSTRAINT "season_clans_season_id_clan_id_pk" PRIMARY KEY("season_id","clan_id")
);
--> statement-breakpoint
ALTER TABLE "season_entries" ADD COLUMN "clan_id" integer;--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "mode" varchar(10) DEFAULT 'classic' NOT NULL;--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "arena_visible_pct" double precision DEFAULT 50 NOT NULL;--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "arena_quorum_pct" double precision DEFAULT 40 NOT NULL;--> statement-breakpoint
ALTER TABLE "clan_members" ADD CONSTRAINT "clan_members_clan_id_clans_id_fk" FOREIGN KEY ("clan_id") REFERENCES "public"."clans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clan_members" ADD CONSTRAINT "clan_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clans" ADD CONSTRAINT "clans_leader_id_users_id_fk" FOREIGN KEY ("leader_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_clans" ADD CONSTRAINT "season_clans_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_clans" ADD CONSTRAINT "season_clans_clan_id_clans_id_fk" FOREIGN KEY ("clan_id") REFERENCES "public"."clans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "clan_members_user_idx" ON "clan_members" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "clans_name_lower_idx" ON "clans" USING btree ("name_lower");--> statement-breakpoint
ALTER TABLE "season_entries" ADD CONSTRAINT "season_entries_clan_id_clans_id_fk" FOREIGN KEY ("clan_id") REFERENCES "public"."clans"("id") ON DELETE cascade ON UPDATE no action;