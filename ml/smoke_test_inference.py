"""
Smoke test for inference: dry-run on a few known movies.

Loads the dataset and model artifact, samples 3 movies deterministically,
runs inference, and prints results with validation.
"""

import json
import sys
import numpy as np
from pathlib import Path
from typing import Dict, List, Tuple, Any

# Import inference functions
# Handle both running from project root (python ml/smoke_test_inference.py)
# and from ml/ directory (python smoke_test_inference.py)
ml_dir = Path(__file__).parent
if str(ml_dir) not in sys.path:
    sys.path.insert(0, str(ml_dir))

from inference import (
    load_model_artifact,
    predict_thresholds,
    predict_band,
    compute_implied_band,
)

# Constants
DATASET_PATH = Path(__file__).parent / "artifacts" / "dataset_v1.json"
MODEL_PATH = Path(__file__).parent / "artifacts" / "model_thresholds_v1.json"
RANDOM_SEED = 42
N_SAMPLES = 3


def load_dataset() -> List[Dict[str, Any]]:
    """Load the dataset JSON file."""
    if not DATASET_PATH.exists():
        print(f"ERROR: Dataset not found at {DATASET_PATH}")
        print("Generate it first with: npx tsx ml/build_dataset.ts")
        sys.exit(1)
    
    with open(DATASET_PATH, 'r') as f:
        return json.load(f)


def extract_feature_vector(row: Dict[str, Any], feature_names: List[str]) -> List[float]:
    """Extract feature vector from a dataset row in the correct order."""
    return [row[f] for f in feature_names]


def validate_feature_ordering(
    dataset_feature_names: List[str],
    artifact_feature_names: List[str],
) -> bool:
    """
    Validate that feature ordering matches between dataset and artifact.
    
    Returns:
        True if ordering matches, False otherwise
    """
    if len(dataset_feature_names) != len(artifact_feature_names):
        return False
    
    return dataset_feature_names == artifact_feature_names


def check_monotonicity(threshold_probs: Dict[int, float]) -> Tuple[bool, List[str]]:
    """
    Check if threshold probabilities are monotonic.
    
    Returns:
        Tuple of (is_monotonic, list of violations)
    """
    sorted_thresholds = sorted(threshold_probs.keys(), reverse=True)
    violations = []
    
    for i in range(len(sorted_thresholds) - 1):
        higher_thresh = sorted_thresholds[i]
        lower_thresh = sorted_thresholds[i + 1]
        
        higher_prob = threshold_probs[higher_thresh]
        lower_prob = threshold_probs[lower_thresh]
        
        if higher_prob > lower_prob:
            violations.append(
                f"P(RT>={higher_thresh})={higher_prob:.4f} > P(RT>={lower_thresh})={lower_prob:.4f}"
            )
    
    return len(violations) == 0, violations


def main():
    """Main smoke test function."""
    print("="*60)
    print("Smoke Test: Inference on Sample Movies")
    print("="*60)
    print()
    
    # Load dataset
    print(f"Loading dataset from {DATASET_PATH}...")
    dataset = load_dataset()
    print(f"Loaded {len(dataset)} movies")
    
    # Extract feature names from dataset (deterministic ordering)
    sample_row = dataset[0]
    dataset_feature_names = [k for k in sample_row.keys() if k not in ['movieId', 'rtScore']]
    dataset_feature_names.sort()  # Deterministic ordering
    
    # Load model artifact
    print(f"\nLoading model artifact from {MODEL_PATH}...")
    if not MODEL_PATH.exists():
        print(f"ERROR: Model artifact not found at {MODEL_PATH}")
        print("Train models first with: python ml/train_thresholds.py")
        sys.exit(1)
    
    artifact = load_model_artifact(MODEL_PATH)
    print(f"Loaded model artifact:")
    print(f"  Thresholds: {artifact['thresholds']}")
    print(f"  Features: {artifact['n_features']}")
    print(f"  Training samples: {artifact['n_samples']}")
    
    # Validate feature ordering
    artifact_feature_names = artifact.get('feature_names', [])
    if not validate_feature_ordering(dataset_feature_names, artifact_feature_names):
        print("\n" + "="*60)
        print("ERROR: Feature ordering mismatch!")
        print("="*60)
        print(f"Dataset features ({len(dataset_feature_names)}): {dataset_feature_names[:5]}...")
        print(f"Artifact features ({len(artifact_feature_names)}): {artifact_feature_names[:5]}...")
        print("\nTo fix: Regenerate the model artifact:")
        print(f"  python ml/train_thresholds.py")
        print("="*60)
        sys.exit(1)
    print("Feature ordering validated ✓")
    
    # Validate feature count
    if len(dataset_feature_names) != artifact['n_features']:
        print(f"\nERROR: Feature count mismatch!")
        print(f"Dataset: {len(dataset_feature_names)} features")
        print(f"Artifact: {artifact['n_features']} features")
        sys.exit(1)
    
    # Sample movies deterministically
    print(f"\nSampling {N_SAMPLES} movies (seed={RANDOM_SEED})...")
    np.random.seed(RANDOM_SEED)
    sample_indices = np.random.choice(len(dataset), size=N_SAMPLES, replace=False)
    sample_movies = [dataset[i] for i in sample_indices]
    
    print(f"Selected movies:")
    for i, movie in enumerate(sample_movies, 1):
        print(f"  {i}. {movie['movieId']} (RT: {movie['rtScore']})")
    
    # Run inference on each movie
    print(f"\n{'='*60}")
    print("Inference Results")
    print(f"{'='*60}\n")
    
    all_passed = True
    
    for i, movie in enumerate(sample_movies, 1):
        movie_id = movie['movieId']
        rt_score = movie['rtScore']
        
        # Extract feature vector
        feature_vector = extract_feature_vector(movie, dataset_feature_names)
        
        # Validate feature vector length
        if len(feature_vector) != artifact['n_features']:
            print(f"ERROR: Feature vector length mismatch for {movie_id}")
            print(f"  Expected: {artifact['n_features']}, Got: {len(feature_vector)}")
            all_passed = False
            continue
        
        # Run inference
        try:
            threshold_probs = predict_thresholds(
                feature_vector,
                model_artifact=artifact,
                enforce_monotonicity=True,
            )
            
            # Compute implied band
            band_low, band_high = compute_implied_band(threshold_probs)
            
            # Check monotonicity
            is_monotonic, violations = check_monotonicity(threshold_probs)
            
            # Print results
            print(f"Movie {i}: {movie_id}")
            print(f"  True RT Score: {rt_score}")
            print(f"  Threshold Probabilities:")
            for thresh in sorted(threshold_probs.keys()):
                print(f"    P(RT >= {thresh:2d}): {threshold_probs[thresh]:.4f}")
            print(f"  Implied Band: {band_low}-{band_high}")
            
            if is_monotonic:
                print(f"  Monotonicity: ✓ PASSED")
            else:
                print(f"  Monotonicity: ✗ FAILED")
                for violation in violations:
                    print(f"    - {violation}")
                all_passed = False
            
            print()
            
        except Exception as e:
            print(f"ERROR: Inference failed for {movie_id}: {e}")
            all_passed = False
            print()
    
    # Summary
    print(f"{'='*60}")
    if all_passed:
        print("Smoke test: ✓ PASSED")
        print(f"{'='*60}")
        sys.exit(0)
    else:
        print("Smoke test: ✗ FAILED")
        print(f"{'='*60}")
        sys.exit(1)


if __name__ == '__main__':
    main()

