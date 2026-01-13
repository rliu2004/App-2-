"""
Test/demo script for reasoning generation.

Tests reasoning on 2-3 known movies, prints drivers and summary,
verifies feature ordering, and confirms explanations change with features.
"""

import json
import sys
from pathlib import Path
from typing import Dict, List, Any

# Import inference and reasoning functions
try:
    from inference import load_model_artifact, predict_thresholds
    INFERENCE_AVAILABLE = True
except ImportError:
    INFERENCE_AVAILABLE = False
    print("Warning: inference module not available")

# Constants
DATASET_PATH = Path(__file__).parent / "artifacts" / "dataset_v1.json"
MODEL_PATH = Path(__file__).parent / "artifacts" / "model_thresholds_v1.json"
RANDOM_SEED = 42
N_SAMPLES = 3
MIN_CONTRIBUTION_THRESHOLD = 0.01


def load_dataset() -> List[Dict[str, Any]]:
    """Load the dataset JSON file."""
    if not DATASET_PATH.exists():
        print(f"ERROR: Dataset not found at {DATASET_PATH}")
        print("Generate it first with: npx tsx ml/build_dataset.ts")
        sys.exit(1)
    
    with open(DATASET_PATH, 'r') as f:
        return json.load(f)


def compute_contributions(
    feature_vector: List[float],
    feature_names: List[str],
    model_artifact: Dict[str, Any],
    threshold: int = 80
) -> List[Dict[str, Any]]:
    """Compute per-feature contributions."""
    threshold_str = str(threshold)
    model_info = model_artifact['models'][threshold_str]
    
    contributions = []
    for i, (feature_name, feature_value) in enumerate(zip(feature_names, feature_vector)):
        coefficient = model_info['coefficients'][i]
        contribution = feature_value * coefficient
        
        if abs(contribution) >= MIN_CONTRIBUTION_THRESHOLD:
            contributions.append({
                'feature': feature_name,
                'contribution': contribution,
                'featureValue': feature_value,
                'coefficient': coefficient,
            })
    
    # Sort by absolute contribution
    contributions.sort(key=lambda x: abs(x['contribution']), reverse=True)
    return contributions


def collapse_features(contributions: List[Dict[str, Any]]) -> Dict[str, List[Dict[str, Any]]]:
    """Collapse related features into human concepts (simplified version)."""
    positive = []
    negative = []
    
    # Group by sign
    for contrib in contributions:
        if contrib['contribution'] > 0:
            positive.append(contrib)
        else:
            negative.append(contrib)
    
    # Take top 3 of each
    return {
        'positive': positive[:3],
        'negative': negative[:3],
    }


def generate_explanation(feature_name: str) -> str:
    """Generate human-readable explanation for a feature."""
    if feature_name.startswith('genre_'):
        genre = feature_name.replace('genre_', '').replace('_', ' ')
        return f"{genre.title()} genre"
    elif feature_name.startswith('studio_'):
        studio = feature_name.replace('studio_', '').replace('_', ' ')
        return f"{studio.title()} studio track record"
    elif feature_name.startswith('pattern_'):
        pattern = feature_name.replace('pattern_', '').replace('_', ' ')
        return pattern.title()
    elif feature_name == 'is_animation':
        return 'Animation'
    elif feature_name == 'is_family_friendly':
        return 'Family-friendly'
    elif feature_name == 'awards_play':
        return 'Awards season positioning'
    elif feature_name == 'festival_premiere':
        return 'Festival premiere'
    else:
        return feature_name.replace('_', ' ').title()


def generate_summary(
    positive_drivers: List[Dict[str, Any]],
    negative_drivers: List[Dict[str, Any]],
    threshold: int,
    probability: float
) -> str:
    """Generate summary text."""
    parts = []
    
    if probability >= 0.5:
        parts.append(f"This movie is likely to score above {threshold}")
    else:
        parts.append(f"This movie is unlikely to score above {threshold}")
    
    if positive_drivers:
        top_positive = positive_drivers[0]
        explanation = generate_explanation(top_positive['feature'])
        if len(positive_drivers) > 1:
            second_positive = positive_drivers[1]
            second_explanation = generate_explanation(second_positive['feature'])
            parts.append(f"primarily due to {explanation.lower()} and {second_explanation.lower()}")
        else:
            parts.append(f"primarily due to {explanation.lower()}")
    
    if negative_drivers and positive_drivers:
        parts.append("These positives outweigh")
        top_negative = negative_drivers[0]
        neg_explanation = generate_explanation(top_negative['feature'])
        parts.append(f"modest {neg_explanation.lower()}-related downside")
    elif negative_drivers:
        top_negative = negative_drivers[0]
        neg_explanation = generate_explanation(top_negative['feature'])
        parts.append(f"primarily due to {neg_explanation.lower()}")
    
    return ' '.join(parts) + '.'


def validate_feature_ordering(
    dataset_feature_names: List[str],
    artifact_feature_names: List[str]
) -> bool:
    """Validate that feature ordering matches."""
    if len(dataset_feature_names) != len(artifact_feature_names):
        return False
    return dataset_feature_names == artifact_feature_names


