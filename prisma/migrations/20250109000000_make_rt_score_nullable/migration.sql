-- Make rt_score nullable to support new schema
-- This allows creating movies without RT scores (which are stored in Outcome model)

-- SQLite doesn't support ALTER COLUMN directly, so we need to:
-- 1. Create new table with nullable rt_score
-- 2. Copy data
-- 3. Drop old table
-- 4. Rename new table

PRAGMA foreign_keys=OFF;

CREATE TABLE "movies_new" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "year" INTEGER,
    "poster_url" TEXT,
    "rt_score" INTEGER,
    "release_date" DATETIME,
    "studio" TEXT,
    "distribution_type" TEXT,
    "genres" TEXT NOT NULL DEFAULT '[]',
    "ip_type" TEXT NOT NULL DEFAULT 'Original',
    "franchise_id" TEXT,
    "sequel_number" INTEGER,
    "festival_premiere" TEXT,
    "awards_play_signals" BOOLEAN NOT NULL DEFAULT false,
    "rating" TEXT,
    "runtime" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'UPCOMING',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "budget_tier" TEXT,
    "release_type" TEXT,
    "release_season" TEXT,
    "director_name" TEXT,
    "director_track_record" TEXT,
    "based_on" TEXT,
    "cinematic_universe" TEXT,
    "is_animation" BOOLEAN DEFAULT false,
    "is_live_action" BOOLEAN DEFAULT true,
    "is_family_friendly" BOOLEAN DEFAULT false,
    "mpaa_rating" TEXT,
    "runtime_minutes" INTEGER,
    "awards_play" BOOLEAN,
    "expectations_summary" TEXT,
    "reception_summary" TEXT,
    "key_signals" TEXT,
    "critic_bait_signals" TEXT
);

-- Copy existing data, preserving all fields
INSERT INTO "movies_new" (
    "id", "title", "year", "poster_url", "rt_score", "studio", 
    "genres", "ip_type", "franchise_id", "sequel_number",
    "festival_premiere", "awards_play_signals", "rating", "runtime",
    "status", "created_at", "updated_at",
    "budget_tier", "release_type", "release_season",
    "director_name", "director_track_record", "based_on",
    "cinematic_universe", "is_animation", "is_live_action",
    "is_family_friendly", "mpaa_rating", "runtime_minutes",
    "awards_play", "expectations_summary", "reception_summary",
    "key_signals", "critic_bait_signals"
)
SELECT 
    "id", "title", 
    COALESCE("year", NULL) as "year",
    "posterUrl" as "poster_url",
    "rt_score" as "rt_score", -- Now nullable
    "studio",
    COALESCE("genres", '[]') as "genres",
    COALESCE("ip_type", 'Original') as "ip_type",
    "franchise_name" as "franchise_id",
    "franchise_entry_number" as "sequel_number",
    "festival_premiere",
    COALESCE("awards_play", false) as "awards_play_signals",
    "mpaa_rating" as "rating",
    COALESCE("runtime_minutes", NULL) as "runtime",
    COALESCE("status", 'HISTORICAL') as "status",
    CURRENT_TIMESTAMP as "created_at",
    CURRENT_TIMESTAMP as "updated_at",
    "budget_tier",
    "release_type",
    "release_season",
    "director_name",
    "director_track_record",
    "based_on",
    "cinematic_universe",
    "is_animation",
    "is_live_action",
    "is_family_friendly",
    "mpaa_rating",
    "runtime_minutes",
    "awards_play",
    "expectations_summary",
    "reception_summary",
    "key_signals",
    "critic_bait_signals"
FROM "movies"
WHERE NOT EXISTS (SELECT 1 FROM "movies_new" WHERE "movies_new"."id" = "movies"."id");

DROP TABLE "movies";
ALTER TABLE "movies_new" RENAME TO "movies";

PRAGMA foreign_keys=ON;

