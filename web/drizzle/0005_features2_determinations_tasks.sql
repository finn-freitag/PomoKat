CREATE TABLE "determinations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"tree_id" uuid NOT NULL,
	"created_by" uuid,
	"user_name" text,
	"graft_id" uuid NOT NULL,
	"date" text NOT NULL,
	"determined_by" text,
	"status" text DEFAULT 'unbestimmt' NOT NULL,
	"variety_id" uuid,
	"method" text,
	"sample_count" integer,
	"notes" text,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL,
	"deleted_at" text,
	"server_seq" bigint DEFAULT nextval('sync_seq') NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"tree_id" uuid,
	"meadow_id" uuid,
	"created_by" uuid,
	"user_name" text,
	"type" text NOT NULL,
	"due" text NOT NULL,
	"notes" text,
	"done_at" text,
	"done_log_id" uuid,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL,
	"deleted_at" text,
	"server_seq" bigint DEFAULT nextval('sync_seq') NOT NULL
);
--> statement-breakpoint
ALTER TABLE "logs" ADD COLUMN "amount" double precision;--> statement-breakpoint
ALTER TABLE "logs" ADD COLUMN "unit" text;--> statement-breakpoint
ALTER TABLE "meadows" ADD COLUMN "parcel" text;--> statement-breakpoint
ALTER TABLE "meadows" ADD COLUMN "funding_program" text;--> statement-breakpoint
ALTER TABLE "meadows" ADD COLUMN "contract_number" text;--> statement-breakpoint
ALTER TABLE "meadows" ADD COLUMN "managed_since" text;--> statement-breakpoint
ALTER TABLE "varieties" ADD COLUMN "bloom" text;--> statement-breakpoint
ALTER TABLE "varieties" ADD COLUMN "ploidy" integer;--> statement-breakpoint
ALTER TABLE "determinations" ADD CONSTRAINT "determinations_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "determinations" ADD CONSTRAINT "determinations_tree_id_trees_id_fk" FOREIGN KEY ("tree_id") REFERENCES "public"."trees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "determinations" ADD CONSTRAINT "determinations_graft_id_grafts_id_fk" FOREIGN KEY ("graft_id") REFERENCES "public"."grafts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "determinations" ADD CONSTRAINT "determinations_variety_id_varieties_id_fk" FOREIGN KEY ("variety_id") REFERENCES "public"."varieties"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_tree_id_trees_id_fk" FOREIGN KEY ("tree_id") REFERENCES "public"."trees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_meadow_id_meadows_id_fk" FOREIGN KEY ("meadow_id") REFERENCES "public"."meadows"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_done_log_id_logs_id_fk" FOREIGN KEY ("done_log_id") REFERENCES "public"."logs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "determinations_graft_idx" ON "determinations" USING btree ("graft_id","date");--> statement-breakpoint
CREATE INDEX "determinations_owner_seq_idx" ON "determinations" USING btree ("owner_id","server_seq");--> statement-breakpoint
CREATE INDEX "tasks_tree_idx" ON "tasks" USING btree ("tree_id");--> statement-breakpoint
CREATE INDEX "tasks_meadow_idx" ON "tasks" USING btree ("meadow_id");--> statement-breakpoint
CREATE INDEX "tasks_owner_seq_idx" ON "tasks" USING btree ("owner_id","server_seq");--> statement-breakpoint
-- Bisherige Bestimmungsangaben der Sorten am Baum als erste Bestimmung in die Historie übernehmen.
-- Feste ID ('de7e' || Rest der Sorten-ID, wie legacyDeterminationId in @pomokat/shared), damit die
-- App dieselbe Übernahme lokal ohne Doppelung erzeugen kann.
INSERT INTO "determinations" ("id", "owner_id", "tree_id", "created_by", "user_name", "graft_id", "date", "determined_by", "status", "variety_id", "notes", "created_at", "updated_at")
SELECT ('de7e' || substr(g."id"::text, 5))::uuid, g."owner_id", g."tree_id", g."created_by", g."user_name", g."id",
  COALESCE(g."determined_at", substr(g."created_at", 1, 10)), g."determined_by", g."status",
  CASE WHEN g."status" <> 'unbestimmt' THEN g."variety_id" END, g."determination_notes", g."created_at", g."updated_at"
FROM "grafts" g
WHERE g."deleted_at" IS NULL
  AND (g."status" <> 'unbestimmt' OR g."determined_by" IS NOT NULL OR g."determined_at" IS NOT NULL OR g."determination_notes" IS NOT NULL)
ON CONFLICT ("id") DO NOTHING;
