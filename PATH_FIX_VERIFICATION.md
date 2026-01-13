# Path Fix Verification

## Changes Made

### 1. Python Training Script (`ml/train_thresholds.py`)
- **Before:** Used `Path(__file__).parent / "artifacts"` (would be `ml/artifacts/` relative to `ml/` directory)
- **After:** Uses `Path(__file__).parent.parent` to get repo root, then `REPO_ROOT / "ml" / "artifacts"`
- **Result:** Always writes to `repoRoot/ml/artifacts/model_thresholds_v1.json` regardless of working directory

### 2. Node.js Learned Model Loader (`lib/learnedModel.ts`)
- **Before:** Used `process.cwd() + path.join('ml', 'artifacts', ...)`
- **After:** Same, but added dev-only logging of resolved path
- **Result:** Reads from `process.cwd()/ml/artifacts/model_thresholds_v1.json`

### 3. Node.js Reasoning Loader (`lib/reasoning.ts`)
- **Before:** Used `process.cwd() + path.join('ml', 'artifacts', ...)`
- **After:** Same, but added dev-only logging of resolved path
- **Result:** Reads from `process.cwd()/ml/artifacts/model_thresholds_v1.json`

### 4. Debug Endpoint (`app/api/debug/artifacts/route.ts`)
- **New:** Returns process.cwd(), expected paths, and fs.existsSync results
- **Result:** Can verify paths match between Python and Node.js

## Verification Commands

### Step 1: Check Debug Endpoint (Before Training)

**Command:**
```powershell
# Start dev server first
$env:USE_LEARNED_MODEL="true"
$env:USE_LEARNED_REASONING="true"
npm run dev
```

**In another terminal:**
```powershell
Invoke-RestMethod -Uri "http://localhost:3000/api/debug/artifacts" | ConvertTo-Json -Depth 10
```

**Expected Output (before training):**
```json
{
  "process_cwd": "C:\\Users\\baker\\Downloads\\App-2-",
  "artifacts_dir": "C:\\Users\\baker\\Downloads\\App-2-\\ml\\artifacts",
  "artifacts_dir_exists": true,
  "artifacts_dir_contents": [
    "dataset_v1.json"
  ],
  "expected_paths": {
    "model_thresholds": {
      "path": "C:\\Users\\baker\\Downloads\\App-2-\\ml\\artifacts\\model_thresholds_v1.json",
      "exists": false,
      "absolute": "C:\\Users\\baker\\Downloads\\App-2-\\ml\\artifacts\\model_thresholds_v1.json"
    },
    "weights_report": {
      "path": "C:\\Users\\baker\\Downloads\\App-2-\\ml\\artifacts\\weights_report_v1.json",
      "exists": false,
      "absolute": "C:\\Users\\baker\\Downloads\\App-2-\\ml\\artifacts\\weights_report_v1.json"
    },
    "dataset": {
      "path": "C:\\Users\\baker\\Downloads\\App-2-\\ml\\artifacts\\dataset_v1.json",
      "exists": true,
      "absolute": "C:\\Users\\baker\\Downloads\\App-2-\\ml\\artifacts\\dataset_v1.json"
    }
  }
}
```

### Step 2: Train Models

**Command:**
```powershell
python ml/train_thresholds.py
```

**Expected Output:**
```
============================================================
Module 2: Train Threshold Models
============================================================
Repo root: C:\Users\baker\Downloads\App-2-
Artifacts directory: C:\Users\baker\Downloads\App-2-\ml\artifacts
Output path: C:\Users\baker\Downloads\App-2-\ml\artifacts\model_thresholds_v1.json

Loading dataset from C:\Users\baker\Downloads\App-2-\ml\artifacts\dataset_v1.json...
  Absolute path: C:\Users\baker\Downloads\App-2-\ml\artifacts\dataset_v1.json
Loaded 125 movies from dataset
✅ Dataset size looks good (125 movies)
...
✅ Model artifact saved to: C:\Users\baker\Downloads\App-2-\ml\artifacts\model_thresholds_v1.json
   Relative path: ml\artifacts\model_thresholds_v1.json
   File size: [X] KB
✅ Weights report saved to: C:\Users\baker\Downloads\App-2-\ml\artifacts\weights_report_v1.json
   Relative path: ml\artifacts\weights_report_v1.json
   File size: [X] KB
✅ Both artifacts verified:
   - model_thresholds_v1.json
   - weights_report_v1.json
```

