"""
Trainer v2: Train threshold models for Rotten Tomatoes tomatometer prediction.

Trains calibrated logistic regression models for thresholds >=60, >=70, >=80, >=90.
Outputs JSON artifacts compatible with TypeScript inference.
"""

import json
import sys
from pathlib import Path
from datetime import datetime
from typing import Dict, List, Tuple, Any
import numpy as np

try:
    from sklearn.linear_model import LogisticRegression
    from sklearn.calibration import CalibratedClassifierCV
    from sklearn.model_selection import StratifiedKFold
    from sklearn.metrics import (
        accuracy_score,
        precision_score,
        recall_score,
        roc_auc_score,
        brier_score_loss,
        log_loss,
    )
    SKLEARN_AVAILABLE = True
except ImportError:
    SKLEARN_AVAILABLE = False
    print("Error: scikit-learn required. Install with: pip install scikit-learn")
    sys.exit(1)

# Constants
REPO_ROOT = Path(__file__).parent.parent
ARTIFACTS_DIR = REPO_ROOT / "ml" / "artifacts"
DATASET_PATH = ARTIFACTS_DIR / "dataset_v2.json"
MODEL_ARTIFACT_PATH = ARTIFACTS_DIR / "model_v2.json"

# Thresholds to train
THRESHOLDS = [60, 70, 80, 90]

# Training parameters
N_FOLDS = 5  # Cross-validation folds
C_REGULARIZATION = 1.0  # L2 regularization strength
RANDOM_STATE = 42  # For reproducibility


def load_dataset() -> Tuple[np.ndarray, np.ndarray, List[str]]:
    """Load dataset v2 JSON and extract features + targets."""
    print(f"Loading dataset from {DATASET_PATH}...")
    
    if not DATASET_PATH.exists():
        raise FileNotFoundError(
            f"Dataset not found at {DATASET_PATH}. "
            f"Run: npx tsx ml/build_dataset_v2.ts"
        )
    
    with open(DATASET_PATH, 'r') as f:
        data = json.load(f)
    
    if 'rows' not in data:
        raise ValueError("Dataset format invalid: missing 'rows' key")
    
    rows = data['rows']
    feature_keys = data.get('feature_keys', [])
    
    print(f"Loaded {len(rows)} movies from dataset")
    
    if len(rows) == 0:
        raise ValueError("Dataset is empty. Seed database first.")
    
    if len(rows) < 10:
        print(f"Warning: Only {len(rows)} movies in dataset. Need at least 10 for meaningful training.")
    
    # Extract feature names (exclude movie_id and tomatometer)
    if not feature_keys:
        # Infer from first row
        sample_row = rows[0]
        feature_keys = [k for k in sample_row.keys() if k not in ['movie_id', 'tomatometer']]
        feature_keys.sort()
    
    # Extract features and targets
    X = np.array([[row[f] for f in feature_keys] for row in rows], dtype=np.float32)
    y_scores = np.array([row['tomatometer'] for row in rows], dtype=np.int32)
    
    print(f"Features: {len(feature_keys)}")
    print(f"RT Score range: {y_scores.min()} - {y_scores.max()}")
    print(f"RT Score mean: {y_scores.mean():.1f}")
    
    return X, y_scores, feature_keys


def create_binary_target(y_scores: np.ndarray, threshold: int) -> np.ndarray:
    """Create binary target: 1 if tomatometer >= threshold, else 0."""
    return (y_scores >= threshold).astype(int)


def train_threshold_model(
    X: np.ndarray,
    y: np.ndarray,
    threshold: int,
) -> Tuple[Any, Dict[str, Any]]:
    """
    Train a calibrated logistic regression model for a threshold.
    Returns (model, calibration_params).
    """
    # Train base model with L2 regularization
    base_model = LogisticRegression(
        penalty='l2',
        C=C_REGULARIZATION,
        max_iter=1000,
        random_state=RANDOM_STATE,
        solver='lbfgs',
    )
    
    base_model.fit(X, y)
    
    # Calibrate probabilities using Platt scaling
    calibrated_model = CalibratedClassifierCV(
        base_model,
        method='sigmoid',  # Platt scaling
        cv=3,
    )
    calibrated_model.fit(X, y)
    
    # Extract calibration parameters (Platt scaling: sigmoid(a * logit(p) + b))
    # We'll store the base model coefficients and calibration params separately
    calibration_params = {
        'method': 'sigmoid',
        'base_coef': base_model.coef_[0].tolist(),
        'base_intercept': float(base_model.intercept_[0]),
    }
    
    # For inference, we'll use the calibrated model's predict_proba
    # But we also store base model for interpretability (feature contributions)
    return calibrated_model, calibration_params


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
        'accuracy': float(accuracy_score(y_true, y_pred)),
        'precision': float(precision_score(y_true, y_pred, zero_division=0)),
        'recall': float(recall_score(y_true, y_pred, zero_division=0)),
        'roc_auc': float(roc_auc_score(y_true, y_pred_proba)) if len(np.unique(y_true)) > 1 else 0.0,
        'brier_score': float(brier_score_loss(y_true, y_pred_proba)),
        'log_loss': float(log_loss(y_true, y_pred_proba)),
    }
    
    return metrics


