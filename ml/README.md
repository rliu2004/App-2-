# ML Module: Threshold Model Training

## Module 2: Train Leakage-Safe Threshold Models

This module trains binary classifiers for RT score thresholds using regularized logistic regression, replacing arbitrary pattern magnitudes with learned weights.

## Setup

1. **Install Python dependencies:**
   ```bash
   pip install -r ml/requirements.txt
   ```

   Or install manually:
   ```bash
   pip install scikit-learn numpy
   ```

## Usage

### Training

1. **Ensure dataset is generated:**
   ```bash
   npx tsx ml/build_dataset.ts
   ```
   This creates `ml/artifacts/dataset_v1.json`

2. **Train threshold models:**
   ```bash
   python ml/train_thresholds.py
   ```
   This creates `ml/artifacts/model_thresholds_v1.json`

### Inference

Use the inference helper to make predictions:

```python
from ml.inference import predict_thresholds, predict_band

# Load model artifact
from ml.inference import load_model_artifact
artifact = load_model_artifact()

# Predict with a feature vector (92 features in order)
feature_vector = [0.0] * 92  # Your feature values here

# Get threshold probabilities
threshold_probs = predict_thresholds(feature_vector, artifact)

# Get implied band
band_low, band_high = predict_band(feature_vector, artifact)[1]

print(f"P(RT >= 50): {threshold_probs[50]:.3f}")
print(f"P(RT >= 60): {threshold_probs[60]:.3f}")
print(f"P(RT >= 70): {threshold_probs[70]:.3f}")
print(f"P(RT >= 80): {threshold_probs[80]:.3f}")
print(f"P(RT >= 90): {threshold_probs[90]:.3f}")
print(f"Implied band: {band_low}-{band_high}")
```

## Model Details

- **Algorithm:** L2-regularized Logistic Regression (C=1.0)
- **Thresholds:** [50, 60, 70, 80, 90]
- **Calibration:** Platt scaling (sigmoid calibration)
- **Evaluation:** 5-fold stratified cross-validation
- **Monotonicity:** Enforced post-prediction (P(>=90) <= P(>=80) <= ... <= P(>=50))

## Output

The training script produces:
- `ml/artifacts/model_thresholds_v1.json` - Model artifact with:
  - Coefficients and intercepts for each threshold
  - Calibration parameters (Platt scaling)
  - Training metrics (accuracy, precision, recall, ROC-AUC, Brier score)
  - CV metrics
  - Reliability bins for calibration
  - Monotonicity violation counts

## Features

The model uses only leakage-safe features from `dataset_v1.json`:
- Genre flags (one-hot encoded)
- IP type flags
- Franchise signals
- Budget tier, release type/season
- Awards play, festival premiere
- Pattern trigger flags (boolean)

**No text features, no hindsight fields, no RT score leakage.**

## Module 4: Human-Readable Reasoning

The reasoning generator (`lib/reasoning.ts`) provides interpretable explanations for model predictions using learned coefficients. It computes per-feature contributions and generates human-readable summaries.

### Usage

Enable learned reasoning in the classify API by setting the environment variable:
```bash
USE_LEARNED_REASONING=true
```

When enabled, the `/api/classify` response includes a `reasoning` section with:
- `positiveDrivers`: Top 3 positive feature contributions
- `negativeDrivers`: Top 3 negative feature contributions  
- `summaryText`: Generated explanation text
- `threshold`: The threshold used (default: 80)
- `probability`: Predicted probability

### Testing

Run the reasoning test/demo:
```bash
python ml/test_reasoning.py
```

This will:
- Load the dataset and model artifact
- Sample 3 movies deterministically
- Generate reasoning for each
- Verify feature ordering
- Test that explanations change when features change

## Windows PowerShell Runbook (End-to-End)

Complete workflow to seed database, build dataset, train models, and start the app with learned model + reasoning enabled.

### Quick Start (Automated)

Run the automated script:

```powershell
powershell -ExecutionPolicy Bypass -File ml/run_all_windows.ps1
```

This will run all steps automatically and start the dev server with flags enabled.

### Manual Steps (Alternative)

### Prerequisites

1. **Python dependencies installed:**
   ```powershell
   pip install scikit-learn numpy
   ```

