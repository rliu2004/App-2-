/**
 * Inference library for Rotten Tomatoes Tomatometer Prediction
 * 
 * Loads trained model artifacts and runs predictions with interpretability.
 */

import * as fs from 'fs';
import * as path from 'path';
import { prisma } from './prisma';

// Types
export type ModelArtifact = {
  version: string;
  created_at: string;
  feature_names: string[];
  thresholds: number[];
  training_params: any;
  models: {
    [threshold: string]: {
      threshold: number;
      coefficients: number[];
      intercept: number;
      calibration: {
        method: string;
        base_coef?: number[];
        base_intercept?: number;
        a?: number;
        b?: number;
      };
    };
  };
  metrics: any;
  dataset_info: any;
};

export type PredictionResult = {
  thresholds: { [threshold: number]: number }; // {60: 0.85, 70: 0.72, ...}
  band_probs: {
    '<60': number;
    '60-69': number;
    '70-79': number;
    '80-89': number;
    '>=90': number;
  };
  top_drivers: Array<{
    label: string;
    direction: 'positive' | 'negative';
    contribution: number;
    feature_key: string;
  }>;
  feature_vector: { [key: string]: number };
};

let cachedArtifact: ModelArtifact | null = null;
let cachedArtifactPath: string | null = null;

/**
 * Load model artifact from file
 */
function loadModelArtifact(artifactPath: string): ModelArtifact {
  if (cachedArtifact && cachedArtifactPath === artifactPath) {
    return cachedArtifact;
  }

  if (!fs.existsSync(artifactPath)) {
    throw new Error(`Model artifact not found at ${artifactPath}. Train model first.`);
  }

  const content = fs.readFileSync(artifactPath, 'utf-8');
  const artifact = JSON.parse(content) as ModelArtifact;

  // Validate
  if (!artifact.feature_names || artifact.feature_names.length === 0) {
    throw new Error('Model artifact missing feature_names');
  }
  if (!artifact.models || Object.keys(artifact.models).length === 0) {
    throw new Error('Model artifact missing models');
  }

  cachedArtifact = artifact;
  cachedArtifactPath = artifactPath;
  return artifact;
}

/**
 * Compute sigmoid (logistic function)
 */
function sigmoid(x: number): number {
  return 1.0 / (1.0 + Math.exp(-x));
}

/**
 * Compute logit (inverse sigmoid)
 */
function logit(p: number): number {
  const clipped = Math.max(1e-15, Math.min(1 - 1e-15, p));
  return Math.log(clipped / (1 - clipped));
}

/**
 * Apply Platt scaling calibration
 */
function applyCalibration(p: number, calibration: any): number {
  if (!calibration || calibration.method !== 'sigmoid') {
    return p;
  }

  if (calibration.a !== undefined && calibration.b !== undefined) {
    // Platt scaling: sigmoid(a * logit(p) + b)
    const logit_p = logit(p);
    const calibrated_logit = calibration.a * logit_p + calibration.b;
    return sigmoid(calibrated_logit);
  }

  return p;
}

/**
 * Encode movie into feature vector (deterministic, same as dataset builder)
 */
