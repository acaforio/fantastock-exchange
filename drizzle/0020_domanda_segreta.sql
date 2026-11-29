ALTER TABLE "users" ADD COLUMN "secret_question" varchar(120);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "secret_answer_hash" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "recovery_failed" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "recovery_locked_until" timestamp with time zone;