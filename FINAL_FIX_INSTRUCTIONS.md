# Final Fix: Complete Database Reset Required

## Problem
The database schema is out of sync. The Prisma schema has new fields like `releaseDate`, `distributionType`, etc., but the database table doesn't have these columns yet. The old database still has the old schema structure.

## Solution: Reset Database Completely

**IMPORTANT: Stop your dev server first!** (Ctrl+C in the terminal)

Then run these commands:

```powershell
# 1. Reset database completely (this deletes all data and recreates schema)
npx prisma migrate reset --force --skip-seed

# 2. Create a fresh migration based on current schema
npx prisma migrate dev --name new_complete_schema

# 3. Regenerate Prisma client (should work now since DB is reset)
npm run db:generate

# 4. Seed with 25 historical movies
npm run db:seed

# 5. Restart dev server
npm run dev
```

## What This Does

1. **Resets database** - Deletes the old database and schema
2. **Creates new migration** - Generates SQL to create the new schema with all fields
3. **Regenerates client** - Updates Prisma client to match the new schema
4. **Seeds data** - Adds 25 historical movies with outcomes
5. **Ready to use** - Everything should work now!

## After Reset

Try creating a movie with just:
```json
{
  "title": "Dune: Part Two",
  "year": 2024,
  "studio": "Warner Bros.",
  "genres": ["Sci-Fi", "Adventure", "Drama"],
  "status": "UPCOMING"
}
```

All fields should work now!

## If Reset Fails

If you get errors about migrations or locked database:

1. Close all terminals running the dev server
2. Delete `prisma/dev.db`, `prisma/dev.db-wal`, `prisma/dev.db-shm` files
3. Run: `npx prisma migrate dev --name init`
4. Run: `npm run db:generate`
5. Run: `npm run db:seed`

Then restart the dev server.

