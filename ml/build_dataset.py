"""
Dataset builder for Rotten Tomatoes tomatometer prediction.
Reads historical movies from Prisma DB and constructs deterministic feature matrix.
"""

import json
import sys
from pathlib import Path
from typing import Dict, List, Set, Any
from datetime import datetime

# Add parent directory to path for imports if needed
REPO_ROOT = Path(__file__).parent.parent
ARTIFACTS_DIR = REPO_ROOT / "ml" / "artifacts"
ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

# Import Prisma client
try:
    from prisma import Prisma
    PRISMA_AVAILABLE = True
except ImportError:
    PRISMA_AVAILABLE = False
    print("Warning: prisma Python client not available. Install with: pip install prisma")


def load_movies_from_db() -> List[Dict[str, Any]]:
    """Load historical movies from database via Prisma."""
    if not PRISMA_AVAILABLE:
        raise ImportError("Prisma Python client required. Install: pip install prisma")
    
    prisma = Prisma()
    prisma.connect()
    
    try:
        # Query movies with status HISTORICAL (or RELEASED_LABELED) that have outcomes
        # Use raw query since Prisma Python client may not have all models generated
        movies_result = prisma.query_raw(
            """
            SELECT m.*, o.tomatometer as outcome_tomatometer, o.is_final
            FROM movies m
            INNER JOIN outcomes o ON m.id = o.movie_id
            WHERE m.status IN ('HISTORICAL', 'RELEASED_LABELED')
              AND o.is_final = 1
            ORDER BY m.id ASC
            """
        )
        
        # Also load movie tags
        tags_result = prisma.query_raw(
            """
            SELECT mt.movie_id, t.key as tag_key, mt.value
            FROM movie_tags mt
            INNER JOIN tags t ON mt.tag_id = t.id
            """
        )
        
        # Create tag lookup: movie_id -> {tag_key: value}
        tags_by_movie: Dict[str, Dict[str, str]] = {}
        for tag_row in tags_result:
            movie_id = tag_row['movie_id']
            if movie_id not in tags_by_movie:
                tags_by_movie[movie_id] = {}
            tags_by_movie[movie_id][tag_row['tag_key']] = tag_row['value']
        
        # Combine movies with tags
        movies = []
        for movie in movies_result:
            movie_dict = dict(movie)
            movie_dict['tags'] = tags_by_movie.get(movie_dict['id'], {})
            movies.append(movie_dict)
        
        return movies
    finally:
        prisma.disconnect()


def load_movies_from_json() -> List[Dict[str, Any]]:
    """Fallback: Load movies from JSON file if DB access fails."""
    # For MVP, we'll use a simpler approach: read from a JSON export
    # In production, this would use Prisma
    dataset_path = ARTIFACTS_DIR / "movies_export.json"
    if not dataset_path.exists():
        raise FileNotFoundError(
            f"Movies export not found at {dataset_path}. "
            "Need to export from database first or use Prisma client."
        )
    
    with open(dataset_path, 'r') as f:
        return json.load(f)


def extract_genres(movie: Dict[str, Any]) -> List[str]:
    """Extract genres from movie record."""
    genres_str = movie.get('genres', '[]')
    if isinstance(genres_str, str):
        try:
            return json.loads(genres_str)
        except:
            return []
    return genres_str if isinstance(genres_str, list) else []


def map_festival_premiere(festival: str) -> str:
    """Map festival enum to feature-safe string."""
    if not festival or festival == 'NONE':
        return ''
    return festival.lower().replace('_', '_')


def extract_tags_as_features(movie: Dict[str, Any]) -> Dict[str, float]:
    """Extract tag values as features."""
    features: Dict[str, float] = {}
    tags = movie.get('tags', {})
    
    for tag_key, value_str in tags.items():
        # Try to parse value based on type
        try:
            # Try float/int first
            value = float(value_str)
        except:
            # If it's boolean-like, convert to 0/1
            if value_str.lower() in ('true', '1', 'yes'):
                value = 1.0
            elif value_str.lower() in ('false', '0', 'no'):
                value = 0.0
            else:
                # Enum or other: use one-hot encoding key
                value = 1.0  # Presence indicates tag is set
        
        # Feature key: tag_{tag_key}
        features[f'tag_{tag_key}'] = value
    
    return features


