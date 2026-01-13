/**
 * Module 5: Learned Model Inference (TypeScript)
 * 
 * Provides TypeScript inference for learned threshold models.
 * Computes logistic probabilities directly from model artifact without calling Python.
 */

import * as fs from 'fs';
import * as path from 'path';

// Types
export type LearnedModelArtifact = {
  version: string;
  feature_names: string[];
  n_features: number;
  models: {
    [threshold: string]: {
      coefficients: number[];
      intercept: number;
      calibration?: {
        method: string;
        a: number;
        b: number;
      };
    };
  };
};

export type ThresholdProbabilities = {
  [threshold: string]: number;
};

export type BandPrediction = {
  low: number;
  high: number;
  pointEstimate?: number;
};

export type LearnedPrediction = {
  enabled: boolean;
  available: boolean;
  reason?: string;
  thresholds: ThresholdProbabilities;
  band: BandPrediction;
  pointEstimate?: number;
};

// Cache for loaded artifact
let cachedArtifact: LearnedModelArtifact | null = null;
let cachedArtifactPath: string | null = null;

/**
 * Load and parse the learned model artifact from JSON file.
 * Uses caching to avoid repeated file reads.
 */
export function loadLearnedModelArtifact(
  artifactPath?: string
): LearnedModelArtifact {
  // Use process.cwd() to get repo root, then join ml/artifacts/model_thresholds_v1.json
  const repoRoot = process.cwd();
  const defaultPath = path.join(
    repoRoot,
    'ml',
    'artifacts',
    'model_thresholds_v1.json'
  );
  const filePath = artifactPath || defaultPath;
  
  // Dev-only: log the resolved path
  if (process.env.NODE_ENV === 'development') {
    console.log(`[Learned Model] Resolved artifact path: ${path.resolve(filePath)}`);
  }

  // Return cached artifact if path matches
  if (cachedArtifact && cachedArtifactPath === filePath) {
    return cachedArtifact;
  }

  if (!fs.existsSync(filePath)) {
    throw new Error(
      `Model artifact not found at ${filePath}. Train models first with: python ml/train_thresholds.py`
    );
  }

  const content = fs.readFileSync(filePath, 'utf-8');
  const artifact = JSON.parse(content) as LearnedModelArtifact;

  // Basic validation
  if (!artifact.feature_names || artifact.feature_names.length === 0) {
    throw new Error('Model artifact missing feature_names');
  }

  if (!artifact.models || Object.keys(artifact.models).length === 0) {
    throw new Error('Model artifact missing models');
  }

  // Dev-only logging
  if (process.env.NODE_ENV === 'development') {
    console.log(`[Learned Model] Loaded artifact: ${artifact.feature_names.length} features, ${Object.keys(artifact.models).length} thresholds`);
  }

  // Cache the artifact
  cachedArtifact = artifact;
  cachedArtifactPath = filePath;

  return artifact;
}

/**
 * Compute sigmoid (logistic) function: 1 / (1 + exp(-z))
 */
function sigmoid(z: number): number {
  // Clip z to avoid overflow
  const zClipped = Math.max(-500, Math.min(500, z));
  return 1.0 / (1.0 + Math.exp(-zClipped));
}

/**
 * Compute logit function: log(p / (1 - p))
 */
function logit(p: number): number {
  // Clip probability to avoid log(0) or log(1)
  const pClipped = Math.max(1e-15, Math.min(1 - 1e-15, p));
  return Math.log(pClipped / (1 - pClipped));
}

/**
 * Apply Platt scaling calibration: sigmoid(a * logit(p) + b)
 */
function applyCalibration(
  probability: number,
  calibration: { method: string; a: number; b: number }
): number {
  if (calibration.method !== 'sigmoid') {
    // Only sigmoid calibration is supported
    return probability;
  }

  const logitP = logit(probability);
  const calibratedLogit = calibration.a * logitP + calibration.b;
  return sigmoid(calibratedLogit);
}

/**
 * Predict threshold probabilities from feature vector.
 * 
 * Computes: p_t = sigmoid(intercept_t + sum_i x_i * w_{t,i})
 * Then applies Platt scaling calibration if present.
 */