**Key Points:**
- Repo root should match `process.cwd()` from debug endpoint
- Artifacts directory should be `repoRoot/ml/artifacts`
- Output path should be `repoRoot/ml/artifacts/model_thresholds_v1.json`

### Step 3: Verify Artifacts Exist

**Command:**
```powershell
Test-Path .\ml\artifacts\model_thresholds_v1.json
Test-Path .\ml\artifacts\weights_report_v1.json
```

**Expected:** Both return `True`

### Step 4: Check Debug Endpoint (After Training)

**Command:**
```powershell
Invoke-RestMethod -Uri "http://localhost:3000/api/debug/artifacts" | ConvertTo-Json -Depth 10
```

**Expected Output (after training):**
```json
{
  "process_cwd": "C:\\Users\\baker\\Downloads\\App-2-",
  "artifacts_dir": "C:\\Users\\baker\\Downloads\\App-2-\\ml\\artifacts",
  "artifacts_dir_exists": true,
  "artifacts_dir_contents": [
    "dataset_v1.json",
    "model_thresholds_v1.json",
    "weights_report_v1.json"
  ],
  "expected_paths": {
    "model_thresholds": {
      "path": "C:\\Users\\baker\\Downloads\\App-2-\\ml\\artifacts\\model_thresholds_v1.json",
      "exists": true,
      "absolute": "C:\\Users\\baker\\Downloads\\App-2-\\ml\\artifacts\\model_thresholds_v1.json"
    },
    "weights_report": {
      "path": "C:\\Users\\baker\\Downloads\\App-2-\\ml\\artifacts\\weights_report_v1.json",
      "exists": true,
      "absolute": "C:\\Users\\baker\\Downloads\\App-2-\\ml\\artifacts\\weights_report_v1.json"
    },
    "dataset": {
      "path": "C:\\Users\\baker\\Downloads\\App-2-\\ml\\artifacts\\dataset_v1.json",
      "exists": true,
      "absolute": "C:\\Users\\baker\\Downloads\\App-2-\\ml\\artifacts\\dataset_v1.json"
    }
  }
}
```

**Key Verification:**
- `process_cwd` from debug endpoint should match `Repo root` from Python training
- `expected_paths.model_thresholds.absolute` should match `Output path` from Python training
- `expected_paths.model_thresholds.exists` should be `true`

### Step 5: Test API Endpoint

**Command:**
```powershell
$body = @{
    structured_fields = @{
        genres = @("Animation", "Family")
        ip_type = "Original"
        studio = "Disney"
    }
} | ConvertTo-Json

$response = Invoke-RestMethod -Uri "http://localhost:3000/api/classify" -Method POST -Body $body -ContentType "application/json"
$response.learnedPrediction
```

**Expected Response:**
```json
{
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
  }
}
```

**Server Logs Should Show:**
```
[Learned Model] Resolved artifact path: C:\Users\baker\Downloads\App-2-\ml\artifacts\model_thresholds_v1.json
[Learned Model] Loaded artifact: 92 features, 5 thresholds
[Reasoning] Resolved artifact path: C:\Users\baker\Downloads\App-2-\ml\artifacts\model_thresholds_v1.json
[Reasoning] Loaded artifact: 92 features, 5 thresholds
```

**Should NOT show:**
- "Model artifact not found"
- "Learned model unavailable"

### Step 6: Test UI

**Steps:**
1. Open: `http://localhost:3000/classify`
2. Fill in movie fields
3. Click "Analyze"

**Expected:**
- ✅ "Learned Model (Kalshi)" panel appears (not warning banner)
- ✅ Threshold probabilities table shows
- ✅ "Why This Prediction" panel appears

## Troubleshooting

**If paths don't match:**
1. Compare `process_cwd` from debug endpoint with `Repo root` from Python
2. They should be identical
3. If different, check where you're running commands from

**If artifacts exist but API says "not found":**
1. Check server logs for resolved path
2. Compare with debug endpoint `expected_paths.model_thresholds.absolute`
3. They should match exactly

**If Python writes to different location:**
1. Check Python output shows correct `Repo root` and `Output path`
2. Verify `Path(__file__).parent.parent` resolves correctly
3. `__file__` should be `ml/train_thresholds.py`, so parent.parent is repo root