def encode_features(movie: Dict[str, Any], all_categoricals: Dict[str, Set[str]]) -> Dict[str, float]:
    """
    Encode movie into feature vector.
    Returns deterministic feature dictionary.
    """
    features: Dict[str, float] = {}
    
    # Genres (one-hot)
    genres = extract_genres(movie)
    for genre in all_categoricals['genres']:
        features[f'genre_{genre.lower().replace(" ", "_")}'] = 1.0 if genre in genres else 0.0
    
    # IP Type (one-hot)
    ip_type = movie.get('ipType', 'Original')
    for ip in all_categoricals['ip_types']:
        features[f'ip_{ip.lower().replace("-", "_").replace(" ", "_")}'] = 1.0 if ip == ip_type else 0.0
    
    # Studio (one-hot for major studios, "other" bucket)
    studio = movie.get('studio', '')
    if studio and studio in all_categoricals['studios']:
        for s in all_categoricals['studios']:
            features[f'studio_{s.lower().replace(" ", "_")}'] = 1.0 if s == studio else 0.0
    else:
        # Unknown studio gets all zeros
        for s in all_categoricals['studios']:
            features[f'studio_{s.lower().replace(" ", "_")}'] = 0.0
    
    # Distribution type (one-hot)
    dist_type = movie.get('distributionType', 'Wide')
    for dt in all_categoricals['distribution_types']:
        features[f'dist_{dt.lower()}'] = 1.0 if dt == dist_type else 0.0
    
    # Franchise signals
    features['franchise_present'] = 1.0 if movie.get('franchiseId') else 0.0
    features['is_sequel'] = 1.0 if movie.get('sequelNumber', 0) > 1 else 0.0
    if movie.get('sequelNumber'):
        seq_num = movie['sequelNumber']
        features['entry_1'] = 1.0 if seq_num == 1 else 0.0
        features['entry_2_3'] = 1.0 if 2 <= seq_num <= 3 else 0.0
        features['entry_4_plus'] = 1.0 if seq_num >= 4 else 0.0
    else:
        features['entry_1'] = 0.0
        features['entry_2_3'] = 0.0
        features['entry_4_plus'] = 0.0
    
    # Festival premiere
    festival = movie.get('festivalPremiere', 'NONE')
    features['festival_premiere'] = 1.0 if festival and festival != 'NONE' else 0.0
    for fest in all_categoricals['festivals']:
        features[f'festival_{fest.lower()}'] = 1.0 if fest == festival else 0.0
    
    # Awards play signals
    features['awards_play'] = 1.0 if movie.get('awardsPlaySignals', False) else 0.0
    
    # Tags (dynamic based on MovieTag entries)
    tag_features = extract_tags_as_features(movie)
    features.update(tag_features)
    
    return features


def collect_categorical_values(movies: List[Dict[str, Any]]) -> Dict[str, Set[str]]:
    """Collect all unique categorical values for one-hot encoding."""
    categoricals: Dict[str, Set[str]] = {
        'genres': set(),
        'ip_types': set(),
        'studios': set(),
        'distribution_types': set(),
        'festivals': set(),
    }
    
    for movie in movies:
        # Genres
        genres = extract_genres(movie)
        categoricals['genres'].update(genres)
        
        # IP types
        ip_type = movie.get('ipType')
        if ip_type:
            categoricals['ip_types'].add(ip_type)
        
        # Studios
        studio = movie.get('studio')
        if studio:
            categoricals['studios'].add(studio)
        
        # Distribution types
        dist_type = movie.get('distributionType')
        if dist_type:
            categoricals['distribution_types'].add(dist_type)
        
        # Festivals
        festival = movie.get('festivalPremiere')
        if festival and festival != 'NONE':
            categoricals['festivals'].add(festival)
    
    # Sort for deterministic ordering
    for key in categoricals:
        categoricals[key] = sorted(categoricals[key])
    
    return categoricals


