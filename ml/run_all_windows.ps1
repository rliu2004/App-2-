# End-to-End Setup Script for Windows PowerShell
# Runs: DB migration, seed, dataset build, model training, and starts dev server

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "End-to-End Setup: Learned Model + Reasoning" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Step 1: Stop dev server instruction
Write-Host "Step 1: Stop dev server (if running)" -ForegroundColor Yellow
Write-Host "  -> Press Ctrl+C in the terminal where dev server is running" -ForegroundColor Gray
Write-Host "  -> Or close that terminal window" -ForegroundColor Gray
Write-Host ""
$continue = Read-Host "Press Enter to continue (or Ctrl+C to stop and manually stop dev server)"
Write-Host ""

# Step 2: Clean database
Write-Host "Step 2: Cleaning database..." -ForegroundColor Yellow
$dbPath = "prisma\dev.db"
$dbJournalPath = "prisma\dev.db-journal"
if (Test-Path $dbPath) {
    Remove-Item -Path $dbPath -Force
    Write-Host "  -> Removed $dbPath" -ForegroundColor Green
}
if (Test-Path $dbJournalPath) {
    Remove-Item -Path $dbJournalPath -Force
    Write-Host "  -> Removed $dbJournalPath" -ForegroundColor Green
}
Write-Host ""

# Step 3: Run migrations
Write-Host "Step 3: Running database migrations..." -ForegroundColor Yellow
npm run db:migrate
if ($LASTEXITCODE -ne 0) {
    Write-Host "  -> ERROR: Migration failed!" -ForegroundColor Red
    exit 1
}
Write-Host "  -> Migrations complete" -ForegroundColor Green
Write-Host ""

# Step 4: Seed database
Write-Host "Step 4: Seeding database with movies..." -ForegroundColor Yellow
npm run db:seed
if ($LASTEXITCODE -ne 0) {
    Write-Host "  -> ERROR: Seeding failed!" -ForegroundColor Red
    exit 1
}
Write-Host "  -> Seeding complete" -ForegroundColor Green
Write-Host ""

# Step 5: Build dataset
Write-Host "Step 5: Building dataset artifact..." -ForegroundColor Yellow
npx tsx ml/build_dataset.ts
if ($LASTEXITCODE -ne 0) {
    Write-Host "  -> ERROR: Dataset build failed!" -ForegroundColor Red
    exit 1
}
Write-Host "  -> Dataset build complete" -ForegroundColor Green
Write-Host ""

# Verify dataset exists
$datasetPath = "ml\artifacts\dataset_v1.json"
if (-not (Test-Path $datasetPath)) {
    Write-Host "  -> ERROR: Dataset artifact not found at $datasetPath" -ForegroundColor Red
    exit 1
}
Write-Host "  -> Dataset artifact verified: $datasetPath" -ForegroundColor Green
Write-Host ""

# Step 6: Train models
Write-Host "Step 6: Training threshold models..." -ForegroundColor Yellow
python ml/train_thresholds.py
if ($LASTEXITCODE -ne 0) {
    Write-Host "  -> ERROR: Model training failed!" -ForegroundColor Red
    Write-Host "  -> Check the error output above" -ForegroundColor Red
    exit 1
}
Write-Host "  -> Model training complete" -ForegroundColor Green
Write-Host ""

# Verify artifacts exist
$modelPath = "ml\artifacts\model_thresholds_v1.json"
$weightsPath = "ml\artifacts\weights_report_v1.json"
$allArtifactsExist = $true

if (-not (Test-Path $modelPath)) {
    Write-Host "  -> ERROR: Model artifact not found at $modelPath" -ForegroundColor Red
    $allArtifactsExist = $false
} else {
    Write-Host "  -> Model artifact verified: $modelPath" -ForegroundColor Green
}

if (-not (Test-Path $weightsPath)) {
    Write-Host "  -> ERROR: Weights report not found at $weightsPath" -ForegroundColor Red
    $allArtifactsExist = $false
} else {
    Write-Host "  -> Weights report verified: $weightsPath" -ForegroundColor Green
}

if (-not $allArtifactsExist) {
    Write-Host "  -> ERROR: Not all artifacts were created!" -ForegroundColor Red
    exit 1
}
Write-Host ""

# Step 7: Optional - Test reasoning
Write-Host "Step 7: Testing reasoning (optional)..." -ForegroundColor Yellow
if (Test-Path "ml\test_reasoning.py") {
    python ml/test_reasoning.py
    Write-Host "  -> Reasoning test complete" -ForegroundColor Green
} else {
    Write-Host "  -> Skipping reasoning test (file not found)" -ForegroundColor Gray
}
Write-Host ""

# Step 8: Set environment variables and start dev server
Write-Host "Step 8: Starting dev server with learned model + reasoning enabled..." -ForegroundColor Yellow
Write-Host ""
Write-Host "Setting environment variables:" -ForegroundColor Cyan
$env:USE_LEARNED_MODEL = "true"
$env:USE_LEARNED_REASONING = "true"
Write-Host "  -> USE_LEARNED_MODEL=true" -ForegroundColor Green
Write-Host "  -> USE_LEARNED_REASONING=true" -ForegroundColor Green
Write-Host ""

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Starting Next.js dev server..." -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Once the server starts, open:" -ForegroundColor Yellow
Write-Host "  http://localhost:3000/classify" -ForegroundColor Green
Write-Host ""
Write-Host "You should see:" -ForegroundColor Yellow
Write-Host "  - 'Learned Model (Kalshi)' panel with threshold probabilities" -ForegroundColor White
Write-Host "  - 'Why This Prediction' panel with reasoning" -ForegroundColor White
Write-Host "  - View mode toggle (Heuristic Only / Learned Only / Compare)" -ForegroundColor White
Write-Host ""
Write-Host "Press Ctrl+C to stop the server" -ForegroundColor Gray
Write-Host ""

# Start dev server
npm run dev

