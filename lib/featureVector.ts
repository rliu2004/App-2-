/**
 * Module 5: Feature Vector Builder (Leakage-Safe)
 * 
 * Builds feature vectors from structured movie fields for learned model inference.
 * Uses the same allowlist logic as Module 1 dataset builder (ml/build_dataset.ts).
 * 
 * IMPORTANT: Only uses structured fields, NO text/dossier-based features.
 */

import { prisma } from './prisma';

// Type for structured fields from classify request
export type StructuredFieldsForFeatures = {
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
};

// Type for pattern triggers
export type PatternTrigger = {
  patternKey: string;
  triggered: boolean;
};

/**
 * Match patterns based ONLY on structured fields (no dossier text).
 * This replicates the leakage-safe pattern matching from ml/build_dataset.ts
 */
async function matchPatternsStructuredOnly(
  structured: StructuredFieldsForFeatures
): Promise<PatternTrigger[]> {
  const patterns = await prisma.patternLibrary.findMany({
    orderBy: { patternKey: 'asc' },
  });

  const triggers: PatternTrigger[] = [];

  for (const pattern of patterns) {
    let triggered = false;
    const patternKey = pattern.patternKey;

    // Game adaptation
    if (patternKey === 'game_adaptation_penalty') {
      if (
        structured.basedOn?.toLowerCase().includes('game') ||
        structured.ipType === 'Adaptation-Game'
      ) {
        triggered = true;
      }
    }

    // Late franchise fatigue
    if (patternKey === 'late_franchise_fatigue') {
      if (structured.franchiseEntryNumber && structured.franchiseEntryNumber >= 4) {
        triggered = true;
      }
    }

    // Book adaptation
    if (patternKey === 'book_adaptation_prestige') {
      if (
        structured.ipType === 'Adaptation-Book' ||
        structured.basedOn?.toLowerCase().includes('book') ||
        structured.basedOn?.toLowerCase().includes('novel')
      ) {
        triggered = true;
      }
    }

    // Comic/superhero
    if (patternKey === 'comic_book_superhero_saturation') {
      if (structured.ipType === 'Adaptation-Comic' || structured.cinematicUniverse) {
        triggered = true;
      }
    }

    // Horror
    if (patternKey === 'horror_genre_ceiling') {
      if (structured.genres?.some((g) => g.toLowerCase().includes('horror'))) {
        triggered = true;
      }
    }

    // Comedy
    if (patternKey === 'comedy_critics_difficulty') {
      if (structured.genres?.some((g) => g.toLowerCase().includes('comedy'))) {
        triggered = true;
      }
    }

    // Festival premiere
    if (patternKey === 'festival_premiere_boost') {
      if (structured.festivalPremiere) {
        triggered = true;
      }
    }

    // Reboot/remake
    if (patternKey === 'reboot_curse') {
      if (structured.ipType === 'Adaptation-Remake' || structured.ipType === 'Reboot') {
        triggered = true;
      }
    }

    // Animation
    if (patternKey === 'animated_family_boost') {
      if (
        structured.genres?.some((g) => g.toLowerCase().includes('animation')) ||
        structured.genres?.some((g) => g.toLowerCase().includes('animated')) ||
        structured.isAnimation
      ) {
        triggered = true;
      }
    }

    // True story
    if (patternKey === 'true_story_dramatization') {
      if (
        structured.ipType === 'Adaptation-TrueStory' ||
        structured.basedOn?.toLowerCase().includes('true') ||
        structured.basedOn?.toLowerCase().includes('biography')
      ) {
        triggered = true;
      }
    }

    // Awards play
    if (patternKey === 'auteur_prestige_boost' || patternKey === 'biopic_oscar_bait') {
      if (structured.awardsPlay === true) {
        triggered = true;
      }
    }

    // Indie festival darling
    if (patternKey === 'indie_festival_darling') {
      if (
        structured.budgetTier?.toLowerCase().includes('micro') ||
        structured.budgetTier?.toLowerCase().includes('low')
      ) {
        if (structured.festivalPremiere) {
          triggered = true;
        }
      }
    }

    // Patterns that require text analysis are excluded (triggered = false)
    // This includes: social_commentary_boost, documentary_hybrid, etc.

    triggers.push({
      patternKey,
      triggered,
    });
  }

  return triggers;
}

