# Implementation Summary - Rotten Tomatoes Tomatometer Predictor

## Overview

Complete rewrite from trainer game to data-driven Rotten Tomatoes Tomatometer band predictor. Built with Next.js 14, Prisma (SQLite), and Python ML pipeline.

## New Schema (Prisma)

### Core Models

1. **Movie** - Core movie fields with pre-release data
   - Fields: title, releaseDate, studio, distributionType, genres, ipType, franchiseId, sequelNumber, festivalPremiere, awardsPlaySignals, rating, runtime, status
   - Status enum: HISTORICAL | UPCOMING | RELEASED_LABELED

2. **Dossier** - Raw text and metadata for movies
   - Fields: movieId, capturedAt, rawText, sourceNotes, extractedTagsVersion, createdBy

3. **Tag** - Pattern library dictionary
   - Fields: key, name, description, category, valueType (BOOL | ENUM | INT | FLOAT)

4. **MovieTag** - Junction table for tags on movies
   - Fields: movieId, tagId, value, provenance (MANUAL | RULE | LLM)

5. **Outcome** - Tomatometer score snapshots
   - Fields: movieId, tomatometer (0-100), snapshotDate, isFinal

6. **ModelRun** - Tracks training runs and artifacts
   - Fields: createdAt, datasetSize, featureVersion, artifactPaths (JSON), metricsJson (JSON), isActive

## New Pages (App Router)

1. **/movies** - List movies with filters
2. **/movies/new** - Create upcoming movie
3. **/movies/[id]** - Movie detail with prediction
4. **/outcomes** - Add/update tomatometer outcomes
5. **/model** - Model runs list and activation

## API Routes

### Movies
- `GET /api/movies` - List movies (with filters)
- `POST /api/movies` - Create movie
- `GET /api/movies/[id]` - Get movie by ID
- `POST /api/movies/[id]/dossier` - Add dossier
- `POST /api/movies/[id]/tags` - Add/update tags
- `POST /api/movies/[id]/outcome` - Add outcome

### Prediction
- `POST /api/predict` - Run inference for movie
  - Returns: thresholds, band_probs, top_drivers

### Model
- `GET /api/model/active` - Get active model run
- `GET /api/model/runs` - List all model runs
- `POST /api/model/runs` - Activate model run

## ML Pipeline

### Dataset Builder (`ml/build_dataset_v2.ts`)
- Reads historical movies from DB (status: HISTORICAL or RELEASED_LABELED with final outcomes)
- Constructs deterministic feature matrix:
  - Structured categoricals (one-hot encoded): genres, IP types, studios, distribution types, festivals
  - Franchise signals: franchise_present, is_sequel, entry buckets
  - Tags from MovieTag table
- Output: `ml/artifacts/dataset_v2.json`

### Trainer (`ml/train_v2.py`)
- Trains threshold logistic regressions for >=60, >=70, >=80, >=90
- Uses Platt scaling (sigmoid calibration) for probability calibration
- Outputs JSON-safe artifact: `ml/artifacts/model_v2.json`
- Creates ModelRun entry via script: `scripts/create_model_run.ts`

### Inference (`lib/inference.ts`)
- TypeScript inference library (no Python dependency at runtime)
- Loads active ModelRun artifact from DB
- Encodes movie into feature vector (same as dataset builder)
- Computes threshold probabilities using logistic regression
- Applies calibration (Platt scaling)
- Computes band probabilities from threshold probabilities
- Computes feature contributions for interpretability (top drivers)

## Key Features

### Interpretability ("Reasoning")
- Feature contributions computed from linear model coefficients
- Top positive/negative drivers identified
- Human-readable labels for features (genre, IP type, tags, etc.)
- Output includes:
  - Threshold probabilities: {60: p, 70: p, 80: p, 90: p}
  - Band probabilities: {<60, 60-69, 70-79, 80-89, >=90}
  - Top drivers: [{label, direction, contribution, feature_key}]

### Leakage Safety
- Only pre-release knowable variables used
- Dossier tags captured before release
- No post-release information (RT scores, reception summaries, etc.)
- Deterministic feature ordering

### Deterministic & Reproducible
- Stable feature ordering (sorted feature names)
- Versioned model artifacts (v2)
- Reproducible training (fixed random seed)
- Atomic artifact writes (tmp then rename)

## File Changes

### New Files
- `prisma/schema.prisma` - New schema (rewritten)
- `prisma/seed_v2.ts` - New seed script
- `ml/build_dataset_v2.ts` - TypeScript dataset builder
- `ml/train_v2.py` - Python trainer
- `lib/inference.ts` - TypeScript inference library
- `app/api/movies/route.ts` - Movies list/create API
- `app/api/movies/[id]/route.ts` - Movie detail API
- `app/api/movies/[id]/dossier/route.ts` - Dossier API
- `app/api/movies/[id]/tags/route.ts` - Tags API
- `app/api/movies/[id]/outcome/route.ts` - Outcome API
- `app/api/predict/route.ts` - Prediction API
- `app/api/model/active/route.ts` - Active model API
- `app/api/model/runs/route.ts` - Model runs API
- `app/movies/page.tsx` - Movies list page
- `app/movies/new/page.tsx` - New movie page
- `app/movies/[id]/page.tsx` - Movie detail page
- `app/outcomes/page.tsx` - Outcomes page
- `app/model/page.tsx` - Model page
- `scripts/create_model_run.ts` - Create ModelRun entry script
- `VERIFICATION.md` - Verification commands
- `IMPLEMENTATION_SUMMARY.md` - This file

### Modified Files
- `package.json` - Added new scripts (db:seed, ml:build-dataset, ml:train, ml:create-run)

### Removed/Ignored Files (Old Code)
- Old trainer game endpoints (still exist but not used):
  - `/api/movie/next`
  - `/api/attempt`
  - `/api/history`
  - `/api/classify`
- Old pages (still exist but not default):
  - `/` (home page - old trainer game)
  - `/classify`
  - `/history`
  - `/stats`
  - `/patterns`

## Migration Path

1. **Database Migration**: Run `npm run db:migrate` to apply new schema
2. **Seed Data**: Run `npm run db:seed` to seed sample data
3. **Build Dataset**: Run `npm run ml:build-dataset`
4. **Train Model**: Run `npm run ml:train`
5. **Create Model Run**: Run `npm run ml:create-run`
6. **Activate Model**: Use `/model` page or API to activate model run
7. **Start Dev Server**: Run `npm run dev` and navigate to `/movies`

## Verification

See `VERIFICATION.md` for exact PowerShell commands to:
1. Migrate + seed minimal sample data
2. Build dataset
3. Train model
4. Set active model run
5. Start dev server and verify all pages and prediction work

## Notes

- MVP-simple implementation
- Windows compatible (all paths use path.join/process.cwd())
- No SHAP/LIME - uses linear model coefficients for interpretability
- No GitHub required - all testing done locally
- Python only for offline training; TypeScript inference at runtime
- Deterministic feature ordering for reproducibility