def compute_feature_contributions(
    base_coef: List[float],
    feature_names: List[str],
    feature_vector: np.ndarray,
) -> List[Dict[str, Any]]:
    """
    Compute per-feature contributions for interpretability.
    Returns sorted list of {feature_key, contribution, direction}.
    """
    contributions = []
    for i, (coef, name) in enumerate(zip(base_coef, feature_names)):
        value = feature_vector[i]
        contribution = float(coef * value)
        contributions.append({
            'feature_key': name,
            'coefficient': float(coef),
            'value': float(value),
            'contribution': contribution,
            'direction': 'positive' if contribution > 0 else 'negative'
        })
    
    # Sort by absolute contribution
    contributions.sort(key=lambda x: abs(x['contribution']), reverse=True)
    return contributions


def train_all_thresholds(
    X: np.ndarray,
    y_scores: np.ndarray,
    feature_names: List[str],
) -> Dict[str, Any]:
    """Train models for all thresholds and return artifact data."""
    print(f"\n{'='*60}")
    print("Training threshold models")
    print(f"{'='*60}\n")
    
    models = {}
    train_metrics = {}
    cv_metrics = {}
    
    # Cross-validation
    skf = StratifiedKFold(n_splits=N_FOLDS, shuffle=True, random_state=RANDOM_STATE)
    
    for threshold in THRESHOLDS:
        print(f"\n--- Threshold: Tomatometer >= {threshold} ---")
        
        # Create binary target
        y_binary = create_binary_target(y_scores, threshold)
        
        pos_rate = y_binary.mean()
        pos_count = y_binary.sum()
        print(f"Positive class rate: {pos_rate:.3f} ({pos_count}/{len(y_binary)})")
        
        # Skip if too imbalanced
        if pos_rate < 0.02 or pos_rate > 0.98:
            print(f"Warning: Too imbalanced, skipping threshold {threshold}")
            continue
        
        # Train model on full dataset
        model, calibration_params = train_threshold_model(X, y_binary, threshold)
        models[str(threshold)] = {
            'model': model,
            'calibration': calibration_params
        }
        
        # Evaluate on full dataset
        full_metrics = evaluate_model(model, X, y_binary, threshold)
        train_metrics[str(threshold)] = full_metrics
        print(f"Train Accuracy: {full_metrics['accuracy']:.3f}")
        print(f"Train ROC-AUC: {full_metrics['roc_auc']:.3f}")
        print(f"Train Brier Score: {full_metrics['brier_score']:.3f}")
        
        # Cross-validation metrics
        cv_accuracies = []
        cv_roc_aucs = []
        
        for fold_idx, (train_idx, val_idx) in enumerate(skf.split(X, y_binary)):
            X_train_fold = X[train_idx]
            y_train_fold = y_binary[train_idx]
            X_val_fold = X[val_idx]
            y_val_fold = y_binary[val_idx]
            
            # Train model for this fold
            fold_model, _ = train_threshold_model(X_train_fold, y_train_fold, threshold)
            
            # Evaluate
            fold_metrics = evaluate_model(fold_model, X_val_fold, y_val_fold, threshold)
            cv_accuracies.append(fold_metrics['accuracy'])
            cv_roc_aucs.append(fold_metrics['roc_auc'])
        
        cv_metrics[str(threshold)] = {
            'accuracy_mean': float(np.mean(cv_accuracies)),
            'accuracy_std': float(np.std(cv_accuracies)),
            'roc_auc_mean': float(np.mean(cv_roc_aucs)),
            'roc_auc_std': float(np.std(cv_roc_aucs)),
        }
        print(f"CV Accuracy: {cv_metrics[str(threshold)]['accuracy_mean']:.3f} ± {cv_metrics[str(threshold)]['accuracy_std']:.3f}")
        print(f"CV ROC-AUC: {cv_metrics[str(threshold)]['roc_auc_mean']:.3f} ± {cv_metrics[str(threshold)]['roc_auc_std']:.3f}")
    
    # Build artifact with model coefficients (for TypeScript inference)
    artifact_data = {
        'version': 'v2',
        'created_at': datetime.now().isoformat(),
        'feature_names': feature_names,
        'thresholds': THRESHOLDS,
        'training_params': {
            'regularization': C_REGULARIZATION,
            'n_folds': N_FOLDS,
            'random_state': RANDOM_STATE,
        },
        'models': {},
        'metrics': {
            'train': train_metrics,
            'cv': cv_metrics,
        },
        'dataset_info': {
            'size': len(y_scores),
            'tomatometer_range': [int(y_scores.min()), int(y_scores.max())],
            'tomatometer_mean': float(y_scores.mean()),
        }
    }
    
    # Extract model coefficients for each threshold (for TypeScript inference)
    for thresh_str, model_data in models.items():
        model = model_data['model']
        calibration = model_data['calibration']
        
        # Get base model coefficients for interpretability
        base_coef = calibration['base_coef']
        base_intercept = calibration['base_intercept']
        
        # For inference, we need to store the calibrated model
        # Since we can't serialize sklearn models directly to JSON, we'll use a different approach:
        # Store base coefficients + calibration params, then reconstruct in TypeScript
        # OR: use joblib to serialize (but user said JSON-safe)
        
        # For MVP: store base coefficients and intercept
        # Calibration will be applied in TypeScript using Platt scaling
        # This requires storing calibration parameters, which we'll extract from CalibratedClassifierCV
        
        # Extract calibration parameters from calibrated model
        # CalibratedClassifierCV stores calibration in calibrated_classifiers_[0].calibrators_[0]
        if hasattr(model, 'calibrated_classifiers_') and len(model.calibrated_classifiers_) > 0:
            calibrated_clf = model.calibrated_classifiers_[0]
            if hasattr(calibrated_clf, 'calibrators_') and len(calibrated_clf.calibrators_) > 0:
                calibrator = calibrated_clf.calibrators_[0]
                if hasattr(calibrator, 'a_') and hasattr(calibrator, 'b_'):
                    # Platt scaling parameters: sigmoid(a * logit(p) + b)
                    calibration['a'] = float(calibrator.a_)
                    calibration['b'] = float(calibrator.b_)
        
        artifact_data['models'][thresh_str] = {
            'threshold': int(thresh_str),
            'coefficients': base_coef,
            'intercept': base_intercept,
            'calibration': calibration,
        }
    
    return artifact_data, models


