/**
 * Module 4: Human-Readable Reasoning Generator
 * 
 * Generates interpretable explanations for ML model predictions using
 * learned coefficients and feature values. No black-box explainers.
 */

import * as fs from 'fs';
import * as path from 'path';

// Types
export type ModelArtifact = {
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

export type FeatureContribution = {
  feature: string;
  contribution: number;
  featureValue: number;
  coefficient: number;
};

export type Driver = {
  feature: string;
  contribution: number;
  explanation: string;
};

export type ReasoningResult = {
  positiveDrivers: Driver[];
  negativeDrivers: Driver[];
  summaryText: string;
  threshold: number;
  probability: number;
};

// Constants
const MIN_CONTRIBUTION_THRESHOLD = 0.01; // Ignore contributions smaller than this
const TOP_N_DRIVERS = 3;

/**
 * Load model artifact from JSON file.
 */
export function loadModelArtifact(artifactPath?: string): ModelArtifact {
  // Use process.cwd() to get repo root, then join ml/artifacts/model_thresholds_v1.json
  const repoRoot = process.cwd();
  const defaultPath = path.join(repoRoot, 'ml', 'artifacts', 'model_thresholds_v1.json');
  const filePath = artifactPath || defaultPath;
  
  // Dev-only: log the resolved path
  if (process.env.NODE_ENV === 'development') {
    console.log(`[Reasoning] Resolved artifact path: ${path.resolve(filePath)}`);
  }
  
  if (!fs.existsSync(filePath)) {
    throw new Error(`Model artifact not found at ${filePath}. Train models first with: python ml/train_thresholds.py`);
  }
  
  const content = fs.readFileSync(filePath, 'utf-8');
  const artifact = JSON.parse(content) as ModelArtifact;
  
  // Basic validation
  if (!artifact.feature_names || artifact.feature_names.length === 0) {
    throw new Error('Model artifact missing feature_names');
  }
  
  if (!artifact.models || Object.keys(artifact.models).length === 0) {
    throw new Error('Model artifact missing models');
  }
  
  // Check if required threshold exists
  if (!artifact.models['80']) {
    throw new Error('Model artifact missing required threshold 80');
  }
  
  // Dev-only logging
  if (process.env.NODE_ENV === 'development') {
    console.log(`[Reasoning] Loaded artifact: ${artifact.feature_names.length} features, ${Object.keys(artifact.models).length} thresholds`);
  }
  
  return artifact;
}

/**
 * Validate feature ordering between expected and artifact feature names.
 * Throws an error if mismatch is detected.
 */
export function validateFeatureOrdering(
  expectedFeatureNames: string[],
  artifactFeatureNames: string[]
): void {
  if (expectedFeatureNames.length !== artifactFeatureNames.length) {
    throw new Error(
      `Feature ordering mismatch: Expected ${expectedFeatureNames.length} features, ` +
      `artifact has ${artifactFeatureNames.length}. Regenerate model artifact with: python ml/train_thresholds.py`
    );
  }
  
  for (let i = 0; i < expectedFeatureNames.length; i++) {
    if (expectedFeatureNames[i] !== artifactFeatureNames[i]) {
      throw new Error(
        `Feature ordering mismatch at index ${i}: Expected "${expectedFeatureNames[i]}", ` +
        `got "${artifactFeatureNames[i]}". Regenerate model artifact with: python ml/train_thresholds.py`
      );
    }
  }
}

/**
 * Build feature vector from structured movie fields.
 * This replicates the encoding logic from ml/build_dataset.ts
 */
export function buildFeatureVector(
  structured: {
    genres?: string[];
    ipType?: string;
    franchiseEntryNumber?: number | null;
    basedOn?: string | null;
    cinematicUniverse?: string | null;
    isAnimation?: boolean;
    isLiveAction?: boolean;
    isFamilyFriendly?: boolean;
    studio?: string | null;
    budgetTier?: string;
    releaseType?: string;
    releaseSeason?: string;
    awardsPlay?: boolean;
    festivalPremiere?: string | null;
    franchiseName?: string | null;
  },
  featureNames: string[],
  patternTriggers?: Array<{ patternKey: string; triggered: boolean }>
): number[] {
  const features: Record<string, number> = {};
  
  // Initialize all features to 0
  for (const name of featureNames) {
    features[name] = 0;
  }
  
  // Encode genres (one-hot)
  const genres = structured.genres || [];
  for (const genre of genres) {
    const featureKey = `genre_${genre.toLowerCase().replace(/\s+/g, '_')}`;
    if (features.hasOwnProperty(featureKey)) {
      features[featureKey] = 1;
    }
  }
  
  // Encode IP type (one-hot)
  if (structured.ipType) {
    const featureKey = `ip_${structured.ipType.toLowerCase().replace(/\s+/g, '_').replace(/-/g, '_')}`;
    if (features.hasOwnProperty(featureKey)) {
      features[featureKey] = 1;
    }
  }
  
  // Franchise signals
  if (features.hasOwnProperty('franchise_present')) {
    features['franchise_present'] = structured.franchiseName ? 1 : 0;
  }
  if (features.hasOwnProperty('is_sequel')) {
    features['is_sequel'] = structured.franchiseEntryNumber && structured.franchiseEntryNumber > 1 ? 1 : 0;
  }
  
  // Entry number buckets
  if (structured.franchiseEntryNumber) {
    if (features.hasOwnProperty('entry_1')) {
      features['entry_1'] = structured.franchiseEntryNumber === 1 ? 1 : 0;
    }
    if (features.hasOwnProperty('entry_2_3')) {
      features['entry_2_3'] = structured.franchiseEntryNumber >= 2 && structured.franchiseEntryNumber <= 3 ? 1 : 0;
    }
    if (features.hasOwnProperty('entry_4_plus')) {
      features['entry_4_plus'] = structured.franchiseEntryNumber >= 4 ? 1 : 0;
    }
  }
  
  // Boolean flags
  if (features.hasOwnProperty('is_animation')) {
    features['is_animation'] = structured.isAnimation ? 1 : 0;
  }
  if (features.hasOwnProperty('is_live_action')) {
    features['is_live_action'] = structured.isLiveAction ? 1 : 0;
  }
  if (features.hasOwnProperty('is_family_friendly')) {
    features['is_family_friendly'] = structured.isFamilyFriendly ? 1 : 0;
  }
  
  // Studio (one-hot)
  if (structured.studio) {
    const featureKey = `studio_${structured.studio.toLowerCase().replace(/\s+/g, '_')}`;
    if (features.hasOwnProperty(featureKey)) {
      features[featureKey] = 1;
    }
  }
  
  // Budget tier
  if (structured.budgetTier) {
    const featureKey = `budget_${structured.budgetTier.toLowerCase()}`;
    if (features.hasOwnProperty(featureKey)) {
      features[featureKey] = 1;
    }
  }
  
  // Release type
  if (structured.releaseType) {
    const featureKey = `release_${structured.releaseType.toLowerCase()}`;
    if (features.hasOwnProperty(featureKey)) {
      features[featureKey] = 1;
    }
  }
  
  // Release season
  if (structured.releaseSeason) {
    const featureKey = `season_${structured.releaseSeason.toLowerCase()}`;
    if (features.hasOwnProperty(featureKey)) {
      features[featureKey] = 1;
    }
  }
  
  // Awards play
  if (features.hasOwnProperty('awards_play')) {
    features['awards_play'] = structured.awardsPlay ? 1 : 0;
  }
  
  // Festival premiere
  if (features.hasOwnProperty('festival_premiere')) {
    features['festival_premiere'] = structured.festivalPremiere ? 1 : 0;
  }
  if (structured.festivalPremiere) {
    const featureKey = `festival_${structured.festivalPremiere.toLowerCase().replace(/\s+/g, '_')}`;
    if (features.hasOwnProperty(featureKey)) {
      features[featureKey] = 1;
    }
  }
  
  // Pattern triggers
  if (patternTriggers) {
    for (const trigger of patternTriggers) {
      const featureKey = `pattern_${trigger.patternKey}`;
      if (features.hasOwnProperty(featureKey)) {
        features[featureKey] = trigger.triggered ? 1 : 0;
      }
    }
  }
  
  // Return feature vector in the same order as featureNames
  return featureNames.map(name => features[name] || 0);
}

/**
 * Compute per-feature contributions for a given threshold.
 */
export function computeContributions(
  featureVector: number[],
  featureNames: string[],
  modelArtifact: ModelArtifact,
  threshold: number
): FeatureContribution[] {
  const thresholdStr = String(threshold);
  const modelInfo = modelArtifact.models[thresholdStr];
  
  if (!modelInfo) {
    throw new Error(`Threshold ${threshold} not found in model artifact`);
  }
  
  if (featureVector.length !== featureNames.length) {
    throw new Error(
      `Feature vector length ${featureVector.length} doesn't match feature names length ${featureNames.length}`
    );
  }
  
  if (featureVector.length !== modelInfo.coefficients.length) {
    throw new Error(
      `Feature vector length ${featureVector.length} doesn't match model coefficients length ${modelInfo.coefficients.length}`
    );
  }
  
  const contributions: FeatureContribution[] = [];
  
  for (let i = 0; i < featureVector.length; i++) {
    const featureValue = featureVector[i];
    const coefficient = modelInfo.coefficients[i];
    const contribution = featureValue * coefficient;
    
    // Only include if contribution is significant
    if (Math.abs(contribution) >= MIN_CONTRIBUTION_THRESHOLD) {
      contributions.push({
        feature: featureNames[i],
        contribution,
        featureValue,
        coefficient,
      });
    }
  }
  
  // Sort by absolute contribution (descending)
  contributions.sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
  
  return contributions;
}

/**
 * Collapse related features into human-readable concepts.
 */
function collapseFeatures(contributions: FeatureContribution[]): Driver[] {
  const drivers: Driver[] = [];
  const processed = new Set<string>();
  
  // Group related features
  const genreFeatures: FeatureContribution[] = [];
  const studioFeatures: FeatureContribution[] = [];
  const franchiseFeatures: FeatureContribution[] = [];
  const patternFeatures: FeatureContribution[] = [];
  const otherFeatures: FeatureContribution[] = [];
  
  for (const contrib of contributions) {
    if (processed.has(contrib.feature)) continue;
    
    if (contrib.feature.startsWith('genre_')) {
      genreFeatures.push(contrib);
    } else if (contrib.feature.startsWith('studio_')) {
      studioFeatures.push(contrib);
    } else if (contrib.feature.startsWith('franchise_') || contrib.feature.startsWith('entry_') || contrib.feature === 'is_sequel') {
      franchiseFeatures.push(contrib);
    } else if (contrib.feature.startsWith('pattern_')) {
      patternFeatures.push(contrib);
    } else {
      otherFeatures.push(contrib);
    }
  }
  
  // Collapse animation + family friendly
  const hasAnimation = contributions.find(c => c.feature === 'is_animation' && c.featureValue > 0);
  const hasFamilyFriendly = contributions.find(c => c.feature === 'is_family_friendly' && c.featureValue > 0);
  const animationGenre = genreFeatures.find(c => c.feature === 'genre_animation' && c.featureValue > 0);
  
  if (hasAnimation && hasFamilyFriendly && animationGenre) {
    const totalContribution = (hasAnimation.contribution || 0) + 
                             (hasFamilyFriendly.contribution || 0) + 
                             (animationGenre.contribution || 0);
    if (Math.abs(totalContribution) >= MIN_CONTRIBUTION_THRESHOLD) {
      drivers.push({
        feature: 'animated_family_film',
        contribution: totalContribution,
        explanation: 'Animated family film',
      });
      processed.add('is_animation');
      processed.add('is_family_friendly');
      if (animationGenre) {
        processed.add(animationGenre.feature);
      }
    }
  } else {
    // Add individual features if not collapsed
    if (hasAnimation && !processed.has('is_animation')) {
      drivers.push({
        feature: hasAnimation.feature,
        contribution: hasAnimation.contribution,
        explanation: 'Animation',
      });
      processed.add('is_animation');
    }
    if (hasFamilyFriendly && !processed.has('is_family_friendly')) {
      drivers.push({
        feature: hasFamilyFriendly.feature,
        contribution: hasFamilyFriendly.contribution,
        explanation: 'Family-friendly',
      });
      processed.add('is_family_friendly');
    }
    if (animationGenre && !processed.has(animationGenre.feature)) {
      drivers.push({
        feature: animationGenre.feature,
        contribution: animationGenre.contribution,
        explanation: 'Animation genre',
      });
      processed.add(animationGenre.feature);
    }
  }
  
  // Collapse Disney/Pixar studios
  const disneyStudio = studioFeatures.find(c => c.feature.includes('disney') && c.featureValue > 0);
  const pixarStudio = studioFeatures.find(c => c.feature.includes('pixar') && c.featureValue > 0);
  
  if (disneyStudio && pixarStudio) {
    const totalContribution = (disneyStudio.contribution || 0) + (pixarStudio.contribution || 0);
    if (Math.abs(totalContribution) >= MIN_CONTRIBUTION_THRESHOLD) {
      drivers.push({
        feature: 'disney_pixar_studio',
        contribution: totalContribution,
        explanation: 'Disney/Pixar studio strength',
      });
      processed.add(disneyStudio.feature);
      processed.add(pixarStudio.feature);
    }
  } else if (disneyStudio) {
    drivers.push({
      feature: disneyStudio.feature,
      contribution: disneyStudio.contribution,
      explanation: `Disney studio track record`,
    });
    processed.add(disneyStudio.feature);
  } else if (pixarStudio) {
    drivers.push({
      feature: pixarStudio.feature,
      contribution: pixarStudio.contribution,
      explanation: `Pixar studio track record`,
    });
    processed.add(pixarStudio.feature);
  }
  
  // Collapse sequel + late franchise
  const isSequel = franchiseFeatures.find(c => c.feature === 'is_sequel' && c.featureValue > 0);
  const lateFranchise = franchiseFeatures.find(c => c.feature === 'entry_4_plus' && c.featureValue > 0);
  
  if (isSequel && lateFranchise) {
    const totalContribution = (isSequel.contribution || 0) + (lateFranchise.contribution || 0);
    if (Math.abs(totalContribution) >= MIN_CONTRIBUTION_THRESHOLD) {
      drivers.push({
        feature: 'late_franchise_sequel',
        contribution: totalContribution,
        explanation: 'Late-franchise sequel',
      });
      processed.add('is_sequel');
      processed.add('entry_4_plus');
    }
  }
  
  // Add remaining significant features
  for (const contrib of contributions) {
    if (processed.has(contrib.feature)) continue;
    
    // Generate human-readable explanation
    let explanation = '';
    if (contrib.feature.startsWith('genre_')) {
      const genre = contrib.feature.replace('genre_', '').replace(/_/g, ' ');
      explanation = `${genre.charAt(0).toUpperCase() + genre.slice(1)} genre`;
    } else if (contrib.feature.startsWith('studio_')) {
      const studio = contrib.feature.replace('studio_', '').replace(/_/g, ' ');
      explanation = `${studio.charAt(0).toUpperCase() + studio.slice(1)} studio track record`;
    } else if (contrib.feature.startsWith('pattern_')) {
      const pattern = contrib.feature.replace('pattern_', '').replace(/_/g, ' ');
      explanation = pattern.replace(/\b\w/g, l => l.toUpperCase());
    } else if (contrib.feature === 'awards_play') {
      explanation = 'Awards season positioning';
    } else if (contrib.feature === 'festival_premiere') {
      explanation = 'Festival premiere';
    } else if (contrib.feature.startsWith('budget_')) {
      const tier = contrib.feature.replace('budget_', '');
      explanation = `${tier.charAt(0).toUpperCase() + tier.slice(1)} budget tier`;
    } else {
      explanation = contrib.feature.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
    }
    
    drivers.push({
      feature: contrib.feature,
      contribution: contrib.contribution,
      explanation,
    });
  }
  
  // Sort by absolute contribution
  drivers.sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
  
  return drivers;
}

/**
 * Generate summary text from drivers.
 */
function generateSummaryText(
  positiveDrivers: Driver[],
  negativeDrivers: Driver[],
  threshold: number,
  probability: number
): string {
  const parts: string[] = [];
  
  if (probability >= 0.5) {
    parts.push(`This movie is likely to score above ${threshold}`);
  } else {
    parts.push(`This movie is unlikely to score above ${threshold}`);
  }
  
  if (positiveDrivers.length > 0) {
    const topPositive = positiveDrivers[0];
    if (positiveDrivers.length > 1) {
      const secondPositive = positiveDrivers[1];
      parts.push(`primarily due to ${topPositive.explanation.toLowerCase()} and ${secondPositive.explanation.toLowerCase()}`);
    } else {
      parts.push(`primarily due to ${topPositive.explanation.toLowerCase()}`);
    }
  }
  
  if (negativeDrivers.length > 0 && positiveDrivers.length > 0) {
    parts.push(`These positives outweigh`);
    if (negativeDrivers.length > 1) {
      parts.push(`modest ${negativeDrivers[0].explanation.toLowerCase()}-related downside`);
    } else {
      parts.push(`modest downside from ${negativeDrivers[0].explanation.toLowerCase()}`);
    }
  } else if (negativeDrivers.length > 0) {
    parts.push(`primarily due to ${negativeDrivers[0].explanation.toLowerCase()}`);
  }
  
  return parts.join(' ') + '.';
}

/**
 * Generate reasoning for a movie prediction.
 */
export function generateReasoning(
  featureVector: number[],
  featureNames: string[],
  modelArtifact: ModelArtifact,
  threshold: number = 80
): ReasoningResult {
  // Compute contributions
  const contributions = computeContributions(featureVector, featureNames, modelArtifact, threshold);
  
  // Separate positive and negative
  const positiveContributions = contributions.filter(c => c.contribution > 0);
  const negativeContributions = contributions.filter(c => c.contribution < 0);
  
  // Collapse related features
  const allDrivers = collapseFeatures(contributions);
  const positiveDrivers = allDrivers.filter(d => d.contribution > 0).slice(0, TOP_N_DRIVERS);
  const negativeDrivers = allDrivers.filter(d => d.contribution < 0).slice(0, TOP_N_DRIVERS);
  
  // Compute probability (simplified - just for summary text)
  const modelInfo = modelArtifact.models[String(threshold)];
  let z = modelInfo.intercept;
  for (let i = 0; i < featureVector.length; i++) {
    z += featureVector[i] * modelInfo.coefficients[i];
  }
  const probability = 1.0 / (1.0 + Math.exp(-z));
  
  // Apply calibration if available
  let calibratedProbability = probability;
  if (modelInfo.calibration && modelInfo.calibration.method === 'sigmoid') {
    const logit = Math.log(probability / (1 - probability));
    const calibratedLogit = modelInfo.calibration.a * logit + modelInfo.calibration.b;
    calibratedProbability = 1.0 / (1.0 + Math.exp(-calibratedLogit));
  }
  
  // Generate summary
  const summaryText = generateSummaryText(positiveDrivers, negativeDrivers, threshold, calibratedProbability);
  
  return {
    positiveDrivers,
    negativeDrivers,
    summaryText,
    threshold,
    probability: calibratedProbability,
  };
}

