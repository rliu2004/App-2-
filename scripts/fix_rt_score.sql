-- Quick fix: Make rt_score nullable in SQLite
-- Run this manually if the migration fails

-- SQLite doesn't support ALTER COLUMN, so we need to recreate the table
PRAGMA foreign_keys=OFF;

-- Create new table with nullable rt_score
CREATE TABLE "movies_temp" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "year" INTEGER,
    "poster_url" TEXT,
    "rt_score" INTEGER,  -- NOW NULLABLE
    "genres" TEXT NOT NULL DEFAULT '[]',
    "runtime_minutes" INTEGER,
    "mpaa_rating" TEXT,
    "director_name" TEXT,
    "director_track_record" TEXT,
    "ip_type" TEXT NOT NULL DEFAULT 'Original',
    "franchise_name" TEXT,
    "franchise_entry_number" INTEGER,
    "based_on" TEXT,
    "cinematic_universe" TEXT,
    "is_animation" BOOLEAN NOT NULL DEFAULT false,
    "is_live_action" BOOLEAN NOT NULL DEFAULT true,
    "is_family_friendly" BOOLEAN NOT NULL DEFAULT false,
    "studio" TEXT,
    "budget_tier" TEXT,
    "release_type" TEXT,
    "release_season" TEXT,
    "awards_play" BOOLEAN NOT NULL DEFAULT false,
    "festival_premiere" TEXT,
    "critic_bait_signals" TEXT,
    "expectations_summary" TEXT,
    "reception_summary" TEXT,
    "key_signals" TEXT,
    "release_date" DATETIME,
    "distribution_type" TEXT,
    "franchise_id" TEXT,
    "sequel_number" INTEGER,
    "awards_play_signals" BOOLEAN NOT NULL DEFAULT false,
    "rating" TEXT,
    "runtime" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'UPCOMING',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Copy data
INSERT INTO "movies_temp" SELECT * FROM "movies";

DROP TABLE "movies";
ALTER TABLE "movies_temp" RENAME TO "movies";

PRAGMA foreign_keys=ON;

