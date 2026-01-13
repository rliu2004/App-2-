/**
 * Dataset Builder v2: For Rotten Tomatoes tomatometer prediction
 * 
 * Builds deterministic, leakage-safe dataset from historical movies.
 * Output: ml/artifacts/dataset_v2.json
 */

import { prisma } from '../lib/prisma';
import * as fs from 'fs';
import * as path from 'path';

type DatasetRow = {
  movie_id: string;
  tomatometer: number;
  [key: string]: string | number; // Features will be added dynamically
};

type Categoricals = {
  genres: Set<string>;
  ipTypes: Set<string>;
  studios: Set<string>;
  distributionTypes: Set<string>;
  festivals: Set<string>;
  tagKeys: Set<string>;
};

/**
 * Extract genres from movie record
 */
function extractGenres(movie: any): string[] {
  const genresStr = movie.genres;
  if (!genresStr) return [];
  try {
    return JSON.parse(genresStr);
  } catch {
    return [];
  }
}

/**
 * Encode movie into feature vector (deterministic)
 */
function encodeFeatures(
  movie: any,
  movieTags: Record<string, string>, // tagKey -> value
  categoricals: Categoricals
): Record<string, number> {
  const features: Record<string, number> = {};
  
  // Genres (one-hot)
  const genres = extractGenres(movie);
  for (const genre of Array.from(categoricals.genres).sort()) {
    const featureKey = `genre_${genre.toLowerCase().replace(/\s+/g, '_')}`;
    features[featureKey] = genres.some((g: string) => g.toLowerCase() === genre.toLowerCase()) ? 1 : 0;
  }
  
  // IP Type (one-hot)
  const ipType = movie.ipType || 'Original';
  for (const ip of Array.from(categoricals.ipTypes).sort()) {
    const featureKey = `ip_${ip.toLowerCase().replace(/-/g, '_').replace(/\s+/g, '_')}`;
    features[featureKey] = ip === ipType ? 1 : 0;
  }
  
  // Studio (one-hot)
  const studio = movie.studio || '';
  for (const s of Array.from(categoricals.studios).sort()) {
    const featureKey = `studio_${s.toLowerCase().replace(/\s+/g, '_')}`;
    features[featureKey] = s === studio ? 1 : 0;
  }
  
  // Distribution type (one-hot)
  const distType = movie.distributionType || 'Wide';
  for (const dt of Array.from(categoricals.distributionTypes).sort()) {
    const featureKey = `dist_${dt.toLowerCase()}`;
    features[featureKey] = dt === distType ? 1 : 0;
  }
  
  // Franchise signals
  features['franchise_present'] = movie.franchiseId ? 1 : 0;
  const seqNum = movie.sequelNumber || 0;
  features['is_sequel'] = seqNum > 1 ? 1 : 0;
  features['entry_1'] = seqNum === 1 ? 1 : 0;
  features['entry_2_3'] = (seqNum >= 2 && seqNum <= 3) ? 1 : 0;
  features['entry_4_plus'] = seqNum >= 4 ? 1 : 0;
  
  // Festival premiere
  const festival = movie.festivalPremiere || 'NONE';
  features['festival_premiere'] = (festival && festival !== 'NONE') ? 1 : 0;
  for (const fest of Array.from(categoricals.festivals).sort()) {
    const featureKey = `festival_${fest.toLowerCase()}`;
    features[featureKey] = fest === festival ? 1 : 0;
  }
  
  // Awards play signals
  features['awards_play'] = movie.awardsPlaySignals ? 1 : 0;
  
  // Tags (from MovieTag)
  // Ensure all tag keys are represented (missing = 0)
  for (const tagKey of Array.from(categoricals.tagKeys).sort()) {
    const featureKey = `tag_${tagKey}`;
    const tagValue = movieTags[tagKey];
    if (tagValue) {
      // Try to parse as number
      const numValue = parseFloat(tagValue);
      if (!isNaN(numValue)) {
        features[featureKey] = numValue;
      } else {
        // Boolean-like
        features[featureKey] = (tagValue.toLowerCase() === 'true' || tagValue === '1') ? 1 : 0;
      }
    } else {
      features[featureKey] = 0;
    }
  }
  
  return features;
}

/**
 * Build dataset from historical movies
 */
