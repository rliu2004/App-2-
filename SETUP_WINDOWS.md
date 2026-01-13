# Windows PowerShell Setup Guide

Complete end-to-end setup for learned model + reasoning on Windows PowerShell.

## Quick Start (One Command)

Run the automated script:

```powershell
powershell -ExecutionPolicy Bypass -File ml/run_all_windows.ps1
```

This script will:
1. Clean the database
2. Run migrations
3. Seed ~125 movies
4. Build dataset artifact
5. Train models
6. Start dev server with flags enabled

Then open: **http://localhost:3000/classify**

## Quick Start (Copy/Paste Commands)

Run these commands in order in PowerShell:

```powershell
# 1. Stop dev server if running (Ctrl+C)

# 2. Clean database (optional - fresh start)
Remove-Item -Path prisma\dev.db -ErrorAction SilentlyContinue
Remove-Item -Path prisma\dev.db-journal -ErrorAction SilentlyContinue

# 3. Run migrations
npm run db:migrate

# 4. Seed database (~125 movies)
npm run db:seed

# 5. Build dataset artifact
npx tsx ml/build_dataset.ts

# 6. Train models
python ml/train_thresholds.py

# 7. (Optional) Test reasoning
python ml/test_reasoning.py

# 8. Start app with learned model + reasoning
$env:USE_LEARNED_MODEL="true"
$env:USE_LEARNED_REASONING="true"
npm run dev
```

## Expected Outputs

### Step 4: Seed Database
```
Seeding database...
WAL mode enabled
Seeding patterns...
Seeded 20 patterns
Seeding movies...
Loaded 100 extra movies from movies_seed_extra.json
Total movies to seed: 125 (25 base + 100 extra)
Seeded 125 new movies, updated 0 existing movies
Total: 125 movies processed

=== SEED VERIFICATION ===
Movies in database: 125
Expected: ~125 (25 base + 100 extra)
✅ Database count matches expected range
Seeding complete!
```

### Step 5: Build Dataset
```
Building leakage-safe dataset...
Found 125 movies (exporting all, no limits)
Collected categorical values:
  Genres: 15
  IP Types: 8
  Studios: 12
  ...
Built 125 dataset rows

=== DATASET BUILD SUMMARY ===
Movies in database: 125
Dataset rows built: 125
✅ Dataset row count matches movie count
Dataset written to: ml/artifacts/dataset_v1.json
Total features per row: 92
```

### Step 6: Train Models
```
============================================================
Module 2: Train Threshold Models
============================================================
Loading dataset from ml/artifacts/dataset_v1.json...
Loaded 125 movies from dataset
Features: 92
RT Score range: 0 - 100

============================================================
Training threshold models
============================================================

--- Threshold: RT >= 50 ---
Positive class rate: 0.856 (107/125)
...
Training Summary
...
============================================================
Model artifact saved to: ml/artifacts/model_thresholds_v1.json
============================================================

============================================================
Weights report saved to: ml/artifacts/weights_report_v1.json
============================================================

Trained 5 threshold models
Features: 92
Training samples: 125
```

## Verification Checklist

After running all steps, verify:

- [ ] `prisma/dev.db` exists and has ~125 movies
- [ ] `ml/artifacts/dataset_v1.json` exists and has ~125 rows
- [ ] `ml/artifacts/model_thresholds_v1.json` exists and is valid JSON
- [ ] `ml/artifacts/weights_report_v1.json` exists
- [ ] Dev server starts without errors
- [ ] Navigate to `http://localhost:3000/classify`
- [ ] Fill in movie fields and click "Analyze"
- [ ] "Learned Model (Kalshi)" panel appears
- [ ] "Why This Prediction" panel appears
- [ ] View mode toggle appears

## Troubleshooting

**"Loaded 25 movies" instead of 125:**
- Check `data/movies_seed_extra.json` exists
- Re-run: `npm run db:seed`
- Check seed output shows "Loaded X extra movies"

**"AttributeError: 'CalibratedClassifierCV' has no attribute 'coef_'":**
- This is fixed in the latest code
- Re-run: `python ml/train_thresholds.py`

**Environment variables not working:**
- Set them in the same PowerShell session as `npm run dev`
- Or create `.env.local`:
  ```
  USE_LEARNED_MODEL=true
  USE_LEARNED_REASONING=true
  ```

**API returns `learnedPrediction.available: false`:**
- Check `ml/artifacts/model_thresholds_v1.json` exists
- Verify file is valid JSON
- Check console for error messages

## What Was Fixed

1. **Seed Script (`prisma/seed.ts`):**
   - Added verification logging to show final movie count
   - Confirms both base and extra movies are loaded

2. **Dataset Builder (`ml/build_dataset.ts`):**
   - Added summary logging showing movie count vs dataset rows
   - Verifies dataset matches database

3. **Model Trainer (`ml/train_thresholds.py`):**
   - Fixed `extract_model_weights()` to handle `CalibratedClassifierCV` correctly
   - Accesses `calibrated_classifiers_[0].base_estimator` instead of `base_estimator`
   - Added better error handling for calibration parameters
   - Added dataset file existence check with helpful error message

4. **Documentation:**
   - Added Windows PowerShell runbook to `ml/README.md`
   - Created this setup guide with exact commands