def build_dataset() -> None:
    """Build dataset from historical movies."""
    print("Building dataset...")
    
    # Try to load from DB, fallback to JSON
    try:
        movies = load_movies_from_db()
        print(f"Loaded {len(movies)} movies from database")
    except Exception as e:
        print(f"DB load failed: {e}")
        print("Attempting to load from JSON export...")
        movies = load_movies_from_json()
        print(f"Loaded {len(movies)} movies from JSON")
    
    if len(movies) == 0:
        raise ValueError("No movies found. Seed database first.")
    
    # Collect categorical values
    categoricals = collect_categorical_values(movies)
    print(f"Categorical values collected:")
    print(f"  Genres: {len(categoricals['genres'])}")
    print(f"  IP Types: {len(categoricals['ip_types'])}")
    print(f"  Studios: {len(categoricals['studios'])}")
    print(f"  Distribution Types: {len(categoricals['distribution_types'])}")
    print(f"  Festivals: {len(categoricals['festivals'])}")
    
    # Build feature vectors
    dataset: List[Dict[str, Any]] = []
    all_feature_keys: Set[str] = set()
    
    for movie in movies:
        # Get outcome (tomatometer)
        tomatometer = movie.get('outcome_tomatometer') or movie.get('rtScore')
        if tomatometer is None:
            print(f"Warning: Movie {movie.get('id')} has no tomatometer, skipping")
            continue
        
        # Encode features
        features = encode_features(movie, categoricals)
        all_feature_keys.update(features.keys())
        
        # Create dataset row
        row = {
            'movie_id': movie['id'],
            'tomatometer': int(tomatometer),
            **features
        }
        dataset.append(row)
    
    # Ensure all rows have same features (missing features = 0.0)
    sorted_feature_keys = sorted(all_feature_keys)
    for row in dataset:
        for key in sorted_feature_keys:
            if key not in row:
                row[key] = 0.0
    
    # Sort features deterministically
    for row in dataset:
        # Reorder keys: movie_id, tomatometer, then sorted features
        ordered_row = {
            'movie_id': row['movie_id'],
            'tomatometer': row['tomatometer'],
        }
        for key in sorted_feature_keys:
            ordered_row[key] = row[key]
        # Replace row with ordered version
        row.clear()
        row.update(ordered_row)
    
    # Write dataset
    output_path = ARTIFACTS_DIR / "dataset_v2.json"
    output_path_tmp = ARTIFACTS_DIR / "dataset_v2.json.tmp"
    
    with open(output_path_tmp, 'w') as f:
        json.dump({
            'version': 'v2',
            'created_at': datetime.now().isoformat(),
            'feature_keys': sorted_feature_keys,
            'dataset_size': len(dataset),
            'categoricals': {k: list(v) for k, v in categoricals.items()},
            'rows': dataset
        }, f, indent=2)
    
    # Atomic write: rename tmp to final
    output_path_tmp.replace(output_path)
    
    print(f"\nDataset written to: {output_path}")
    print(f"Dataset size: {len(dataset)} movies")
    print(f"Features per row: {len(sorted_feature_keys)}")
    
    # Statistics
    tomatometers = [row['tomatometer'] for row in dataset]
    print(f"Tomatometer range: {min(tomatometers)} - {max(tomatometers)}")
    print(f"Tomatometer mean: {sum(tomatometers) / len(tomatometers):.1f}")


if __name__ == '__main__':
    try:
        build_dataset()
        print("\nDataset build completed successfully!")
        sys.exit(0)
    except Exception as e:
        print(f"\nError building dataset: {e}", file=sys.stderr)
        import traceback
        traceback.print_exc()
        sys.exit(1)