2. **Node dependencies installed:**
   ```powershell
   npm install
   ```

### Complete Setup Workflow

**Step 1: Stop dev server (if running)**
```powershell
# Press Ctrl+C in the terminal where dev server is running
# Or close that terminal window
```

**Step 2: Clean database (optional - only if you want a fresh start)**
```powershell
# Remove existing database
Remove-Item -Path prisma\dev.db -ErrorAction SilentlyContinue
Remove-Item -Path prisma\dev.db-journal -ErrorAction SilentlyContinue
```

**Step 3: Run database migrations**
```powershell
npm run db:migrate
```

**Step 4: Seed database with movies**
```powershell
npm run db:seed
```

**Expected output:**
```
Seeding database...
Seeded X patterns
Seeding movies...
Loaded Y extra movies from movies_seed_extra.json
Total movies to seed: ~125 (25 base + 100 extra)
Seeded Z new movies, updated W existing movies
Total: ~125 movies processed

=== SEED VERIFICATION ===
Movies in database: ~125
Expected: ~125 (25 base + 100 extra)
✅ Database count matches expected range
Seeding complete!
```

**Step 5: Build dataset artifact**
```powershell
npx tsx ml/build_dataset.ts
```

**Expected output:**
```
Building leakage-safe dataset...
Found ~125 movies (exporting all, no limits)
...
Built ~125 dataset rows

=== DATASET BUILD SUMMARY ===
Movies in database: ~125
Dataset rows built: ~125
✅ Dataset row count matches movie count
Dataset written to: ml/artifacts/dataset_v1.json
```

**Step 6: Train threshold models**
```powershell
python ml/train_thresholds.py
```

**Expected output:**
```
============================================================
Module 2: Train Threshold Models
============================================================
Loading dataset from ml/artifacts/dataset_v1.json...
Loaded ~125 movies from dataset
Features: ~92
RT Score range: 0 - 100
...
Training Summary
...
Model artifact saved to: ml/artifacts/model_thresholds_v1.json
Weights report saved to: ml/artifacts/weights_report_v1.json
Trained 5 threshold models
```

**Step 7: Test reasoning (optional)**
```powershell
python ml/test_reasoning.py
```

**Step 8: Smoke test learned model integration (optional)**
```powershell
# First, start the dev server in another terminal (see Step 9)
# Then in a new terminal:
$env:USE_LEARNED_MODEL="true"
npx tsx ml/smoke_test_app_learned_model.ts
```

**Step 9: Start app with learned model + reasoning enabled**
```powershell
$env:USE_LEARNED_MODEL="true"
$env:USE_LEARNED_REASONING="true"
npm run dev
```

**Expected output:**
```
  ▲ Next.js 14.0.4
  - Local:        http://localhost:3000
  ...
```

**Step 10: Verify in browser**
1. Navigate to `http://localhost:3000/classify`
2. Fill in movie fields (e.g., genres: ["Animation", "Family"], studio: "Disney")
3. Click "Analyze"
4. Verify:
   - "Learned Model (Kalshi)" panel appears with threshold probabilities
   - "Why This Prediction" panel appears with reasoning
   - View mode toggle appears (Heuristic Only / Learned Only / Compare)

**Step 11: Test API directly (optional)**
```powershell
# In another PowerShell terminal (while dev server is running):
$body = @{
    structured_fields = @{
        genres = @("Animation", "Family")
        ip_type = "Original"
        studio = "Disney"
    }
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:3000/api/classify" -Method POST -Body $body -ContentType "application/json"
```

**Expected response includes:**
- `learnedPrediction.enabled: true`
- `learnedPrediction.available: true`
- `learnedPrediction.thresholds: { "50": 0.91, ... }`
- `learnedPrediction.band: { "low": 70, "high": 90 }`
- `reasoningStatus.enabled: true`
- `reasoningStatus.available: true`
- `reasoning: { positiveDrivers: [...], negativeDrivers: [...], summaryText: "..." }`

### Troubleshooting

**Issue: "Loaded 25 movies" instead of ~125**
- Check that `data/movies_seed_extra.json` exists and is valid JSON
- Verify seed script output shows "Loaded X extra movies"
- Check database count: `npm run db:seed` should show ~125 movies
- Re-run: `npm run db:seed`