def save_artifact(artifact_data: Dict[str, Any]) -> None:
    """Save model artifact atomically."""
    # Write to temporary file first
    tmp_path = MODEL_ARTIFACT_PATH.with_suffix('.json.tmp')
    
    with open(tmp_path, 'w') as f:
        json.dump(artifact_data, f, indent=2)
    
    # Atomic rename
    tmp_path.replace(MODEL_ARTIFACT_PATH)
    
    print(f"\nModel artifact saved to: {MODEL_ARTIFACT_PATH}")


def main():
    """Main training function."""
    print("="*60)
    print("Trainer v2: Rotten Tomatoes Tomatometer Prediction")
    print("="*60)
    
    # Load dataset
    X, y_scores, feature_names = load_dataset()
    
    # Train models
    artifact_data, models = train_all_thresholds(X, y_scores, feature_names)
    
    # Save artifact
    save_artifact(artifact_data)
    
    # Print summary
    print(f"\n{'='*60}")
    print("Training Summary")
    print(f"{'='*60}")
    print(f"Dataset size: {artifact_data['dataset_info']['size']}")
    print(f"Features: {len(feature_names)}")
    print(f"Thresholds trained: {len(artifact_data['models'])}")
    
    print("\nModel Metrics:")
    for thresh_str, metrics in artifact_data['metrics']['train'].items():
        print(f"  >= {thresh_str}: Accuracy={metrics['accuracy']:.3f}, ROC-AUC={metrics['roc_auc']:.3f}")
    
    print("\nTraining completed successfully!")
    print(f"Model artifact: {MODEL_ARTIFACT_PATH}")


if __name__ == '__main__':
    try:
        main()
        sys.exit(0)
    except Exception as e:
        print(f"\nError during training: {e}", file=sys.stderr)
        import traceback
        traceback.print_exc()
        sys.exit(1)

