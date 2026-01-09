"""
Module 2: Train leakage-safe threshold models (Kalshi-style)

Trains binary classifiers for RT score thresholds using regularized logistic regression.
Replaces arbitrary pattern magnitudes with learned weights.

Output: ml/artifacts/model_thresholds_v1.json
"""

import json
import numpy as np
from pathlib import Path
from datetime import datetime
from typing import Dict, List, Tuple, Any
from collections import defaultdict

try:
    from sklearn.linear_model import LogisticRegression
    from sklearn.calibration import CalibratedClassifierCV, calibration_curve
    from sklearn.model_selection import StratifiedKFold, cross_val_score
    from sklearn.metrics import (
        accuracy_score,
        precision_score,
        recall_score,
        roc_auc_score,
        brier_score_loss,
        roc_curve,
    )
    SKLEARN_AVAILABLE = True
except ImportError:
    SKLEARN_AVAILABLE = False
    print("Warning: scikit-learn not available. Install with: pip install scikit-learn")


# Thresholds to train
THRESHOLDS = [50, 60, 70, 80, 90]

# Constants
DATASET_PATH = Path(__file__).parent / "artifacts" / "dataset_v1.json"
OUTPUT_PATH = Path(__file__).parent / "artifacts" / "model_thresholds_v1.json"
N_FOLDS = 5  # For k-fold CV
C_REGULARIZATION = 1.0  # L2 regularization strength


def load_dataset() -> Tuple[np.ndarray, np.ndarray, List[str]]:
    """Load dataset and extract features + targets."""
    print(f"Loading dataset from {DATASET_PATH}...")
    
    with open(DATASET_PATH, 'r') as f:
        data = json.load(f)
    
    print(f"Loaded {len(data)} movies")
    
    # Extract feature names (exclude movieId and rtScore)
    sample_row = data[0]
    feature_names = [k for k in sample_row.keys() if k not in ['movieId', 'rtScore']]
    feature_names.sort()  # Deterministic ordering
    
    # Extract features and targets
    X = np.array([[row[f] for f in feature_names] for row in data], dtype=np.float32)
    y_scores = np.array([row['rtScore'] for row in data], dtype=np.int32)
    
    print(f"Features: {len(feature_names)}")
    print(f"RT Score range: {y_scores.min()} - {y_scores.max()}")
    
    return X, y_scores, feature_names


def create_binary_targets(y_scores: np.ndarray, threshold: int) -> np.ndarray:
    """Create binary target: 1 if rt_score >= threshold, else 0."""
    return (y_scores >= threshold).astype(int)


def train_threshold_model(
    X_train: np.ndarray,
    y_train: np.ndarray,
    threshold: int,
    calibrate: bool = True,
) -> Tuple[Any, Dict[str, float]]:
    """Train a logistic regression model for a single threshold."""
    # Train base model with L2 regularization
    model = LogisticRegression(
        penalty='l2',
        C=C_REGULARIZATION,
        max_iter=1000,
        random_state=42,  # For reproducibility
        solver='lbfgs',  # Good for small-medium datasets
    )
    
    model.fit(X_train, y_train)
    
    # Calibrate probabilities using Platt scaling (sigmoid calibration)
    if calibrate:
        calibrated_model = CalibratedClassifierCV(
            model,
            method='sigmoid',  # Platt scaling
            cv=3,
        )
        calibrated_model.fit(X_train, y_train)
        final_model = calibrated_model
    else:
        final_model = model
    
    return final_model, {}


def evaluate_model(
    model: Any,
    X: np.ndarray,
    y_true: np.ndarray,
    threshold: int,
) -> Dict[str, float]:
    """Evaluate model and return metrics."""
    y_pred_proba = model.predict_proba(X)[:, 1]
    y_pred = (y_pred_proba >= 0.5).astype(int)
    
    metrics = {
        'accuracy': accuracy_score(y_true, y_pred),
        'precision': precision_score(y_true, y_pred, zero_division=0),
        'recall': recall_score(y_true, y_pred, zero_division=0),
        'roc_auc': roc_auc_score(y_true, y_pred_proba) if len(np.unique(y_true)) > 1 else 0.0,
        'brier_score': brier_score_loss(y_true, y_pred_proba),
    }
    
    return metrics


def enforce_monotonicity(proba_dict: Dict[int, float]) -> Dict[int, float]:
    """
    Enforce monotonicity: P(rt>=90) <= P(rt>=80) <= ... <= P(rt>=50)
    
    Uses cumulative minimum from highest threshold to lowest.
    """
    sorted_thresholds = sorted(proba_dict.keys(), reverse=True)
    
    # Apply cumulative minimum (high to low)
    corrected = {}
    min_so_far = 1.0
    
    for thresh in sorted_thresholds:
        min_so_far = min(min_so_far, proba_dict[thresh])
        corrected[thresh] = min_so_far
    
    return corrected


