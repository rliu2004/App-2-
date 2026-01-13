# Verification Steps - Rotten Tomatoes Tomatometer Predictor

This document provides exact PowerShell commands to verify the complete system.

## Prerequisites

Ensure you have:
- Node.js (v18+)
- Python (3.8+)
- pip with scikit-learn installed: `pip install scikit-learn numpy`

## Step 1: Install Dependencies

```powershell
# Install Node dependencies
npm install

# Install Python dependencies (if not already installed)
pip install scikit-learn numpy
```

## Step 2: Database Setup

```powershell
# Generate Prisma client
npm run db:generate

# Create migration (if schema changed)
npm run db:migrate

# Seed database with sample data
npm run db:seed
```

Expected output:
- Seeded 6 tags
- Seeded 10 historical movies with outcomes
- Seeded 2 upcoming movies

## Step 3: Build Dataset

```powershell
# Build dataset from historical movies
npm run ml:build-dataset
```

Expected output:
- Dataset written to: ml/artifacts/dataset_v2.json
- Dataset size: 10 movies (or more if you have more historical data)
- Features per row: [number]
- Tomatometer range: [min] - [max]

## Step 4: Train Model

```powershell
# Train threshold models
npm run ml:train
```

Expected output:
- Loading dataset...
- Training threshold models for thresholds: 60, 70, 80, 90
- Model artifact saved to: ml/artifacts/model_v2.json
- Training Summary with metrics

Note: If you get an error about insufficient data (less than 10 movies), the model may still train but with warnings.

## Step 5: Create Model Run Entry

```powershell
# Create ModelRun entry in database
npm run ml:create-run
```

Expected output:
- Model run created: [id]
- Dataset size: [number]
- Feature version: v2
- Instructions to activate

## Step 6: Activate Model Run

You can activate the model run in two ways:

### Option A: Via API (using PowerShell)

```powershell
# First, get the model run ID from the previous step output
# Then activate it:
$body = @{
    modelRunId = "PASTE_MODEL_RUN_ID_HERE"
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:3000/api/model/runs" -Method POST -Body $body -ContentType "application/json"
```

### Option B: Via UI (after starting dev server)

1. Start dev server (see Step 7)
2. Navigate to http://localhost:3000/model
3. Click "Activate" button on the model run

## Step 7: Start Dev Server

```powershell
# Start Next.js dev server
npm run dev
```

Expected output:
- Server running on http://localhost:3000

## Step 8: Verify Pages

### 8.1: Movies List Page

```powershell
# Open in browser
Start-Process "http://localhost:3000/movies"
```

Expected:
- List of movies (10+ historical, 2 upcoming)
- Filter dropdown works
- "New Movie" button present

### 8.2: Create New Movie

```powershell
# Open in browser
Start-Process "http://localhost:3000/movies/new"
```

Expected:
- Form to create new movie
- All fields present (title, release date, studio, genres, etc.)
- Can submit and create movie

### 8.3: Movie Detail Page with Prediction

```powershell
# Get an upcoming movie ID first (from /movies page or database)
# Then open in browser (replace MOVIE_ID with actual ID)
Start-Process "http://localhost:3000/movies/MOVIE_ID"
```

Expected:
- Movie details displayed
- "Run Prediction" button present (for upcoming movies)
- After clicking "Run Prediction":
  - Threshold probabilities displayed (60, 70, 80, 90)
  - Band probabilities displayed (<60, 60-69, 70-79, 80-89, >=90)
  - Top drivers displayed with contributions

### 8.4: Outcomes Page

```powershell
# Open in browser
Start-Process "http://localhost:3000/outcomes?movieId=MOVIE_ID"
```

Expected:
- Form to add outcome
- Can enter tomatometer (0-100)
- Can mark as final
- Can submit and create outcome

### 8.5: Model Page

```powershell
# Open in browser
Start-Process "http://localhost:3000/model"
```

Expected:
- List of model runs
- Active model highlighted (if any)
- "Activate" button for inactive runs
- Training instructions displayed

## Step 9: Test API Endpoints

```powershell
# Get movies list
Invoke-RestMethod -Uri "http://localhost:3000/api/movies" -Method GET

# Get specific movie (replace MOVIE_ID)
Invoke-RestMethod -Uri "http://localhost:3000/api/movies/MOVIE_ID" -Method GET

# Get active model
Invoke-RestMethod -Uri "http://localhost:3000/api/model/active" -Method GET

# Run prediction (replace MOVIE_ID with upcoming movie ID)
$body = @{
    movieId = "MOVIE_ID"
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:3000/api/predict" -Method POST -Body $body -ContentType "application/json"
```

Expected:
- All endpoints return valid JSON
- Prediction endpoint returns:
  - `thresholds`: {60: number, 70: number, 80: number, 90: number}
  - `band_probs`: {<60: number, 60-69: number, 70-79: number, 80-89: number, >=90: number}
  - `top_drivers`: array of drivers with label, direction, contribution, feature_key

## Troubleshooting

### Issue: "Model artifact not found"

**Solution:** Ensure you've run `npm run ml:train` and the artifact exists at `ml/artifacts/model_v2.json`

### Issue: "No active model found"

**Solution:** Create a model run entry with `npm run ml:create-run` and activate it via `/model` page or API

### Issue: "Dataset not found"

**Solution:** Run `npm run ml:build-dataset` first

### Issue: "No historical movies with outcomes found"

**Solution:** Run `npm run db:seed` to seed sample data

### Issue: Prisma client errors

**Solution:** Run `npm run db:generate` to regenerate Prisma client

### Issue: Python import errors

**Solution:** Install dependencies: `pip install scikit-learn numpy`

## Verification Checklist

- [ ] Database seeded with historical and upcoming movies
- [ ] Dataset built successfully
- [ ] Model trained successfully
- [ ] Model run created in database
- [ ] Model run activated
- [ ] Dev server starts without errors
- [ ] /movies page loads and displays movies
- [ ] /movies/new page works and can create movies
- [ ] /movies/[id] page loads and displays movie details
- [ ] Prediction runs successfully on upcoming movie
- [ ] Prediction results include thresholds, band_probs, and top_drivers
- [ ] /outcomes page works and can add outcomes
- [ ] /model page loads and displays model runs

## Quick Verification Script

Save this as `verify.ps1` and run it:

```powershell
# Quick verification script
Write-Host "Verifying system..." -ForegroundColor Green

# Check dependencies
Write-Host "`n1. Checking dependencies..." -ForegroundColor Yellow
npm --version
python --version

# Check database
Write-Host "`n2. Generating Prisma client..." -ForegroundColor Yellow
npm run db:generate

# Build dataset
Write-Host "`n3. Building dataset..." -ForegroundColor Yellow
npm run ml:build-dataset

# Train model (may take a moment)
Write-Host "`n4. Training model..." -ForegroundColor Yellow
npm run ml:train

# Create model run
Write-Host "`n5. Creating model run..." -ForegroundColor Yellow
npm run ml:create-run

Write-Host "`n✅ Verification complete! Start dev server with: npm run dev" -ForegroundColor Green
```
