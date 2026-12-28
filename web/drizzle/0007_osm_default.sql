ALTER TABLE "users" ALTER COLUMN "tile_source" SET DEFAULT 'osm';--> statement-breakpoint
UPDATE "users" SET "tile_source" = 'osm' WHERE "tile_source" = 'esri';