function encodeMovie(movie: any, featureNames: string[]): { [key: string]: number } {
  const features: { [key: string]: number } = {};
  
  // Initialize all features to 0
  for (const name of featureNames) {
    features[name] = 0;
  }

  // Parse genres
  const genres = movie.genres ? (typeof movie.genres === 'string' ? JSON.parse(movie.genres) : movie.genres) : [];
  
  // Encode features based on feature names
  for (const featureName of featureNames) {
    if (featureName.startsWith('genre_')) {
      const genre = featureName.replace('genre_', '').replace(/_/g, ' ');
      features[featureName] = genres.some((g: string) => g.toLowerCase() === genre.toLowerCase()) ? 1 : 0;
    } else if (featureName.startsWith('ip_')) {
      const ipType = featureName.replace('ip_', '').replace(/_/g, '-');
      features[featureName] = (movie.ipType || 'Original') === ipType ? 1 : 0;
    } else if (featureName.startsWith('studio_')) {
      const studio = featureName.replace('studio_', '').replace(/_/g, ' ');
      features[featureName] = (movie.studio || '') === studio ? 1 : 0;
    } else if (featureName.startsWith('dist_')) {
      const distType = featureName.replace('dist_', '');
      features[featureName] = (movie.distributionType || 'Wide') === distType ? 1 : 0;
    } else if (featureName === 'franchise_present') {
      features[featureName] = movie.franchiseId ? 1 : 0;
    } else if (featureName === 'is_sequel') {
      features[featureName] = (movie.sequelNumber || 0) > 1 ? 1 : 0;
    } else if (featureName === 'entry_1') {
      features[featureName] = (movie.sequelNumber || 0) === 1 ? 1 : 0;
    } else if (featureName === 'entry_2_3') {
      const seq = movie.sequelNumber || 0;
      features[featureName] = (seq >= 2 && seq <= 3) ? 1 : 0;
    } else if (featureName === 'entry_4_plus') {
      features[featureName] = (movie.sequelNumber || 0) >= 4 ? 1 : 0;
    } else if (featureName.startsWith('festival_')) {
      const festival = featureName.replace('festival_', '').toUpperCase();
      features[featureName] = (movie.festivalPremiere || 'NONE') === festival ? 1 : 0;
    } else if (featureName === 'festival_premiere') {
      features[featureName] = (movie.festivalPremiere && movie.festivalPremiere !== 'NONE') ? 1 : 0;
    } else if (featureName === 'awards_play') {
      features[featureName] = movie.awardsPlaySignals ? 1 : 0;
    } else if (featureName.startsWith('tag_')) {
      // Tag features - get from movieTags
      const tagKey = featureName.replace('tag_', '');
      const movieTag = movie.movieTags?.find((mt: any) => mt.tag?.key === tagKey);
      if (movieTag) {
        const value = parseFloat(movieTag.value);
        features[featureName] = isNaN(value) ? (movieTag.value.toLowerCase() === 'true' || movieTag.value === '1' ? 1 : 0) : value;
      }
    }
  }

  return features;
}

/**
 * Predict threshold probabilities
 */
function predictThresholds(
  featureVector: number[],
  artifact: ModelArtifact
): { [threshold: number]: number } {
  const results: { [threshold: number]: number } = {};

  for (const [threshStr, modelData] of Object.entries(artifact.models)) {
    const threshold = parseInt(threshStr);
    const { coefficients, intercept, calibration } = modelData;

    // Compute logit: dot(coef, features) + intercept
    let logit = intercept;
    for (let i = 0; i < Math.min(coefficients.length, featureVector.length); i++) {
      logit += coefficients[i] * featureVector[i];
    }

    // Apply sigmoid to get probability
    let prob = sigmoid(logit);

    // Apply calibration (Platt scaling)
    prob = applyCalibration(prob, calibration);

    results[threshold] = Math.max(0, Math.min(1, prob));
  }

  // Enforce monotonicity: P(>=90) <= P(>=80) <= P(>=70) <= P(>=60)
  const sortedThresh = Object.keys(results).map(Number).sort((a, b) => b - a);
  let minProb = 1.0;
  for (const thresh of sortedThresh) {
    minProb = Math.min(minProb, results[thresh]);
    results[thresh] = minProb;
  }

  return results;
}

/**
 * Compute band probabilities from threshold probabilities
 */
