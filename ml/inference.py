"""
Inference helper for threshold models.

Loads the trained model artifact and provides functions to predict threshold probabilities
and compute implied bands from feature vectors.
"""

import json
import numpy as np
from pathlib import Path
from typing import Dict, List, Tuple, Any, Optional

try:
    from sklearn.linear_model import LogisticRegression
    from sklearn.calibration import CalibratedClassifierCV
    SKLEARN_AVAILABLE = True
except ImportError:
    SKLEARN_AVAILABLE = False


MODEL_PATH = Path(__file__).parent / "artifacts" / "model_thresholds_v1.json"


def load_model_artifact(model_path: Path = MODEL_PATH) -> Dict[str, Any]:
    """Load the model artifact JSON file."""
    with open(model_path, 'r') as f:
        return json.load(f)


def reconstruct_model(model_data: Dict[str, Any], threshold: int) -> Any:
    """
    Reconstruct a sklearn model from artifact data.
    
    Note: This is a simplified reconstruction. For production use,
    consider using joblib/pickle for model persistence.
    """
    if not SKLEARN_AVAILABLE:
        raise ImportError("scikit-learn is required for inference")
    
    threshold_str = str(threshold)
    if threshold_str not in model_data['models']:
        raise ValueError(f"Threshold {threshold} not found in model artifact")
    
    model_info = model_data['models'][threshold_str]
    coef = np.array(model_info['coefficients'])
    intercept = model_info['intercept']
    
    # Create logistic regression model
    model = LogisticRegression(
        penalty='l2',
        C=model_data.get('regularization', 1.0),
        max_iter=1000,
        random_state=42,
        solver='lbfgs',
    )
    
    # Set coefficients manually
    # Note: This requires fitting on dummy data first to initialize internal structures
    n_features = len(coef)
    X_dummy = np.zeros((1, n_features))
    y_dummy = np.array([0])
    model.fit(X_dummy, y_dummy)
    
    model.coef_ = coef.reshape(1, -1)
    model.intercept_ = np.array([intercept])
    
    # Apply calibration if available
    if model_info.get('calibration'):
        calib = model_info['calibration']
        if calib['method'] == 'sigmoid':
            # Apply Platt scaling: sigmoid(a * logit(p) + b)
            # For inference, we'll compute calibrated probabilities manually
            pass
    
    return model, model_info.get('calibration')


def apply_calibration(proba: float, calibration: Optional[Dict[str, float]]) -> float:
    """Apply Platt scaling calibration if available."""
    if calibration and calibration['method'] == 'sigmoid':
        # Sigmoid calibration: sigmoid(a * logit(p) + b)
        # Use numpy for logit/sigmoid if scipy not available
        try:
            from scipy.special import expit, logit
            logit_p = logit(proba)
            calibrated_logit = calibration['a'] * logit_p + calibration['b']
            return expit(calibrated_logit)
        except ImportError:
            # Fallback: implement logit and sigmoid with numpy
            import numpy as np
            # Clip probability to avoid log(0) or log(1)
            proba_clipped = np.clip(proba, 1e-15, 1 - 1e-15)
            logit_p = np.log(proba_clipped / (1 - proba_clipped))
            calibrated_logit = calibration['a'] * logit_p + calibration['b']
            return 1.0 / (1.0 + np.exp(-calibrated_logit))
    return proba