def get_reliability_bins(
    y_true: np.ndarray,
    y_pred_proba: np.ndarray,
    n_bins: int = 10,
) -> Dict[str, Any]:
    """Calculate reliability diagram bins for calibration."""
    try:
        prob_true, prob_pred = calibration_curve(y_true, y_pred_proba, n_bins=n_bins)
        return {
            'prob_true': prob_true.tolist(),
            'prob_pred': prob_pred.tolist(),
            'n_bins': n_bins,
        }
    except Exception as e:
        print(f"Warning: Could not compute reliability bins: {e}")
        return {}


def extract_model_weights(model: Any) -> Tuple[List[float], float]:
    """
    Extract coefficients and intercept from model.
    Handles both regular and calibrated models.
    """
    if hasattr(model, 'base_estimator'):
        # Calibrated model
        base_model = model.base_estimator
        coef = base_model.coef_[0].tolist()
        intercept = base_model.intercept_[0]
    else:
        # Regular model
        coef = model.coef_[0].tolist()
        intercept = model.intercept_[0]
    
    return coef, intercept


def train_all_thresholds(
    X: np.ndarray,
    y_scores: np.ndarray,
    feature_names: List[str],
    use_cv: bool = True,
) -> Dict[str, Any]:
    """Train models for all thresholds."""
    print(f"\n{'='*60}")
    print("Training threshold models")
    print(f"{'='*60}\n")
    
    models = {}
    train_metrics = {}
    cv_metrics = {}
    reliability_bins = {}
    monotonicity_violations = defaultdict(int)
    
    # Use k-fold CV for evaluation (time-based split not available without year)
    if use_cv:
        print(f"Using {N_FOLDS}-fold cross-validation for evaluation")
        skf = StratifiedKFold(n_splits=N_FOLDS, shuffle=True, random_state=42)
    
    for threshold in THRESHOLDS:
        print(f"\n--- Threshold: RT >= {threshold} ---")
        
        # Create binary target
        y_binary = create_binary_targets(y_scores, threshold)
        
        pos_rate = y_binary.mean()
        print(f"Positive class rate: {pos_rate:.3f} ({y_binary.sum()}/{len(y_binary)})")
        
        # Skip if too imbalanced (less than 2% in either class)
        if pos_rate < 0.02 or pos_rate > 0.98:
            print(f"Warning: Too imbalanced, skipping threshold {threshold}")
            continue
        
        # Train model on full dataset
        model, _ = train_threshold_model(X, y_binary, threshold, calibrate=True)
        models[threshold] = model
        
        # Evaluate on full dataset
        full_metrics = evaluate_model(model, X, y_binary, threshold)
        train_metrics[threshold] = full_metrics
        
        # Cross-validation metrics
        if use_cv:
            cv_scores = {}
            y_pred_proba_list = []
            y_true_list = []
            
            for fold_idx, (train_idx, val_idx) in enumerate(skf.split(X, y_binary)):
                X_train_fold, X_val_fold = X[train_idx], X[val_idx]
                y_train_fold, y_val_fold = y_binary[train_idx], y_binary[val_idx]
                
                # Train fold model
                fold_model, _ = train_threshold_model(X_train_fold, y_train_fold, threshold, calibrate=True)
                
                # Predict on validation set
                y_pred_proba = fold_model.predict_proba(X_val_fold)[:, 1]
                y_pred = (y_pred_proba >= 0.5).astype(int)
                
                y_pred_proba_list.append(y_pred_proba)
                y_true_list.append(y_val_fold)
            
            # Aggregate CV metrics
            y_pred_proba_cv = np.concatenate(y_pred_proba_list)
            y_true_cv = np.concatenate(y_true_list)
            y_pred_cv = (y_pred_proba_cv >= 0.5).astype(int)
            
            cv_scores = {
                'accuracy': accuracy_score(y_true_cv, y_pred_cv),
                'precision': precision_score(y_true_cv, y_pred_cv, zero_division=0),
                'recall': recall_score(y_true_cv, y_pred_cv, zero_division=0),
                'roc_auc': roc_auc_score(y_true_cv, y_pred_proba_cv) if len(np.unique(y_true_cv)) > 1 else 0.0,
                'brier_score': brier_score_loss(y_true_cv, y_pred_proba_cv),
            }
            cv_metrics[threshold] = cv_scores
            
            print(f"CV Metrics:")
            for metric, value in cv_scores.items():
                print(f"  {metric:15s}: {value:.4f}")
        
        # Compute reliability bins for calibration
        y_pred_proba = model.predict_proba(X)[:, 1]
        bins = get_reliability_bins(y_binary, y_pred_proba, n_bins=10)
        if bins:
            reliability_bins[threshold] = bins
            print(f"  Reliability bins computed: {bins['n_bins']} bins")
        
        # Check monotonicity on full dataset
        all_proba = model.predict_proba(X)[:, 1]
        if threshold > THRESHOLDS[0]:  # Compare with previous thresholds
            prev_thresh = THRESHOLDS[THRESHOLDS.index(threshold) - 1]
            prev_proba = models[prev_thresh].predict_proba(X)[:, 1]
            
            violations = (all_proba > prev_proba).sum()
            if violations > 0:
                monotonicity_violations[threshold] = violations
                print(f"  Monotonicity violations: {violations}/{len(X)} ({100*violations/len(X):.2f}%)")
    
    print(f"\n{'='*60}")
    print("Training Summary")
    print(f"{'='*60}\n")
    
    # Print all metrics
    for threshold in sorted(train_metrics.keys()):
        print(f"Threshold {threshold:2d} - Train Metrics:")
        for metric, value in train_metrics[threshold].items():
            print(f"  {metric:15s}: {value:.4f}")
        if threshold in cv_metrics:
            print(f"Threshold {threshold:2d} - CV Metrics:")
            for metric, value in cv_metrics[threshold].items():
                print(f"  {metric:15s}: {value:.4f}")
        print()
    
    return {
        'models': models,
        'train_metrics': train_metrics,
        'cv_metrics': cv_metrics,
        'reliability_bins': reliability_bins,
        'monotonicity_violations': dict(monotonicity_violations),
    }