function computeBandProbs(thresholdProbs: { [threshold: number]: number }): PredictionResult['band_probs'] {
  const p60 = thresholdProbs[60] || 0;
  const p70 = thresholdProbs[70] || 0;
  const p80 = thresholdProbs[80] || 0;
  const p90 = thresholdProbs[90] || 0;

  // Band probabilities:
  // <60: 1 - P(>=60)
  // 60-69: P(>=60) - P(>=70)
  // 70-79: P(>=70) - P(>=80)
  // 80-89: P(>=80) - P(>=90)
  // >=90: P(>=90)

  return {
    '<60': Math.max(0, Math.min(1, 1 - p60)),
    '60-69': Math.max(0, Math.min(1, p60 - p70)),
    '70-79': Math.max(0, Math.min(1, p70 - p80)),
    '80-89': Math.max(0, Math.min(1, p80 - p90)),
    '>=90': Math.max(0, Math.min(1, p90)),
  };
}

/**
 * Compute feature contributions for interpretability
 */
function computeContributions(
  featureVector: number[],
  featureNames: string[],
  artifact: ModelArtifact,
  threshold: number = 70 // Use threshold 70 for contribution analysis
): Array<{ label: string; direction: 'positive' | 'negative'; contribution: number; feature_key: string }> {
  const modelData = artifact.models[threshold.toString()];
  if (!modelData) {
    return [];
  }

  const { coefficients } = modelData;
  const contributions: Array<{ label: string; direction: 'positive' | 'negative'; contribution: number; feature_key: string }> = [];

  for (let i = 0; i < Math.min(coefficients.length, featureVector.length, featureNames.length); i++) {
    const coef = coefficients[i];
    const value = featureVector[i];
    const contribution = coef * value;

    if (Math.abs(contribution) > 1e-6) { // Only include non-trivial contributions
      contributions.push({
        feature_key: featureNames[i],
        label: getFeatureLabel(featureNames[i]),
        direction: contribution > 0 ? 'positive' : 'negative',
        contribution: contribution,
      });
    }
  }

  // Sort by absolute contribution
  contributions.sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));

  return contributions.slice(0, 10); // Top 10 drivers
}

/**
 * Get human-readable label for a feature
 */
function getFeatureLabel(featureKey: string): string {
  if (featureKey.startsWith('genre_')) {
    return `Genre: ${featureKey.replace('genre_', '').replace(/_/g, ' ')}`;
  } else if (featureKey.startsWith('ip_')) {
    return `IP Type: ${featureKey.replace('ip_', '').replace(/_/g, '-')}`;
  } else if (featureKey.startsWith('studio_')) {
    return `Studio: ${featureKey.replace('studio_', '').replace(/_/g, ' ')}`;
  } else if (featureKey.startsWith('tag_')) {
    return `Tag: ${featureKey.replace('tag_', '')}`;
  } else if (featureKey.startsWith('festival_')) {
    return `Festival: ${featureKey.replace('festival_', '').replace(/_/g, ' ')}`;
  }
  return featureKey.replace(/_/g, ' ');
}

/**
 * Main prediction function
 */
export async function predict(
  movie: any,
  modelRun: any
): Promise<PredictionResult> {
  // Load artifact from model run
  const artifactPaths = JSON.parse(modelRun.artifactPaths || '[]');
  if (artifactPaths.length === 0) {
    throw new Error('Model run has no artifact paths');
  }

  // Use first artifact (should be model_v2.json)
  const artifactPath = path.join(process.cwd(), artifactPaths[0]);
  const artifact = loadModelArtifact(artifactPath);

  // Encode movie into feature vector
  const featureVector = encodeMovie(movie, artifact.feature_names);
  const featureArray = artifact.feature_names.map(name => featureVector[name] || 0);

  // Predict threshold probabilities
  const thresholdProbs = predictThresholds(featureArray, artifact);

  // Compute band probabilities
  const bandProbs = computeBandProbs(thresholdProbs);

  // Compute top drivers
  const topDrivers = computeContributions(featureArray, artifact.feature_names, artifact);

  return {
    thresholds: thresholdProbs,
    band_probs: bandProbs,
    top_drivers: topDrivers,
    feature_vector: featureVector,
  };
}