**Issue: "AttributeError: 'CalibratedClassifierCV' has no attribute 'coef_'"**
- This should be fixed in the latest code
- If you still see this, ensure you're using the updated `extract_model_weights()` function
- Re-run: `python ml/train_thresholds.py`

**Issue: Dataset has fewer rows than expected**
- Verify database has ~125 movies: check seed output
- Re-run: `npx tsx ml/build_dataset.ts`
- Check `ml/artifacts/dataset_v1.json` row count

**Issue: Learned model not appearing in UI**
- Verify `ml/artifacts/model_thresholds_v1.json` exists
- Check environment variables are set: `$env:USE_LEARNED_MODEL`
- Restart dev server after setting env vars
- Check browser console for errors

**Issue: PowerShell env vars not persisting**
- PowerShell env vars are session-scoped
- Set them in the same terminal where you run `npm run dev`
- Or create a `.env.local` file:
  ```
  USE_LEARNED_MODEL=true
  USE_LEARNED_REASONING=true
  ```

## Runbook

Quick reference commands for common tasks:

### 1. Install Dependencies

```bash
pip install -r ml/requirements.txt
```

### 2. Train Models

```bash
python ml/train_thresholds.py
```

This will:
- Load `ml/artifacts/dataset_v1.json`
- Train threshold models for [50, 60, 70, 80, 90]
- Save model artifact to `ml/artifacts/model_thresholds_v1.json`
- Generate weights report at `ml/artifacts/weights_report_v1.json`

### 3. Verify Artifact Exists

```bash
# On Windows (PowerShell)
Test-Path ml/artifacts/model_thresholds_v1.json

# On Unix/Mac
test -f ml/artifacts/model_thresholds_v1.json && echo "Artifact exists" || echo "Artifact missing"
```

Or check manually:
- `ml/artifacts/model_thresholds_v1.json` should exist and be non-empty
- `ml/artifacts/weights_report_v1.json` should exist after training

### 4. Quick Inference Demo

```bash
python ml/smoke_test_inference.py
```

This will:
- Load the dataset and model artifact
- Sample 3 movies deterministically (fixed seed)
- Run inference and print predictions
- Verify monotonicity post-processing
- Exit with error code if artifacts are missing or feature ordering mismatches

## Module 4 End-to-End

Complete workflow to train models, generate reasoning, and verify end-to-end:

### 1. Install Dependencies

```bash
pip install -r ml/requirements.txt
```

### 2. Train Models

```bash
python ml/train_thresholds.py
```

This creates:
- `ml/artifacts/model_thresholds_v1.json` - Model artifact
- `ml/artifacts/weights_report_v1.json` - Weights sanity report

### 3. Test Reasoning (Python)

```bash
python ml/test_reasoning.py
```

This will:
- Load dataset and model artifact
- Sample 3 movies deterministically
- Generate reasoning for each movie
- Print drivers and summary text
- Verify feature ordering
- Test that explanations change when features change

### 4. Enable Reasoning in App

Set the environment variable and start the dev server:

```bash
USE_LEARNED_REASONING=true npm run dev
```

Or add to `.env.local`:
```
USE_LEARNED_REASONING=true
```

### 5. Verify Reasoning in API

**Test the classify API endpoint:**

```bash
# With flag enabled and artifact present
curl -X POST http://localhost:3000/api/classify \
  -H "Content-Type: application/json" \
  -d '{
    "structured_fields": {
      "genres": ["Animation", "Family"],
      "ip_type": "Original",
      "studio": "Disney"
    }
  }'
```

**Expected response when reasoning is available:**
```json
{
  "patterns": [...],
  "scoreRange": {...},
  "topDrivers": [...],
  "counterfactuals": [...],
  "reasoning": {
    "positiveDrivers": [...],
    "negativeDrivers": [...],
    "summaryText": "...",
    "threshold": 80,
    "probability": 0.75
  },
  "reasoningStatus": {
    "enabled": true,
    "available": true
  },
  "runId": "..."
}
```

**Expected response when artifact is missing:**
```json
{
  "patterns": [...],
  "scoreRange": {...},
  "topDrivers": [...],
  "counterfactuals": [...],
  "reasoningStatus": {
    "enabled": true,
    "available": false,
    "reason": "Missing model artifact. Run python ml/train_thresholds.py"
  },
  "runId": "..."
}
```

