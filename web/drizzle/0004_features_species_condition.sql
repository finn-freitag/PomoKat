-- Datenstand 2: Obstart (Altbestand = Apfel), Baumzustand, Kataster-Maße, Schäden, Habitat, Sorten-Notizen.
-- Kein server_seq-Update nötig: Die App holt nach ihrer Migration v4 ohnehin alles neu (Cursor 0).
ALTER TABLE "trees" ADD COLUMN "species" text DEFAULT 'apfel' NOT NULL;--> statement-breakpoint
ALTER TABLE "trees" ADD COLUMN "tree_status" text DEFAULT 'lebend' NOT NULL;--> statement-breakpoint
ALTER TABLE "trees" ADD COLUMN "status_date" text;--> statement-breakpoint
ALTER TABLE "trees" ADD COLUMN "vitality" integer;--> statement-breakpoint
ALTER TABLE "trees" ADD COLUMN "care_state" text;--> statement-breakpoint
ALTER TABLE "trees" ADD COLUMN "trunk_circumference_cm" integer;--> statement-breakpoint
ALTER TABLE "trees" ADD COLUMN "trunk_height_cm" integer;--> statement-breakpoint
ALTER TABLE "trees" ADD COLUMN "tree_height_m" double precision;--> statement-breakpoint
ALTER TABLE "trees" ADD COLUMN "crown_diameter_m" double precision;--> statement-breakpoint
ALTER TABLE "trees" ADD COLUMN "measured_at" text;--> statement-breakpoint
ALTER TABLE "trees" ADD COLUMN "planting_year_estimated" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "trees" ADD COLUMN "damages" jsonb;--> statement-breakpoint
ALTER TABLE "trees" ADD COLUMN "habitat" jsonb;--> statement-breakpoint
ALTER TABLE "varieties" ADD COLUMN "species" text DEFAULT 'apfel' NOT NULL;--> statement-breakpoint
ALTER TABLE "varieties" ADD COLUMN "notes" text;