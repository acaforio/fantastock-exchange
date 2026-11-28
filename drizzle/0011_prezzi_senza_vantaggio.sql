CREATE TABLE "portfolio_versions" (
	"id" serial PRIMARY KEY NOT NULL,
	"session_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"saved_at" timestamp with time zone NOT NULL,
	"name" varchar(40) NOT NULL,
	"items" jsonb NOT NULL,
	"origin" varchar(10) DEFAULT 'submitted' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "fair_timing" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "portfolio_versions" ADD CONSTRAINT "portfolio_versions_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portfolio_versions" ADD CONSTRAINT "portfolio_versions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "portfolio_versions_session_user_idx" ON "portfolio_versions" USING btree ("session_id","user_id");