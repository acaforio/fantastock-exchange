ALTER TABLE "users" ALTER COLUMN "privileged" SET DEFAULT true;--> statement-breakpoint
UPDATE "users" SET "privileged" = true WHERE "role" = 'player';