/**
 * Build feature vector from structured fields.
 * Returns a feature map aligned to artifact.featureNames.
 * 
 * This replicates the encoding logic from ml/build_dataset.ts
 */
export async function buildFeatureVectorForLearnedModel(
  structured: StructuredFieldsForFeatures,
  featureNames: string[]
): Promise<Record<string, number>> {
  // Initialize all features to 0
  const features: Record<string, number> = {};
  for (const name of featureNames) {
    features[name] = 0;
  }

  // Match patterns (structured fields only, no text)
  const patternTriggers = await matchPatternsStructuredOnly(structured);

  // Get all unique categorical values from feature names (for one-hot encoding)
  const allGenres = new Set<string>();
  const allIpTypes = new Set<string>();
  const allStudios = new Set<string>();
  const allBudgetTiers = new Set<string>();
  const allReleaseTypes = new Set<string>();
  const allReleaseSeasons = new Set<string>();
  const allFestivalPremieres = new Set<string>();

  // Extract categorical values from feature names
  for (const name of featureNames) {
    if (name.startsWith('genre_')) {
      allGenres.add(name.replace('genre_', '').replace(/_/g, ' '));
    } else if (name.startsWith('ip_')) {
      allIpTypes.add(name.replace('ip_', '').replace(/_/g, '-'));
    } else if (name.startsWith('studio_')) {
      allStudios.add(name.replace('studio_', '').replace(/_/g, ' '));
    } else if (name.startsWith('budget_')) {
      allBudgetTiers.add(name.replace('budget_', ''));
    } else if (name.startsWith('release_')) {
      allReleaseTypes.add(name.replace('release_', ''));
    } else if (name.startsWith('season_')) {
      allReleaseSeasons.add(name.replace('season_', ''));
    } else if (name.startsWith('festival_')) {
      allFestivalPremieres.add(name.replace('festival_', '').replace(/_/g, ' '));
    }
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
  } else {
    if (features.hasOwnProperty('entry_1')) features['entry_1'] = 0;
    if (features.hasOwnProperty('entry_2_3')) features['entry_2_3'] = 0;
    if (features.hasOwnProperty('entry_4_plus')) features['entry_4_plus'] = 0;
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

  // Studio (one-hot encoded)
  if (structured.studio) {
    const featureKey = `studio_${structured.studio.toLowerCase().replace(/\s+/g, '_')}`;
    if (features.hasOwnProperty(featureKey)) {
      features[featureKey] = 1;
    }
  }

  // Budget tier (one-hot encoded)
  if (structured.budgetTier) {
    const featureKey = `budget_${structured.budgetTier.toLowerCase()}`;
    if (features.hasOwnProperty(featureKey)) {
      features[featureKey] = 1;
    }
  }

  // Release type (one-hot encoded)
  if (structured.releaseType) {
    const featureKey = `release_${structured.releaseType.toLowerCase()}`;
    if (features.hasOwnProperty(featureKey)) {
      features[featureKey] = 1;
    }
  }

  // Release season (one-hot encoded)
  if (structured.releaseSeason) {
    const featureKey = `season_${structured.releaseSeason.toLowerCase()}`;
    if (features.hasOwnProperty(featureKey)) {
      features[featureKey] = 1;
    }
  }

  // Awards play (boolean)
  if (features.hasOwnProperty('awards_play')) {
    features['awards_play'] = structured.awardsPlay ? 1 : 0;
  }

  // Festival premiere (boolean if present, plus one-hot for major festivals)
  if (features.hasOwnProperty('festival_premiere')) {
    features['festival_premiere'] = structured.festivalPremiere ? 1 : 0;
  }
  if (structured.festivalPremiere) {
    const featureKey = `festival_${structured.festivalPremiere.toLowerCase().replace(/\s+/g, '_')}`;
    if (features.hasOwnProperty(featureKey)) {
      features[featureKey] = 1;
    }
  }

  // Pattern trigger flags
  for (const trigger of patternTriggers) {
    const featureKey = `pattern_${trigger.patternKey}`;
    if (features.hasOwnProperty(featureKey)) {
      features[featureKey] = trigger.triggered ? 1 : 0;
    }
  }

  return features;
}

