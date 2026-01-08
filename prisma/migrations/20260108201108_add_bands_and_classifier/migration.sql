-- CreateTable
CREATE TABLE "attempt_thresholds" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "attempt_id" TEXT NOT NULL,
    "threshold" INTEGER NOT NULL,
    "predicted_yes" BOOLEAN NOT NULL,
    "actual_yes" BOOLEAN NOT NULL,
    "correct" BOOLEAN NOT NULL,
    CONSTRAINT "attempt_thresholds_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "attempts" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "dossiers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "structured_fields" TEXT NOT NULL,
    "dossier_text" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "dossier_runs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dossier_id" TEXT NOT NULL,
    "triggered_patterns" TEXT NOT NULL,
    "predicted_point" INTEGER NOT NULL,
    "predicted_low" INTEGER NOT NULL,
    "predicted_high" INTEGER NOT NULL,
    "top_drivers" TEXT NOT NULL,
    "counterfactuals" TEXT NOT NULL,
    CONSTRAINT "dossier_runs_dossier_id_fkey" FOREIGN KEY ("dossier_id") REFERENCES "dossiers" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_attempts" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "movie_id" TEXT NOT NULL,
    "actual_score" INTEGER NOT NULL,
    "one_sentence_justification" TEXT NOT NULL,
    "selected_band_low" INTEGER,
    "selected_band_high" INTEGER,
    "threshold_correct" INTEGER,
    "threshold_total" INTEGER,
    "guessed_score" INTEGER,
    "absolute_error" INTEGER,
    "signed_error" INTEGER,
    "confidence" INTEGER,
    CONSTRAINT "attempts_movie_id_fkey" FOREIGN KEY ("movie_id") REFERENCES "movies" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_attempts" ("absolute_error", "actual_score", "confidence", "created_at", "guessed_score", "id", "movie_id", "one_sentence_justification", "signed_error") SELECT "absolute_error", "actual_score", "confidence", "created_at", "guessed_score", "id", "movie_id", "one_sentence_justification", "signed_error" FROM "attempts";
DROP TABLE "attempts";
ALTER TABLE "new_attempts" RENAME TO "attempts";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
