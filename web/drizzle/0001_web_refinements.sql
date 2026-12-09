ALTER TABLE "meadows" ADD COLUMN "short_id" text;--> statement-breakpoint
ALTER TABLE "meadows" ADD COLUMN "public_info" text;--> statement-breakpoint
ALTER TABLE "trees" ADD COLUMN "cover_photo_id" uuid;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "avatar_key" text;--> statement-breakpoint
CREATE UNIQUE INDEX "meadows_short_id_idx" ON "meadows" USING btree ("short_id");--> statement-breakpoint
-- Bestehende Flächen bekommen eine zufällige Kurz-ID (Alphabet wie bei Bäumen, ohne 0/o/1/l/i)
UPDATE "meadows" SET "short_id" = (
  SELECT string_agg(substr('23456789abcdefghjkmnpqrstuvwxyz', 1 + floor(random() * 31)::int, 1), '')
  FROM generate_series(1, 6 + 0 * length("meadows"."id"::text))
) WHERE "short_id" IS NULL;