**When flag is disabled (default):**
- No `reasoning` field
- No `reasoningStatus` field
- App behaves exactly as before Module 4

### 6. Verify in UI

1. Navigate to `/classify` page
2. Fill in structured fields (e.g., genres, studio, IP type)
3. Click "Analyze"
4. Check response - if `USE_LEARNED_REASONING=true` and artifact exists, you should see reasoning data

### 7. Smoke Test API

```bash
python ml/smoke_test_api_reasoning.py
```

This validates:
- Reasoning absent when flag is off
- `reasoningStatus` shows missing artifact if artifact absent
- Reasoning present when flag is on and artifact exists
- Response shape is correct in all cases

## Module 5: Learned Model Integration (Kalshi-Style)

The learned model integration provides threshold probability predictions and implied score bands using the trained threshold models. This replaces heuristic predictions with learned predictions when enabled via feature flag.

### Usage

Enable learned model predictions in the classify API by setting the environment variable:

```bash
USE_LEARNED_MODEL=true npm run dev
```

Or add to `.env.local`:
```
USE_LEARNED_MODEL=true
```

### Required Artifact

The learned model requires the model artifact to be generated:

```bash
python ml/train_thresholds.py
```

This creates `ml/artifacts/model_thresholds_v1.json` which contains:
- Coefficients and intercepts for each threshold (50, 60, 70, 80, 90)
- Calibration parameters (Platt scaling)
- Feature names in the correct order

### API Response

When `USE_LEARNED_MODEL=true` and the artifact is present, the `/api/classify` response includes a `learnedPrediction` section:

```json
{
  "patterns": [...],
  "scoreRange": {...},
  "topDrivers": [...],
  "counterfactuals": [...],
  "learnedPrediction": {
    "enabled": true,
    "available": true,
    "thresholds": {
      "50": 0.91,
      "60": 0.85,
      "70": 0.78,
      "80": 0.65,
      "90": 0.42
    },
    "band": {
      "low": 70,
      "high": 90,
      "pointEstimate": 80
    },
    "pointEstimate": 80
  },
  "runId": "..."
}
```

**When artifact is missing or schema mismatch:**
```json
{
  "patterns": [...],
  "scoreRange": {...},
  "learnedPrediction": {
    "enabled": true,
    "available": false,
    "reason": "Missing model artifact. Run python ml/train_thresholds.py",
    "thresholds": {},
    "band": { "low": 0, "high": 0 }
  },
  "runId": "..."
}
```

**When flag is disabled (default):**
- No `learnedPrediction` field
- App behaves exactly as before Module 5
- Heuristic predictions remain available

### Features

The learned model uses the same leakage-safe feature extraction as Module 1:
- Genre flags (one-hot encoded)
- IP type flags
- Franchise signals (entry number buckets, sequel flags)
- Budget tier, release type/season
- Awards play, festival premiere
- Pattern trigger flags (boolean, structured fields only)

**No text features, no dossier-based features, no hindsight fields.**

### Implementation Details

- **Inference:** Pure TypeScript implementation (no Python runtime calls)
- **Monotonicity:** Enforced post-prediction (P(>=90) <= P(>=80) <= ... <= P(>=50))
- **Calibration:** Platt scaling (sigmoid calibration) applied if present in artifact
- **Band Prediction:** Derived from threshold probabilities using uncertainty-weighted method

### Integration with Reasoning

If both `USE_LEARNED_MODEL=true` and `USE_LEARNED_REASONING=true`:
- Reasoning uses the same feature vector as learned predictions
- Reasoning threshold is selected based on learned threshold probabilities (highest prob >= 0.5, or default 80)
- Ensures consistency between predictions and explanations

### Testing

Run the smoke test to verify learned model integration:

```bash
# With flag enabled
USE_LEARNED_MODEL=true npx tsx ml/smoke_test_app_learned_model.ts

# With flag disabled (should not include learnedPrediction)
npx tsx ml/smoke_test_app_learned_model.ts
```

