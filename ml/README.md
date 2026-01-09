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