def predict_thresholds(
    feature_vector: List[float],
    model_artifact: Optional[Dict[str, Any]] = None,
    enforce_monotonicity: bool = True,
) -> Dict[int, float]:
    """
    Predict probabilities for all thresholds given a feature vector.
    
    Args:
        feature_vector: Feature values in the same order as feature_names in artifact
        model_artifact: Loaded model artifact (if None, will load from default path)
        enforce_monotonicity: If True, enforce P(>=90) <= P(>=80) <= ... <= P(>=50)
    
    Returns:
        Dictionary mapping threshold -> probability
    """
    if model_artifact is None:
        model_artifact = load_model_artifact()
    
    if len(feature_vector) != model_artifact['n_features']:
        raise ValueError(
            f"Feature vector length {len(feature_vector)} doesn't match "
            f"model features {model_artifact['n_features']}"
        )
    
    feature_array = np.array(feature_vector, dtype=np.float32).reshape(1, -1)
    thresholds = sorted([int(t) for t in model_artifact['models'].keys()])
    
    probabilities = {}
    
    for threshold in thresholds:
        threshold_str = str(threshold)
        model_info = model_artifact['models'][threshold_str]
        
        # Compute probability using coefficients and intercept
        coef = np.array(model_info['coefficients'])
        intercept = model_info['intercept']
        
        # Linear combination
        z = np.dot(feature_array, coef) + intercept
        
        # Sigmoid (logistic function)
        proba = 1.0 / (1.0 + np.exp(-z))
        proba = float(proba[0])
        
        # Apply calibration if available
        if model_info.get('calibration'):
            proba = apply_calibration(proba, model_info['calibration'])
        
        probabilities[threshold] = proba
    
    # Enforce monotonicity if requested
    if enforce_monotonicity:
        sorted_thresholds = sorted(probabilities.keys(), reverse=True)
        min_so_far = 1.0
        
        for thresh in sorted_thresholds:
            min_so_far = min(min_so_far, probabilities[thresh])
            probabilities[thresh] = min_so_far
    
    return probabilities


def compute_implied_band(
    threshold_probs: Dict[int, float],
    band_width: int = 10,
) -> Tuple[int, int]:
    """
    Compute an implied band from threshold probabilities.
    
    Uses the thresholds to estimate a likely score range.
    
    Args:
        threshold_probs: Dictionary of threshold -> probability
        band_width: Default width for the band
    
    Returns:
        Tuple of (low, high) scores
    """
    thresholds = sorted(threshold_probs.keys())
    
    # Find the threshold with probability closest to 0.5 (most uncertain)
    # This gives us a central estimate
    best_thresh = None
    best_diff = float('inf')
    
    for thresh in thresholds:
        diff = abs(threshold_probs[thresh] - 0.5)
        if diff < best_diff:
            best_diff = diff
            best_thresh = thresh
    
    if best_thresh is None:
        # Fallback: use median threshold
        best_thresh = thresholds[len(thresholds) // 2]
    
    # Estimate band around the threshold
    low = max(0, best_thresh - band_width)
    high = min(100, best_thresh + band_width)
    
    return low, high


def predict_band(
    feature_vector: List[float],
    model_artifact: Optional[Dict[str, Any]] = None,
    band_width: int = 10,
) -> Tuple[Dict[int, float], Tuple[int, int]]:
    """
    Predict threshold probabilities and compute implied band.
    
    Args:
        feature_vector: Feature values
        model_artifact: Model artifact (loads from default if None)
        band_width: Width for implied band
    
    Returns:
        Tuple of (threshold_probs dict, (low, high) band)
    """
    threshold_probs = predict_thresholds(feature_vector, model_artifact)
    band = compute_implied_band(threshold_probs, band_width)
    
    return threshold_probs, band


# Example usage
if __name__ == '__main__':
    # Load artifact
    artifact = load_model_artifact()
    
    print(f"Loaded model artifact:")
    print(f"  Thresholds: {artifact['thresholds']}")
    print(f"  Features: {artifact['n_features']}")
    print(f"  Training samples: {artifact['n_samples']}\n")
    
    # Example feature vector (all zeros - would need actual values)
    n_features = artifact['n_features']
    example_features = [0.0] * n_features
    example_features[0] = 1.0  # Example: set first feature to 1
    
    print(f"Example prediction with {n_features} features:")
    threshold_probs, band = predict_band(example_features, artifact)
    
    print(f"\nThreshold Probabilities:")
    for thresh in sorted(threshold_probs.keys()):
        print(f"  P(RT >= {thresh:2d}): {threshold_probs[thresh]:.4f}")
    
    print(f"\nImplied Band: {band[0]}-{band[1]}")

