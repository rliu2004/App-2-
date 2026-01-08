-- CreateTable
CREATE TABLE "movies" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "posterUrl" TEXT,
    "rt_score" INTEGER NOT NULL,
    "genres" TEXT NOT NULL,
    "runtime_minutes" INTEGER,
    "mpaa_rating" TEXT,
    "director_name" TEXT NOT NULL,
    "director_track_record" TEXT,
    "ip_type" TEXT NOT NULL,
    "franchise_name" TEXT,
    "franchise_entry_number" INTEGER,
    "based_on" TEXT,
    "cinematic_universe" TEXT,
    "is_animation" BOOLEAN NOT NULL DEFAULT false,
    "is_live_action" BOOLEAN NOT NULL DEFAULT true,
    "is_family_friendly" BOOLEAN NOT NULL DEFAULT false,
    "studio" TEXT,
    "budget_tier" TEXT NOT NULL,
    "release_type" TEXT NOT NULL,
    "release_season" TEXT NOT NULL,
    "awards_play" BOOLEAN NOT NULL DEFAULT false,
    "festival_premiere" TEXT,
    "critic_bait_signals" TEXT NOT NULL,
    "expectations_summary" TEXT NOT NULL,
    "reception_summary" TEXT NOT NULL,
    "key_signals" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "attempts" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "movie_id" TEXT NOT NULL,
    "guessed_score" INTEGER NOT NULL,
    "actual_score" INTEGER NOT NULL,
    "absolute_error" INTEGER NOT NULL,
    "signed_error" INTEGER NOT NULL,
    "one_sentence_justification" TEXT NOT NULL,
    "confidence" INTEGER,
    CONSTRAINT "attempts_movie_id_fkey" FOREIGN KEY ("movie_id") REFERENCES "movies" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "pattern_library" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "pattern_key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "how_to_use" TEXT NOT NULL,
    "typical_direction" TEXT NOT NULL,
    "typical_magnitude" TEXT NOT NULL,
    "examples" TEXT NOT NULL,
    "counterexamples" TEXT NOT NULL,
    "related_patterns" TEXT NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "pattern_library_pattern_key_key" ON "pattern_library"("pattern_key");