The smoke test validates:
- `learnedPrediction` absent when flag is off
- `learnedPrediction.enabled=true` when flag is on
- `learnedPrediction.available=false` when artifact missing
- `learnedPrediction.available=true` when artifact present
- Threshold probabilities are monotonic after processing
- Band prediction is valid (0-100 range, low <= high)

### Troubleshooting

**Issue: `learnedPrediction.available=false` with reason "Missing model artifact"**
- Solution: Run `python ml/train_thresholds.py` to generate the artifact

**Issue: `learnedPrediction.available=false` with reason "Feature schema mismatch"**
- Solution: Regenerate the artifact with `python ml/train_thresholds.py` after ensuring dataset is up to date

**Issue: Threshold probabilities not monotonic**
- This should be automatically corrected by the `enforceMonotonicity` function
- If you see violations in logs, check that the artifact was generated correctly

## Module 6: UI Integration for Learned Predictions + Reasoning

The UI integration displays learned model predictions and reasoning explanations in the `/classify` page, with graceful degradation when artifacts are missing.

### Features

- **Learned Model Panel**: Displays threshold probabilities, predicted band, and confidence indicator
- **Reasoning Panel**: Shows human-readable explanations with top positive/negative drivers
- **Compare View**: Toggle between heuristic-only, learned-only, and compare modes
- **Graceful Degradation**: Clear warnings when artifacts are missing, no crashes
- **Feature Flagged**: UI changes only appear when flags are enabled

### Usage

1. **Enable learned model in UI:**
   ```bash
   USE_LEARNED_MODEL=true npm run dev
   ```

2. **Enable reasoning in UI:**
   ```bash
   USE_LEARNED_REASONING=true npm run dev
   ```

3. **Enable both:**
   ```bash
   USE_LEARNED_MODEL=true USE_LEARNED_REASONING=true npm run dev
   ```

4. Navigate to `/classify` and analyze a movie to see the learned predictions and reasoning.

### UI Components

#### Learned Model Panel

When `USE_LEARNED_MODEL=true` and artifact is available:
- **Predicted Band**: Low-high range with point estimate
- **Threshold Probabilities Table**: Shows P(RT >= 50/60/70/80/90) with visual bars
- **Confidence Indicator**: High/Medium/Low based on entropy
- **Primary Band**: Highlights the threshold with highest implied probability

When artifact is missing:
- Shows a yellow warning banner with remediation message
- Heuristic predictions remain available

#### Reasoning Panel

When `USE_LEARNED_REASONING=true` and artifact is available:
- **Summary Text**: Human-readable explanation
- **Positive Drivers**: Top features that increase probability
- **Negative Drivers**: Top features that decrease probability
- **Threshold Info**: Shows which threshold was explained and its probability

When artifact is missing:
- Shows a yellow info banner with remediation message

#### Compare View Toggle

When learned model is available, a toggle appears allowing you to:
- **Heuristic Only**: Show only the original pattern-based predictions
- **Learned Only**: Show only the learned model predictions
- **Compare**: Show both side-by-side (default when learned model is available)

### Module 6 UI Verification Checklist

Use this checklist to verify the UI integration is working correctly:

#### 1. Flags OFF (Default Behavior)
- [ ] Navigate to `/classify` without setting any flags
- [ ] Fill in movie fields and click "Analyze"
- [ ] Verify: Only heuristic prediction panel is shown
- [ ] Verify: No "Learned Model" panel appears
- [ ] Verify: No "Why This Prediction" panel appears
- [ ] Verify: No view mode toggle appears
- [ ] **Result**: UI looks and behaves exactly as before Module 6

#### 2. Learned Model Flag ON (Artifact Present)
- [ ] Set `USE_LEARNED_MODEL=true` and start dev server
- [ ] Ensure `ml/artifacts/model_thresholds_v1.json` exists
- [ ] Navigate to `/classify` and analyze a movie
- [ ] Verify: "Learned Model (Kalshi)" panel appears
- [ ] Verify: Predicted band (low-high) is displayed
- [ ] Verify: Threshold probabilities table shows all thresholds (50, 60, 70, 80, 90)
- [ ] Verify: Confidence indicator shows (High/Medium/Low)
- [ ] Verify: View mode toggle appears with 3 options
- [ ] Verify: "Compare" mode shows both heuristic and learned predictions
- [ ] Verify: "Learned Only" mode shows only learned predictions
- [ ] Verify: "Heuristic Only" mode shows only heuristic predictions
- [ ] **Result**: Learned model panel displays correctly with all features

