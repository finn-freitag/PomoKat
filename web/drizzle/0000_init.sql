CREATE SEQUENCE "public"."sync_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "email_tokens" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"purpose" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "grafts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"tree_id" uuid NOT NULL,
	"created_by" uuid,
	"user_name" text,
	"variety_id" uuid,
	"working_name" text,
	"graft_year" integer,
	"crown_section" text,
	"status" text DEFAULT 'unbestimmt' NOT NULL,
	"determined_at" text,
	"determined_by" text,
	"determination_notes" text,
	"is_main" integer DEFAULT 0 NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL,
	"deleted_at" text,
	"server_seq" bigint DEFAULT nextval('sync_seq') NOT NULL
);
--> statement-breakpoint
CREATE TABLE "logs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"tree_id" uuid NOT NULL,
	"created_by" uuid,
	"user_name" text,
	"graft_id" uuid,
	"type" text NOT NULL,
	"date" text NOT NULL,
	"bonitur" integer,
	"kg" double precision,
	"duration_min" integer,
	"notes" text,
	"author" text,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL,
	"deleted_at" text,
	"server_seq" bigint DEFAULT nextval('sync_seq') NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meadows" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"name" text NOT NULL,
	"notes" text,
	"owner_info" text,
	"polygon" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"color" text DEFAULT '#F2C14E' NOT NULL,
	"visibility" jsonb,
	"self_pick" integer DEFAULT 0 NOT NULL,
	"created_by" uuid,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL,
	"deleted_at" text,
	"server_seq" bigint DEFAULT nextval('sync_seq') NOT NULL
);
--> statement-breakpoint
CREATE TABLE "photos" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"tree_id" uuid NOT NULL,
	"created_by" uuid,
	"user_name" text,
	"graft_id" uuid,
	"log_id" uuid,
	"kind" text DEFAULT 'allgemein' NOT NULL,
	"taken_at" text NOT NULL,
	"caption" text,
	"file_key" text,
	"file_mime" text,
	"file_size" integer,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL,
	"deleted_at" text,
	"server_seq" bigint DEFAULT nextval('sync_seq') NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"token_hash" text NOT NULL,
	"refresh_hash" text,
	"device_name" text,
	"user_agent" text,
	"ip" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"refresh_expires_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "shares" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"target_user_id" uuid NOT NULL,
	"scope" text NOT NULL,
	"scope_id" uuid NOT NULL,
	"role" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trees" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"short_id" text NOT NULL,
	"meadow_id" uuid,
	"label" text,
	"lat" double precision,
	"lng" double precision,
	"position_source" text,
	"gps_accuracy" double precision,
	"planting_year" integer,
	"stem_form" text,
	"rootstock" text,
	"notes" text,
	"sponsorship" text,
	"visibility" jsonb,
	"self_pick" integer,
	"created_by" uuid,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL,
	"deleted_at" text,
	"server_seq" bigint DEFAULT nextval('sync_seq') NOT NULL
);
--> statement-breakpoint
CREATE TABLE "username_redirects" (
	"old_username" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"username" text NOT NULL,
	"display_name" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" text DEFAULT 'user' NOT NULL,
	"email_verified_at" timestamp with time zone,
	"disabled_at" timestamp with time zone,
	"profile" jsonb,
	"default_visibility" jsonb,
	"tile_source" text DEFAULT 'esri' NOT NULL,
	"custom_tile_url" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "varieties" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid,
	"name" text NOT NULL,
	"synonyms" text,
	"ripening_month" integer,
	"eating_ripeness" text,
	"taste" text,
	"usage" text,
	"is_custom" integer DEFAULT 1 NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL,
	"deleted_at" text,
	"server_seq" bigint DEFAULT nextval('sync_seq') NOT NULL
);
--> statement-breakpoint
ALTER TABLE "email_tokens" ADD CONSTRAINT "email_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grafts" ADD CONSTRAINT "grafts_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grafts" ADD CONSTRAINT "grafts_tree_id_trees_id_fk" FOREIGN KEY ("tree_id") REFERENCES "public"."trees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grafts" ADD CONSTRAINT "grafts_variety_id_varieties_id_fk" FOREIGN KEY ("variety_id") REFERENCES "public"."varieties"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logs" ADD CONSTRAINT "logs_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logs" ADD CONSTRAINT "logs_tree_id_trees_id_fk" FOREIGN KEY ("tree_id") REFERENCES "public"."trees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logs" ADD CONSTRAINT "logs_graft_id_grafts_id_fk" FOREIGN KEY ("graft_id") REFERENCES "public"."grafts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meadows" ADD CONSTRAINT "meadows_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_tree_id_trees_id_fk" FOREIGN KEY ("tree_id") REFERENCES "public"."trees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_graft_id_grafts_id_fk" FOREIGN KEY ("graft_id") REFERENCES "public"."grafts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_log_id_logs_id_fk" FOREIGN KEY ("log_id") REFERENCES "public"."logs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shares" ADD CONSTRAINT "shares_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shares" ADD CONSTRAINT "shares_target_user_id_users_id_fk" FOREIGN KEY ("target_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trees" ADD CONSTRAINT "trees_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trees" ADD CONSTRAINT "trees_meadow_id_meadows_id_fk" FOREIGN KEY ("meadow_id") REFERENCES "public"."meadows"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "username_redirects" ADD CONSTRAINT "username_redirects_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "varieties" ADD CONSTRAINT "varieties_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "grafts_tree_idx" ON "grafts" USING btree ("tree_id");--> statement-breakpoint
CREATE INDEX "grafts_owner_seq_idx" ON "grafts" USING btree ("owner_id","server_seq");--> statement-breakpoint
CREATE INDEX "logs_tree_idx" ON "logs" USING btree ("tree_id","date");--> statement-breakpoint
CREATE INDEX "logs_owner_seq_idx" ON "logs" USING btree ("owner_id","server_seq");--> statement-breakpoint
CREATE INDEX "meadows_owner_seq_idx" ON "meadows" USING btree ("owner_id","server_seq");--> statement-breakpoint
CREATE INDEX "meadows_seq_idx" ON "meadows" USING btree ("server_seq");--> statement-breakpoint
CREATE INDEX "photos_tree_idx" ON "photos" USING btree ("tree_id","taken_at");--> statement-breakpoint
CREATE INDEX "photos_owner_seq_idx" ON "photos" USING btree ("owner_id","server_seq");--> statement-breakpoint
CREATE UNIQUE INDEX "sessions_token_idx" ON "sessions" USING btree ("token_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "sessions_refresh_idx" ON "sessions" USING btree ("refresh_hash");--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "shares_scope_target_idx" ON "shares" USING btree ("scope","scope_id","target_user_id");--> statement-breakpoint
CREATE INDEX "shares_target_idx" ON "shares" USING btree ("target_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "trees_short_id_idx" ON "trees" USING btree ("short_id");--> statement-breakpoint
CREATE INDEX "trees_owner_seq_idx" ON "trees" USING btree ("owner_id","server_seq");--> statement-breakpoint
CREATE INDEX "trees_meadow_idx" ON "trees" USING btree ("meadow_id");--> statement-breakpoint
CREATE INDEX "trees_seq_idx" ON "trees" USING btree ("server_seq");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_idx" ON "users" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "users_username_idx" ON "users" USING btree ("username");--> statement-breakpoint
CREATE INDEX "varieties_owner_seq_idx" ON "varieties" USING btree ("owner_id","server_seq");