async function buildDataset(): Promise<void> {
  console.log('Building dataset v2...');
  
  // Load historical movies with outcomes
  const movies = await prisma.movie.findMany({
    where: {
      status: {
        in: ['HISTORICAL', 'RELEASED_LABELED']
      },
      outcomes: {
        some: {
          isFinal: true
        }
      }
    },
    include: {
      outcomes: {
        where: { isFinal: true },
        take: 1,
        orderBy: { snapshotDate: 'desc' }
      },
      movieTags: {
        include: {
          tag: true
        }
      }
    },
    orderBy: { id: 'asc' } // Deterministic ordering
  });
  
  if (movies.length === 0) {
    throw new Error('No historical movies with outcomes found. Seed database first.');
  }
  
  console.log(`Found ${movies.length} historical movies with outcomes`);
  
  // Collect categorical values
  const categoricals: Categoricals = {
    genres: new Set<string>(),
    ipTypes: new Set<string>(),
    studios: new Set<string>(),
    distributionTypes: new Set<string>(),
    festivals: new Set<string>(),
    tagKeys: new Set<string>()
  };
  
  for (const movie of movies) {
    // Genres
    extractGenres(movie).forEach(g => categoricals.genres.add(g));
    
    // IP types
    if (movie.ipType) categoricals.ipTypes.add(movie.ipType);
    
    // Studios
    if (movie.studio) categoricals.studios.add(movie.studio);
    
    // Distribution types
    if (movie.distributionType) categoricals.distributionTypes.add(movie.distributionType);
    
    // Festivals
    if (movie.festivalPremiere && movie.festivalPremiere !== 'NONE') {
      categoricals.festivals.add(movie.festivalPremiere);
    }
    
    // Tag keys
    movie.movieTags.forEach(mt => categoricals.tagKeys.add(mt.tag.key));
  }
  
  console.log(`Categorical values:`);
  console.log(`  Genres: ${categoricals.genres.size}`);
  console.log(`  IP Types: ${categoricals.ipTypes.size}`);
  console.log(`  Studios: ${categoricals.studios.size}`);
  console.log(`  Distribution Types: ${categoricals.distributionTypes.size}`);
  console.log(`  Festivals: ${categoricals.festivals.size}`);
  console.log(`  Tag Keys: ${categoricals.tagKeys.size}`);
  
  // Build feature vectors
  const dataset: DatasetRow[] = [];
  const allFeatureKeys = new Set<string>();
  
  for (const movie of movies) {
    // Get outcome
    const outcome = movie.outcomes[0];
    if (!outcome) {
      console.warn(`Warning: Movie ${movie.id} has no final outcome, skipping`);
      continue;
    }
    
    // Build tag map: tagKey -> value
    const movieTags: Record<string, string> = {};
    for (const mt of movie.movieTags) {
      movieTags[mt.tag.key] = mt.value;
    }
    
    // Encode features
    const features = encodeFeatures(movie, movieTags, categoricals);
    Object.keys(features).forEach(key => allFeatureKeys.add(key));
    
    // Create dataset row
    const row: DatasetRow = {
      movie_id: movie.id,
      tomatometer: outcome.tomatometer,
      ...features
    };
    
    dataset.push(row);
  }
  
  // Ensure all rows have same features (missing = 0)
  const sortedFeatureKeys = Array.from(allFeatureKeys).sort();
  for (const row of dataset) {
    for (const key of sortedFeatureKeys) {
      if (!(key in row)) {
        row[key] = 0;
      }
    }
    
    // Reorder keys deterministically
    const orderedRow: DatasetRow = {
      movie_id: row.movie_id,
      tomatometer: row.tomatometer
    };
    for (const key of sortedFeatureKeys) {
      orderedRow[key] = row[key] as number;
    }
    
    // Replace row
    Object.keys(row).forEach(k => delete row[k]);
    Object.assign(row, orderedRow);
  }
  
  // Ensure artifacts directory exists
  const artifactsDir = path.join(process.cwd(), 'ml', 'artifacts');
  if (!fs.existsSync(artifactsDir)) {
    fs.mkdirSync(artifactsDir, { recursive: true });
  }
  
  // Write dataset atomically
  const outputPath = path.join(artifactsDir, 'dataset_v2.json');
  const outputPathTmp = outputPath + '.tmp';
  
  const output = {
    version: 'v2',
    created_at: new Date().toISOString(),
    feature_keys: sortedFeatureKeys,
    dataset_size: dataset.length,
    categoricals: {
      genres: Array.from(categoricals.genres).sort(),
      ipTypes: Array.from(categoricals.ipTypes).sort(),
      studios: Array.from(categoricals.studios).sort(),
      distributionTypes: Array.from(categoricals.distributionTypes).sort(),
      festivals: Array.from(categoricals.festivals).sort(),
      tagKeys: Array.from(categoricals.tagKeys).sort()
    },
    rows: dataset
  };
  
  fs.writeFileSync(outputPathTmp, JSON.stringify(output, null, 2));
  fs.renameSync(outputPathTmp, outputPath);
  
  console.log(`\nDataset written to: ${outputPath}`);
  console.log(`Dataset size: ${dataset.length} movies`);
  console.log(`Features per row: ${sortedFeatureKeys.length}`);
  
  // Statistics
  const tomatometers = dataset.map(r => r.tomatometer);
  const minTom = Math.min(...tomatometers);
  const maxTom = Math.max(...tomatometers);
  const meanTom = tomatometers.reduce((a, b) => a + b, 0) / tomatometers.length;
  
  console.log(`Tomatometer range: ${minTom} - ${maxTom}`);
  console.log(`Tomatometer mean: ${meanTom.toFixed(1)}`);
  
  // Feature statistics
  console.log(`\nFeature summary:`);
  console.log(`  Total features: ${sortedFeatureKeys.length}`);
  console.log(`  Genre features: ${sortedFeatureKeys.filter(k => k.startsWith('genre_')).length}`);
  console.log(`  IP type features: ${sortedFeatureKeys.filter(k => k.startsWith('ip_')).length}`);
  console.log(`  Studio features: ${sortedFeatureKeys.filter(k => k.startsWith('studio_')).length}`);
  console.log(`  Tag features: ${sortedFeatureKeys.filter(k => k.startsWith('tag_')).length}`);
}

// Main execution
if (require.main === module) {
  buildDataset()
    .then(() => {
      console.log('\nDataset build completed successfully!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('Error building dataset:', error);
      process.exit(1);
    });
}

export { buildDataset };