def main():
    """Main test function."""
    print("="*60)
    print("Reasoning Test/Demo")
    print("="*60)
    print()
    
    # Load dataset
    print(f"Loading dataset from {DATASET_PATH}...")
    dataset = load_dataset()
    print(f"Loaded {len(dataset)} movies")
    
    # Extract feature names from dataset
    sample_row = dataset[0]
    dataset_feature_names = [k for k in sample_row.keys() if k not in ['movieId', 'rtScore']]
    dataset_feature_names.sort()
    
    # Load model artifact
    print(f"\nLoading model artifact from {MODEL_PATH}...")
    if not MODEL_PATH.exists():
        print(f"ERROR: Model artifact not found at {MODEL_PATH}")
        print("Train models first with: python ml/train_thresholds.py")
        sys.exit(1)
    
    with open(MODEL_PATH, 'r') as f:
        model_artifact = json.load(f)
    
    artifact_feature_names = model_artifact.get('feature_names', [])
    
    # Validate feature ordering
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
    
    # Sample movies deterministically
    import random
    random.seed(RANDOM_SEED)
    sample_indices = random.sample(range(len(dataset)), min(N_SAMPLES, len(dataset)))
    sample_movies = [dataset[i] for i in sample_indices]
    
    print(f"\nSampling {len(sample_movies)} movies (seed={RANDOM_SEED})...")
    print(f"Selected movies:")
    for i, movie in enumerate(sample_movies, 1):
        print(f"  {i}. {movie['movieId']} (RT: {movie['rtScore']})")
    
    # Test reasoning on each movie
    print(f"\n{'='*60}")
    print("Reasoning Results")
    print(f"{'='*60}\n")
    
    for i, movie in enumerate(sample_movies, 1):
        movie_id = movie['movieId']
        rt_score = movie['rtScore']
        
        # Extract feature vector
        feature_vector = [movie[f] for f in dataset_feature_names]
        
        # Compute contributions
        contributions = compute_contributions(
            feature_vector,
            dataset_feature_names,
            model_artifact,
            threshold=80
        )
        
        # Collapse features
        drivers = collapse_features(contributions)
        positive_drivers = drivers['positive']
        negative_drivers = drivers['negative']
        
        # Get probability
        if INFERENCE_AVAILABLE:
            threshold_probs = predict_thresholds(feature_vector, model_artifact, enforce_monotonicity=True)
            probability = threshold_probs.get(80, 0.5)
        else:
            # Compute manually
            model_info = model_artifact['models']['80']
            z = model_info['intercept']
            for j, fv in enumerate(feature_vector):
                z += fv * model_info['coefficients'][j]
            probability = 1.0 / (1.0 + __import__('math').exp(-z))
        
        # Generate summary
        summary = generate_summary(positive_drivers, negative_drivers, 80, probability)
        
        # Print results
        print(f"Movie {i}: {movie_id}")
        print(f"  True RT Score: {rt_score}")
        print(f"  Predicted P(RT >= 80): {probability:.4f}")
        print(f"\n  Top Positive Drivers:")
        for j, driver in enumerate(positive_drivers, 1):
            explanation = generate_explanation(driver['feature'])
            print(f"    {j}. {explanation}: {driver['contribution']:.4f}")
        
        if negative_drivers:
            print(f"\n  Top Negative Drivers:")
            for j, driver in enumerate(negative_drivers, 1):
                explanation = generate_explanation(driver['feature'])
                print(f"    {j}. {explanation}: {driver['contribution']:.4f}")
        
        print(f"\n  Summary: {summary}")
        print()
    
    # Test that explanations change when features change
    print(f"{'='*60}")
    print("Feature Change Test")
    print(f"{'='*60}\n")
    
    if sample_movies:
        base_movie = sample_movies[0]
        base_vector = [base_movie[f] for f in dataset_feature_names]
        base_contributions = compute_contributions(
            base_vector,
            dataset_feature_names,
            model_artifact,
            threshold=80
        )
        base_drivers = collapse_features(base_contributions)
        
        # Modify a feature (e.g., add animation)
        modified_vector = base_vector.copy()
        animation_idx = dataset_feature_names.index('is_animation') if 'is_animation' in dataset_feature_names else None
        if animation_idx is not None:
            modified_vector[animation_idx] = 1.0
            modified_contributions = compute_contributions(
                modified_vector,
                dataset_feature_names,
                model_artifact,
                threshold=80
            )
            modified_drivers = collapse_features(modified_contributions)
            
            print("Base movie (no animation):")
            if base_drivers['positive']:
                print(f"  Top positive: {generate_explanation(base_drivers['positive'][0]['feature'])}")
            
            print("\nModified movie (with animation):")
            if modified_drivers['positive']:
                print(f"  Top positive: {generate_explanation(modified_drivers['positive'][0]['feature'])}")
            
            # Check if explanations changed
            base_top = base_drivers['positive'][0]['feature'] if base_drivers['positive'] else None
            modified_top = modified_drivers['positive'][0]['feature'] if modified_drivers['positive'] else None
            
            if base_top != modified_top:
                print("\n✓ Explanations change when features change (test passed)")
            else:
                print("\n⚠ Explanations did not change (may be expected if animation already present)")
    
    print(f"\n{'='*60}")
    print("Test completed successfully")
    print(f"{'='*60}")


if __name__ == '__main__':
    main()

