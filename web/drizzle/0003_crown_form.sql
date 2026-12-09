ALTER TABLE "trees" ADD COLUMN "crown_form" text;--> statement-breakpoint
-- Spindel und Spalier sind Kronenformen, keine Stammhöhen: in crown_form überführen
UPDATE "trees" SET "crown_form" = "stem_form", "stem_form" = NULL, "server_seq" = nextval('sync_seq') WHERE "stem_form" IN ('spindel', 'spalier');
