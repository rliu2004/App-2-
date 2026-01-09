# Database Reseed Instructions

## Current Status

- **Seed file:** `data/movies_seed.json` contains **25 movies**
- **Git history:** The original ~120-movie version is **NOT present in git history**
- **Action needed:** If you have the original ~120-movie seed file, restore it before reseeding

## Reseed Steps

### 1. Stop the Dev Server

**Important:** Always stop the dev server before reseeding to avoid database locking issues.

```bash
# If dev server is running, stop it with Ctrl+C
```

### 2. Delete Existing Database

```bash
# Delete the database file
rm prisma/dev.db

# Windows PowerShell:
Remove-Item prisma/dev.db

# Or manually delete: prisma/dev.db
```

### 3. Run Migrations

```bash
npm run db:migrate
```

This recreates the database schema.

### 4. Seed the Database

```bash
npm run db:seed
```

This populates the database with movies from `data/movies_seed.json`.

**Note:** The seed script uses upsert logic, so running it multiple times is safe (won't create duplicates).

### 5. Rebuild ML Dataset Artifact

After reseeding, regenerate the dataset artifact:

```bash
npx tsx ml/build_dataset.ts
```

This will:
- Export all movies from the database
- Run leakage audits
- Generate `ml/artifacts/dataset_v1.json`
- Print comprehensive sanity checks

### 6. Restart Dev Server

```bash
npm run dev
```

## Expected Results

After reseeding with current 25 movies:
- Database will contain 25 movies
- Dataset artifact will export 25 movies
- Warning will appear: "Dataset has only 25 movies. Expected ~120 for full dataset."

After reseeding with restored ~120 movies:
- Database will contain ~120 movies
- Dataset artifact will export ~120 movies
- No warnings should appear

## Restoring Original ~120 Movies

If you have the original ~120-movie seed file:

1. **Backup current file:**
   ```bash
   cp data/movies_seed.json data/movies_seed.json.backup
   ```

2. **Restore original file:**
   - Replace `data/movies_seed.json` with the ~120-movie version
   - Verify all movies have numeric `rtScore` (0-100)

3. **Follow reseed steps above**

4. **Verify:**
   ```bash
   npx tsx ml/build_dataset.ts
   # Should show ~120 movies exported
   ```

See `ml/DATASET_EXPANSION_PLAN.md` for detailed expansion guidelines.