def create_model_artifact(
    models: Dict[int, Any],
    feature_names: List[str],
    train_metrics: Dict[int, Dict[str, float]],
    cv_metrics: Dict[int, Dict[str, float]],
    reliability_bins: Dict[int, Dict[str, Any]],
    n_samples: int,
    monotonicity_violations: Dict[int, int],
) -> Dict[str, Any]:
    """Create the model artifact JSON structure."""
    artifact = {
        'version': '1',
        'created_at': datetime.now().isoformat(),
        'thresholds': sorted(models.keys()),
        'feature_names': feature_names,
        'n_samples': n_samples,
        'n_features': len(feature_names),
        'regularization': C_REGULARIZATION,
        'models': {},
        'train_metrics': train_metrics,
        'cv_metrics': cv_metrics,
        'reliability_bins': reliability_bins,
        'monotonicity_violations': monotonicity_violations,
    }
    
    for threshold in sorted(models.keys()):
        model = models[threshold]
        coef, intercept = extract_model_weights(model)
        
        # Get calibration parameters if available
        calibration_params = None
        if hasattr(model, 'calibrated_classifiers_'):
            # Platt scaling parameters (for sigmoid calibration)
            calibrated = model.calibrated_classifiers_[0]
            if hasattr(calibrated, 'calibrators_'):
                calibrator = calibrated.calibrators_[0]
                # Sigmoid calibrator has parameters a and b: sigmoid(a * logit(p) + b)
                if hasattr(calibrator, 'a_') and hasattr(calibrator, 'b_'):
                    calibration_params = {
                        'method': 'sigmoid',
                        'a': float(calibrator.a_),
                        'b': float(calibrator.b_),
                    }
        
        artifact['models'][str(threshold)] = {
            'coefficients': coef,
            'intercept': float(intercept),
            'calibration': calibration_params,
        }
        
        # Add reliability bins if available
        if threshold in reliability_bins:
            artifact['models'][str(threshold)]['reliability_bins'] = reliability_bins[threshold]
    
    return artifact


def main():
    """Main training function."""
    if not SKLEARN_AVAILABLE:
        print("ERROR: scikit-learn is required but not installed.")
        print("Install with: pip install scikit-learn")
        return
    
    print("="*60)
    print("Module 2: Train Threshold Models")
    print("="*60)
    
    # Load dataset
    X, y_scores, feature_names = load_dataset()
    
    # Train all threshold models
    results = train_all_thresholds(X, y_scores, feature_names, use_cv=True)
    
    # Create artifact
    artifact = create_model_artifact(
        results['models'],
        feature_names,
        results['train_metrics'],
        results['cv_metrics'],
        results['reliability_bins'],
        len(X),
        results['monotonicity_violations'],
    )
    
    # Save artifact
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(OUTPUT_PATH, 'w') as f:
        json.dump(artifact, f, indent=2)
    
    print(f"\n{'='*60}")
    print(f"Model artifact saved to: {OUTPUT_PATH}")
    print(f"{'='*60}\n")
    
    print(f"Trained {len(results['models'])} threshold models")
    print(f"Features: {len(feature_names)}")
    print(f"Training samples: {len(X)}")


if __name__ == '__main__':
    main()

