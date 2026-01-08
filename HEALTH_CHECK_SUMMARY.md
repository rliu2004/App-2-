# Health Check Summary - RT Pattern Trainer

## Issues Found and Fixed

### A) Port Configuration ✅
**Issue:** No explicit port configuration, causing confusion when port 3000 is occupied.

**Fixes:**
- Updated `package.json`: Changed `"dev"` script to `"next dev -p 3000"` to pin port 3000
- Added `"dev:port"` script for auto-port selection if needed
- Added troubleshooting section to README with Windows/Mac/Linux commands to find and kill processes on port 3000

### B) Runtime Error: Cannot read properties of undefined (reading 'map') ✅
**Issue:** `app/page.tsx` crashed when `movie.genres` was undefined.

**Fixes:**
- Added defensive array extraction at component render: `const genres = Array.isArray(movie.genres) ? movie.genres : []`
- Applied same pattern to `criticBaitSignals`, `bands`, and `thresholds`
- Replaced all unsafe `.map()` calls with safe versions using extracted arrays
- Added defensive checks in:
  - `app/page.tsx` - All movie array fields
  - `app/history/page.tsx` - Genres filtering
  - `app/classify/page.tsx` - All array mappings
  - `app/patterns/page.tsx` - Examples, counterexamples, related patterns

### C) API Response Normalization ✅
**Issue:** APIs could return undefined arrays causing frontend crashes.

**Fixes:**
- `app/api/movie/next/route.ts`:
  - Added try-catch blocks around all JSON.parse operations
  - Ensured arrays always default to `[]` if parsing fails
  - Validated parsed results are actually arrays before using
  - Applied to `genres`, `criticBaitSignals`, `keySignals`, `bands`, `thresholds`
- `app/api/history/route.ts`: Safe JSON parsing for genres
- `app/api/attempt/route.ts`: Safe parsing for keySignals
- `app/api/stats/route.ts`: Added null checks for thresholds array

### D) Database and Query Issues ✅
**Fixes:**
- Fixed `where` clause construction to handle empty `recentMovieIds` array
- Added error handling for attempts query (handles empty table gracefully)
- Ensured `where` object is always valid (never undefined)

## Files Changed

1. **package.json**
   - Changed `dev` script to pin port 3000
   - Added `dev:port` alternative

2. **app/page.tsx**
   - Added defensive array extraction before render
   - Replaced all `.map()` calls with safe versions
   - Added guards for undefined arrays

3. **app/api/movie/next/route.ts**
   - Added safe JSON parsing with try-catch
   - Fixed where clause construction
   - Added error handling for recent attempts query
   - Ensured arrays always default to `[]`

4. **app/api/history/route.ts**
   - Safe JSON parsing for genres
   - Added null checks in getUniqueValues

5. **app/api/stats/route.ts**
   - Added null checks for thresholds array access
   - Fixed duplicate query issues

6. **app/history/page.tsx**
   - Safe array handling in genre filtering

7. **app/classify/page.tsx**
   - Safe array handling for all mapped arrays

8. **app/patterns/page.tsx**
   - Safe array handling for examples, counterexamples, related patterns

9. **README.md**
   - Added port troubleshooting section
   - Added instructions to check terminal for actual port

## Clean Start Commands

**IMPORTANT:** The dev server needs to be RESTARTED to pick up API route changes. Next.js hot reload sometimes doesn't catch API route modifications.

```bash
# 1. Stop any running dev servers (Ctrl+C in terminal)

# 2. If port 3000 is occupied, free it:
# Windows:
netstat -ano | findstr :3000
taskkill /PID <PID> /F

# Mac/Linux:
lsof -ti:3000 | xargs kill -9

# 3. Start fresh:
npm run dev
```

**Check the terminal output** - it will show:
```
▲ Next.js 14.x.x
- Local:        http://localhost:XXXX
```
Use the port shown (should be 3000 if available).

## Verification Checklist

After restarting the server, verify:

1. ✅ Homepage (`/`) loads without crashing
   - Should show movie with genres as pills
   - Should show band selection buttons
   - Should show threshold YES/NO questions

2. ✅ API `/api/movie/next` returns valid JSON
   - Contains `genres` array (never undefined)
   - Contains `bands` array
   - Contains `thresholds` array

3. ✅ `/classify` page loads
   - Structured fields work
   - Array inputs (genres, signals) work

4. ✅ `/history` page loads (even with no attempts)
   - Should show empty state gracefully

5. ✅ `/stats` page loads (even with no attempts)
   - Should show zeros/defaults gracefully

## SQLite Locking Troubleshooting

If you see "database is locked" errors:

1. **Stop the dev server** (Ctrl+C)
2. **Wait 2-3 seconds**
3. **Delete journal file** (if exists):
   ```bash
   # Windows
   del prisma\dev.db-journal
   
   # Mac/Linux
   rm prisma/dev.db-journal
   ```
4. **Restart**: `npm run dev`

**Prevention:**
- Don't run multiple dev servers
- Stop server before running migrations/seeds
- WAL mode is enabled automatically (in `lib/prisma.ts`)

## Next Steps

The code is now defensive and should handle:
- Empty/undefined arrays
- Missing database records
- Empty database state
- Malformed JSON in database

**If issues persist after restart:**
1. Check browser console for specific errors
2. Check terminal/console for server-side errors
3. Verify database is seeded: `npm run db:seed`
4. Verify Prisma client is generated: `npm run db:generate`


