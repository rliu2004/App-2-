# Fix: rtScore Required Error

## Problem
When creating a new movie, you get an error: `Argument rtScore is missing`.

This happens because the database schema still has `rt_score` as required (NOT NULL) from the old migrations.

## Quick Fix (Choose One)

### Option 1: Reset Database (Recommended for Fresh Start)

1. **Stop your dev server** (Ctrl+C)

2. **Reset database:**
   ```powershell
   npx prisma migrate reset --force
   ```

3. **Run migrations:**
   ```powershell
   npx prisma migrate dev
   ```

4. **Regenerate Prisma client:**
   ```powershell
   npm run db:generate
   ```

5. **Reseed database:**
   ```powershell
   npm run db:seed
   ```

6. **Restart dev server:**
   ```powershell
   npm run dev
   ```

### Option 2: Manual SQL Fix (If You Want to Keep Data)

1. **Stop your dev server** (Ctrl+C)

2. **Use SQLite command line or DB browser to run:**
   ```sql
   PRAGMA foreign_keys=OFF;
   
   CREATE TABLE "movies_new" AS SELECT * FROM "movies";
   DROP TABLE "movies";
   
   -- Recreate with nullable rt_score
   CREATE TABLE "movies" (
       "id" TEXT NOT NULL PRIMARY KEY,
       "title" TEXT NOT NULL,
       "year" INTEGER,
       "poster_url" TEXT,
       "rt_score" INTEGER,  -- NULLABLE NOW
       "genres" TEXT NOT NULL DEFAULT '[]',
       -- ... (all other fields from schema)
       "release_date" DATETIME,
       "studio" TEXT,
       "distribution_type" TEXT,
       "ip_type" TEXT NOT NULL DEFAULT 'Original',
       "franchise_id" TEXT,
       "sequel_number" INTEGER,
       "festival_premiere" TEXT,
       "awards_play_signals" BOOLEAN NOT NULL DEFAULT false,
       "rating" TEXT,
       "runtime" INTEGER,
       "status" TEXT NOT NULL DEFAULT 'UPCOMING',
       "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
       "updated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
   );
   
   INSERT INTO "movies" SELECT * FROM "movies_new";
   DROP TABLE "movies_new";
   
   PRAGMA foreign_keys=ON;
   ```

3. **Regenerate Prisma client:**
   ```powershell
   npm run db:generate
   ```

4. **Restart dev server**

## What Changed

The API route now explicitly sets `rtScore: null` when creating movies. Historical movies should use the `Outcome` model instead of the `rtScore` field.

## After Fixing

Try creating a movie again with the JSON format. The error should be gone!

Example:
```json
{
  "title": "Dune: Part Two",
  "year": 2024,
  "studio": "Warner Bros.",
  "distributionType": "Wide",
  "genres": ["Sci-Fi", "Adventure", "Drama"],
  "ipType": "Sequel",
  "status": "UPCOMING"
}
```

