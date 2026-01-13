# Fix: Legacy Field Errors (directorName, rtScore, etc.)

## Problem
When creating a new movie, you get errors like:
- `Argument rtScore is missing`
- `Argument directorName is missing`
- etc.

This happens because the database schema still has these fields as required (NOT NULL) from old migrations, but the new schema makes them optional.

## Solution

### Step 1: Stop Dev Server
**IMPORTANT:** Stop your dev server first (Ctrl+C)

### Step 2: Regenerate Prisma Client
```powershell
npm run db:generate
```

### Step 3: Reset Database (Recommended)
Since the schema changed significantly, the easiest fix is to reset:

```powershell
# Reset database (this deletes all data)
npx prisma migrate reset --force

# Create new migration with updated schema
npx prisma migrate dev --name update_to_new_schema

# Regenerate client
npm run db:generate

# Reseed with 25 historical movies
npm run db:seed

# Restart dev server
npm run dev
```

### Step 4: If Reset Doesn't Work - Manual Fix

If you want to keep existing data, you'll need to manually update the database schema to make these fields nullable. Use SQLite browser or command line:

```sql
-- Make all legacy fields nullable
PRAGMA foreign_keys=OFF;

-- Note: SQLite doesn't support ALTER COLUMN directly
-- You'll need to recreate the table (see scripts/fix_rt_score.sql for example)

PRAGMA foreign_keys=ON;
```

## What I Fixed

1. **Schema**: Added all legacy fields as optional (`String?`, `Int?`, etc.)
   - `directorName`, `directorTrackRecord`
   - `budgetTier`, `releaseType`, `releaseSeason`
   - `isAnimation`, `isLiveAction`, `isFamilyFriendly`
   - `mpaaRating`, `runtimeMinutes`
   - `awardsPlay`, `criticBaitSignals`
   - `expectationsSummary`, `receptionSummary`, `keySignals`
   - `basedOn`, `cinematicUniverse`
   - `franchiseName`, `franchiseEntryNumber`
   - `rtScore`

2. **API Route**: Now explicitly sets all legacy fields to `null` if not provided

## After Fixing

Try creating a movie again with just:
```json
{
  "title": "Dune: Part Two",
  "year": 2024,
  "studio": "Warner Bros.",
  "genres": ["Sci-Fi", "Adventure", "Drama"],
  "status": "UPCOMING"
}
```

All legacy fields will be automatically set to null/undefined, so you shouldn't get any missing field errors!

