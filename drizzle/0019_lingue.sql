ALTER TABLE "events" ADD COLUMN "text_key" varchar(80);--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "text_params" jsonb;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "text_key" varchar(80);--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "text_params" jsonb;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "locale" varchar(8);