#### 3. Learned Model Flag ON (Artifact Missing)
- [ ] Set `USE_LEARNED_MODEL=true` and start dev server
- [ ] Temporarily rename or delete `ml/artifacts/model_thresholds_v1.json`
- [ ] Navigate to `/classify` and analyze a movie
- [ ] Verify: Yellow warning banner appears in learned model panel
- [ ] Verify: Warning message explains artifact is missing
- [ ] Verify: Heuristic prediction panel still displays normally
- [ ] Verify: No crashes or errors in console
- [ ] **Result**: Graceful degradation with clear warning, no breakage

#### 4. Reasoning Flag ON (Artifact Present)
- [ ] Set `USE_LEARNED_REASONING=true` and start dev server
- [ ] Ensure `ml/artifacts/model_thresholds_v1.json` exists
- [ ] Navigate to `/classify` and analyze a movie
- [ ] Verify: "Why This Prediction" panel appears
- [ ] Verify: Summary text is displayed
- [ ] Verify: Positive drivers list is shown (if any)
- [ ] Verify: Negative drivers list is shown (if any)
- [ ] Verify: Threshold and probability info is displayed
- [ ] **Result**: Reasoning panel displays correctly with explanations

#### 5. Reasoning Flag ON (Artifact Missing)
- [ ] Set `USE_LEARNED_REASONING=true` and start dev server
- [ ] Temporarily rename or delete `ml/artifacts/model_thresholds_v1.json`
- [ ] Navigate to `/classify` and analyze a movie
- [ ] Verify: Yellow info banner appears in reasoning panel
- [ ] Verify: Info message explains artifact is missing
- [ ] Verify: Heuristic prediction panel still displays normally
- [ ] Verify: No crashes or errors in console
- [ ] **Result**: Graceful degradation with clear info message

#### 6. Both Flags ON (Artifact Present)
- [ ] Set both `USE_LEARNED_MODEL=true` and `USE_LEARNED_REASONING=true`
- [ ] Ensure `ml/artifacts/model_thresholds_v1.json` exists
- [ ] Navigate to `/classify` and analyze a movie
- [ ] Verify: Both learned model panel and reasoning panel appear
- [ ] Verify: Reasoning uses the same threshold as learned model (when available)
- [ ] Verify: View mode toggle works correctly
- [ ] Verify: All panels display correctly together
- [ ] **Result**: Both features work together harmoniously

#### 7. Dev Mode Indicator
- [ ] In development mode (`npm run dev`), analyze a movie
- [ ] Verify: Small feature flag status indicators appear in top-right (if flags are enabled)
- [ ] Verify: Green dot = available, Yellow dot = unavailable
- [ ] **Result**: Dev mode shows flag status for debugging

#### 8. Responsive Design
- [ ] Test on different screen sizes (mobile, tablet, desktop)
- [ ] Verify: All panels are readable and properly formatted
- [ ] Verify: Tables are scrollable on small screens
- [ ] Verify: Toggle buttons are accessible
- [ ] **Result**: UI is responsive and usable on all devices

### Troubleshooting

**Issue: Learned model panel not appearing**
- Check that `USE_LEARNED_MODEL=true` is set
- Verify artifact exists: `ls ml/artifacts/model_thresholds_v1.json`
- Check browser console for errors
- Verify API response includes `learnedPrediction` field

**Issue: Reasoning panel not appearing**
- Check that `USE_LEARNED_REASONING=true` is set
- Verify artifact exists: `ls ml/artifacts/model_thresholds_v1.json`
- Check browser console for errors
- Verify API response includes `reasoningStatus` and `reasoning` fields

**Issue: View mode toggle not appearing**
- Ensure learned model is enabled AND available
- Check that `learnedPrediction.available === true` in API response
- Verify artifact is present and valid

**Issue: UI looks broken or panels overlap**
- Clear browser cache and hard refresh (Ctrl+Shift+R or Cmd+Shift+R)
- Check browser console for CSS errors
- Verify Tailwind CSS is properly configured

