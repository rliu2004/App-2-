# Quick Start Guide

## One-Command Setup (Windows PowerShell)

```powershell
powershell -ExecutionPolicy Bypass -File ml/run_all_windows.ps1
```

This will:
1. ✅ Clean database
2. ✅ Run migrations  
3. ✅ Seed ~125 movies (25 base + 100 extra)
4. ✅ Build dataset artifact (~125 rows)
5. ✅ Train models (creates `model_thresholds_v1.json` + `weights_report_v1.json`)
6. ✅ Start dev server with `USE_LEARNED_MODEL=true` and `USE_LEARNED_REASONING=true`

## What to Expect

### During Setup

**Seed Output:**
```
=== SEED SUMMARY ===
Base movies (movies_seed.json): 25
Extra movies (movies_seed_extra.json): 100
Total movies to seed: 125 (25 base + 100 extra)

=== SEED VERIFICATION ===
Movies in database: 125
✅ Database count exactly matches expected (125 movies)
```

**Dataset Build Output:**
```
Found 125 movies in database (exporting all, no limits)
...
=== DATASET BUILD SUMMARY ===
Movies in database: 125
Dataset rows built: 125
✅ Dataset row count matches movie count
```

**Training Output:**
```
Loading dataset from ml/artifacts/dataset_v1.json...
Loaded 125 movies from dataset
✅ Dataset size looks good (125 movies)
Features: 92
...
Model artifact saved to: [absolute path]
File size: [X] KB
Weights report saved to: [absolute path]
File size: [X] KB
```

### After Server Starts

1. **Open:** http://localhost:3000/classify

2. **Fill in movie fields:**
   - Genres: `Animation`, `Family`
   - Studio: `Disney`
   - IP Type: `Original`

3. **Click "Analyze"**

4. **You should see:**
   - ✅ "Learned Model (Kalshi)" panel with:
     - Predicted band (e.g., 70-90)
     - Threshold probabilities table (≥50, ≥60, ≥70, ≥80, ≥90)
     - Confidence indicator
   - ✅ "Why This Prediction" panel with:
     - Summary text
     - Positive drivers
     - Negative drivers
   - ✅ View mode toggle (Heuristic Only / Learned Only / Compare)

## Troubleshooting

**Only 25 movies in dataset:**
- Check seed output shows "Movies in database: 125"
- Re-run: `npm run db:seed`
- Re-run: `npx tsx ml/build_dataset.ts`

**Training shows "Loaded 25 movies":**
- Check `ml/artifacts/dataset_v1.json` has ~125 rows
- Re-run: `npx tsx ml/build_dataset.ts`
- Re-run: `python ml/train_thresholds.py`

**Artifacts not found:**
- Check `ml/artifacts/model_thresholds_v1.json` exists
- Check file is valid JSON
- Re-run: `python ml/train_thresholds.py`

**UI doesn't show learned model:**
- Verify env vars: `$env:USE_LEARNED_MODEL` and `$env:USE_LEARNED_REASONING`
- Restart dev server after setting env vars
- Check browser console for errors

## Manual Steps (If Script Fails)

```powershell
# 1. Clean DB
Remove-Item prisma\dev.db -ErrorAction SilentlyContinue

# 2. Migrate
npm run db:migrate

# 3. Seed
npm run db:seed

# 4. Build dataset
npx tsx ml/build_dataset.ts

# 5. Train
python ml/train_thresholds.py

# 6. Start server
$env:USE_LEARNED_MODEL="true"
$env:USE_LEARNED_REASONING="true"
npm run dev
```