export function predictThresholdsFromFeatures(
  features: Record<string, number>,
  artifact: LearnedModelArtifact
): ThresholdProbabilities {
  // Validate feature schema
  validateFeatureSchema(features, artifact.feature_names);

  // Build feature vector in the same order as feature_names
  const featureVector = artifact.feature_names.map(
    (name) => features[name] || 0
  );

  const probabilities: ThresholdProbabilities = {};

  // Predict for each threshold
  for (const thresholdStr of Object.keys(artifact.models)) {
    const modelInfo = artifact.models[thresholdStr];

    // Compute linear combination: z = intercept + sum(x_i * w_i)
    let z = modelInfo.intercept;
    for (let i = 0; i < featureVector.length; i++) {
      z += featureVector[i] * modelInfo.coefficients[i];
    }

    // Apply sigmoid
    let prob = sigmoid(z);

    // Apply calibration if available
    if (modelInfo.calibration) {
      prob = applyCalibration(prob, modelInfo.calibration);
    }

    probabilities[thresholdStr] = prob;
  }

  return probabilities;
}

/**
 * Enforce monotonicity: P(>=90) <= P(>=80) <= ... <= P(>=50)
 * 
 * Uses cumulative minimum from highest threshold to lowest.
 */
export function enforceMonotonicity(
  probabilities: ThresholdProbabilities
): ThresholdProbabilities {
  // Get sorted thresholds (highest to lowest)
  const thresholds = Object.keys(probabilities)
    .map((t) => parseInt(t, 10))
    .sort((a, b) => b - a);

  const corrected: ThresholdProbabilities = {};
  let minSoFar = 1.0;

  for (const threshold of thresholds) {
    const thresholdStr = String(threshold);
    minSoFar = Math.min(minSoFar, probabilities[thresholdStr]);
    corrected[thresholdStr] = minSoFar;
  }

  return corrected;
}

/**
 * Predict implied score band from threshold probabilities.
 * 
 * Finds the threshold with probability closest to 0.5 (most uncertain point)
 * and creates a band around it.
 */
export function predictBandFromThresholds(
  probabilities: ThresholdProbabilities,
  bandWidth: number = 10
): BandPrediction {
  const thresholds = Object.keys(probabilities)
    .map((t) => parseInt(t, 10))
    .sort((a, b) => a - b);

  if (thresholds.length === 0) {
    // Fallback: default band
    return { low: 50, high: 70 };
  }

  // Find threshold with probability closest to 0.5
  let bestThreshold: number | null = null;
  let bestDiff = Infinity;

  for (const threshold of thresholds) {
    const thresholdStr = String(threshold);
    const prob = probabilities[thresholdStr];
    const diff = Math.abs(prob - 0.5);

    if (diff < bestDiff) {
      bestDiff = diff;
      bestThreshold = threshold;
    }
  }

  // Fallback to median threshold if no good match
  if (bestThreshold === null) {
    bestThreshold = thresholds[Math.floor(thresholds.length / 2)];
  }

  // Create band around the threshold
  const low = Math.max(0, bestThreshold - bandWidth);
  const high = Math.min(100, bestThreshold + bandWidth);

  // Compute point estimate as weighted average of thresholds
  // Weight by how close probability is to 0.5 (more weight to uncertain thresholds)
  let weightedSum = 0;
  let totalWeight = 0;

  for (const threshold of thresholds) {
    const thresholdStr = String(threshold);
    const prob = probabilities[thresholdStr];
    // Weight by uncertainty: |prob - 0.5|
    const weight = Math.abs(prob - 0.5);
    weightedSum += threshold * weight;
    totalWeight += weight;
  }

  const pointEstimate =
    totalWeight > 0 ? Math.round(weightedSum / totalWeight) : bestThreshold;

  return {
    low,
    high,
    pointEstimate,
  };
}

/**
 * Validate feature schema against artifact feature names.
 * Fails gracefully with clear error messages.
 */
export function validateFeatureSchema(
  features: Record<string, number>,
  expectedFeatureNames: string[]
): void {
  // Check for missing features (warn but don't fail - missing features default to 0)
  const missingFeatures: string[] = [];
  for (const name of expectedFeatureNames) {
    if (!(name in features)) {
      missingFeatures.push(name);
    }
  }

  if (missingFeatures.length > 0) {
    console.warn(
      `Warning: ${missingFeatures.length} features missing from input. They will default to 0.`
    );
    console.warn(`Missing features: ${missingFeatures.slice(0, 10).join(', ')}${missingFeatures.length > 10 ? '...' : ''}`);
  }

  // Check for unexpected features (warn but don't fail - they'll be ignored)
  const unexpectedFeatures: string[] = [];
  for (const name of Object.keys(features)) {
    if (!expectedFeatureNames.includes(name)) {
      unexpectedFeatures.push(name);
    }
  }

  if (unexpectedFeatures.length > 0) {
    console.warn(
      `Warning: ${unexpectedFeatures.length} unexpected features in input. They will be ignored.`
    );
    console.warn(`Unexpected features: ${unexpectedFeatures.slice(0, 10).join(', ')}${unexpectedFeatures.length > 10 ? '...' : ''}`);
  }
}

