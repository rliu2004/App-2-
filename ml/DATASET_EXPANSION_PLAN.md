# Dataset Expansion Plan

## Current Status

- **Current dataset size:** 25 movies (in `data/movies_seed.json`)
- **Target dataset size:** ~120 movies
- **Git history status:** The original ~120-movie version is not present in git history

## Finding the Original Dataset

### Options to Locate the Original ~120 Movies

1. **Check other branches or remotes:**
   ```bash
   git log --all --full-history -- data/movies_seed.json
   git branch -r
   ```

2. **Check backup locations:**
   - Look for backup files: `movies_seed.json.backup`, `movies_seed_original.json`, etc.
   - Check external backups or cloud storage
   - Check other developer machines or shared drives

3. **Check if stored elsewhere:**
   - Look in `scripts/` or other directories
   - Check if there's a separate data archive file

4. **Restore from external source:**
   - If the original data came from an external API or scraping, re-fetch following the same process
   - Ensure any re-fetching uses only pre-release structured fields (no leakage)

## Safe Expansion Plan (If Original Data Found)

### Prerequisites
- Original seed file must contain only leakage-safe fields
- All movies must have valid `rtScore` (0-100)
- No hindsight or post-release information in structured fields

### Steps to Expand

1. **Backup current seed file:**
   ```bash
   cp data/movies_seed.json data/movies_seed.json.backup
   ```

2. **Restore original seed file:**
   - Replace `data/movies_seed.json` with the ~120-movie version
   - Verify all movies have required fields (especially `rtScore`)

3. **Validate seed file:**
   ```bash
   # Quick validation - check movie count and required fields
   node -e "const data = require('./data/movies_seed.json'); console.log('Movies:', data.length); console.log('All have rtScore:', data.every(m => typeof m.rtScore === 'number' && m.rtScore >= 0 && m.rtScore <= 100));"
   ```

4. **Clean reseed database:**
   ```bash
   # Stop dev server first!
   rm prisma/dev.db
   npm run db:migrate
   npm run db:seed
   ```

5. **Rebuild dataset artifact:**
   ```bash
   npx tsx ml/build_dataset.ts
   ```

6. **Verify output:**
   - Check that ~120 movies are exported
   - Verify leakage audit passes
   - Confirm `social_commentary_boost` remains excluded

## Adding NEW Movies (Beyond Original ~120)

**⚠️ Important:** Only proceed if you have a real source of truth for RT scores and structured fields.

### Requirements for New Movies

1. **Source of truth for RT scores:**
   - Must come from actual Rotten Tomatoes data (not fabricated)
   - Ensure scores are final/stable (not early review scores)
   - No scores derived from model predictions

2. **Leakage-safe structured fields only:**
   - Use only pre-release information
   - No reception summaries or critic consensus text
   - No fields that could contain hindsight (e.g., "acclaimed", "award-winning" in director track record)

3. **Required fields (from schema):**
   ```typescript
   {
     title: string;
     year: number;
     rtScore: number; // 0-100, REQUIRED
     genres: string[]; // JSON array
     ipType: string; // e.g., "Original", "Adaptation-Book"
     budgetTier: string; // "Micro", "Low", "Mid", "Big"
     releaseType: string; // "Wide", "Limited", "Streaming"
     releaseSeason: string; // "Winter", "Spring", "Summer", "Fall", "Holiday"
     awardsPlay: boolean;
     // ... other structured fields
   }
   ```

4. **Validation checklist:**
   - ✅ All movies have numeric `rtScore` (0-100)
   - ✅ No `expectationsSummary` or `receptionSummary` used in dataset builder
   - ✅ No `keySignals` field used (may be derived from RT score)
   - ✅ No `directorTrackRecord` with hindsight language
   - ✅ No `criticBaitSignals` with post-release information
   - ✅ All structured fields are factual, pre-release information

### Potential Data Sources

1. **Rotten Tomatoes API or public data:**
   - RT scores: From RT official API or verified public sources
   - Structured fields: From movie databases (IMDb, TMDB) for pre-release info

2. **Curated dataset:**
   - Use a well-documented movie dataset with RT scores
   - Ensure it doesn't include hindsight summaries

3. **Manual curation:**
   - Manually add movies with verified RT scores
   - Use only publicly available pre-release information
   - Double-check for any leakage risks

### Implementation Steps (If Adding New Movies)

1. **Create expansion seed file:**
   ```bash
   # Create separate file for new movies
   # e.g., data/movies_expansion.json
   ```

2. **Validate new movies:**
   ```bash
   # Run validation script (create if needed)
   npx tsx scripts/validate_movies.ts data/movies_expansion.json
   ```

3. **Merge into main seed file:**
   ```bash
   # Merge after validation passes
   node -e "const base = require('./data/movies_seed.json'); const expand = require('./data/movies_expansion.json'); const merged = [...base, ...expand]; require('fs').writeFileSync('data/movies_seed.json', JSON.stringify(merged, null, 2));"
   ```

4. **Reseed and rebuild:**
   ```bash
   rm prisma/dev.db
   npm run db:migrate
   npm run db:seed
   npx tsx ml/build_dataset.ts
   ```

## Leakage Safeguards

When adding any new movies, ensure:

1. **No RT score leakage:**
   - RT score is ONLY used as the target variable
   - No features derived from RT score
   - No fields that correlate with RT score in a circular way

2. **No hindsight information:**
   - No reception summaries
   - No critic consensus text
   - No awards won (only `awardsPlay` boolean for pre-release positioning)
   - No "acclaimed" or "award-winning" in director track record

3. **Text field safety:**
   - `basedOn` can include factual descriptors ("book", "game", "novel") but not reception language
   - `directorName` is safe (factual)
   - `directorTrackRecord` must NOT contain hindsight

4. **Pattern trigger safety:**
   - All patterns use only structured fields
   - No patterns triggered from text analysis
   - `social_commentary_boost` remains excluded

## Verification

After expansion, verify:

```bash
# Check dataset
npx tsx ml/build_dataset.ts

# Expected output:
# - Movie rows exported: ~120 (or target number)
# - All leakage audits pass
# - social_commentary_boost excluded
# - RT Score range: 0-100
```

## Notes

- This plan assumes the original ~120 movies exist somewhere and can be restored
- If they don't exist, expansion must follow the "Adding NEW Movies" guidelines above
- Never fabricate RT scores or structured field data
- Always validate for leakage before adding to the seed file

