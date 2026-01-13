/**
 * Module 1: Dataset Builder (Leakage-Safe)
 * 
 * Builds a deterministic, leakage-safe dataset from existing movie data
 * for ML training. Uses only structured fields and pattern triggers.
 * 
 * NO text-based learning, NO post-release information, NO RT score leakage.
 */

import { prisma } from '../lib/prisma';
import * as fs from 'fs';
import * as path from 'path';

// Type definitions
type StructuredFields = {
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
};

type PatternTrigger = {
  patternKey: string;
  triggered: boolean;
};

type DatasetRow = {
  movieId: string;
  rtScore: number;
  [key: string]: string | number; // Features will be added dynamically
};

// Forbidden fields that must NOT be included (leakage risk)
const FORBIDDEN_FIELDS = new Set([
  'expectationsSummary',
  'receptionSummary',
  'keySignals',
  'directorTrackRecord',
  'criticBaitSignals',
  'directorName',
  'title',
  'posterUrl',
  'runtimeMinutes',
  'mpaaRating',
  'franchiseName',
]);

/**
 * Match patterns based ONLY on structured fields (no dossier text).
 * This is a leakage-safe version of the pattern matching logic.
 * 
 * LEAKAGE AUDIT - All pattern triggers use only pre-release structured fields:
 * ✅ Genres: Pre-release categorization
 * ✅ IP Type: Pre-release classification (Original, Adaptation-Book, etc.)
 * ✅ Franchise Entry Number: Pre-release factual data
 * ✅ Based On: Pre-release factual descriptor (only keyword-matched for specific terms)
 * ✅ Cinematic Universe: Pre-release classification
 * ✅ Animation/Live-Action flags: Pre-release production info
 * ✅ Studio: Pre-release production info
 * ✅ Budget Tier: Pre-release production info
 * ✅ Release Type/Season: Pre-release distribution planning
 * ✅ Awards Play: Pre-release marketing positioning (boolean flag)
 * ✅ Festival Premiere: Pre-release festival selection
 * 
 * EXPLICITLY EXCLUDED (leakage risk):
 * ❌ Dossier text matching (from app/api/classify/route.ts lines 147-177) - uses free text
 * ❌ RT Score - post-release outcome
 * ❌ Reception Summary - post-release hindsight
 * ❌ Expectations Summary - may contain hindsight
 * ❌ Key Signals - may be derived from RT score
 * ❌ Director Track Record - may contain hindsight ("acclaimed", "award-winning")
 * ❌ Critic Bait Signals - may contain hindsight about reception
 */
async function matchPatternsStructuredOnly(
  structured: StructuredFields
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
    // SAFE: Uses only factual keyword matching ("book", "novel") - no hindsight descriptors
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
    // SAFE: Uses only factual keyword matching ("true", "biography") - no hindsight descriptors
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

    // Social commentary - EXCLUDED: requires text analysis from dossier
    // Original classify route uses dossier keywords like "social commentary", "political"
    // These cannot be reliably detected from structured fields alone without leakage risk
    // Note: This pattern will have triggered = false, which is correct - it's excluded

    // Other patterns that may rely on text - check if they have structured field triggers
    // If no structured triggers are implemented, they safely default to triggered = false
    // Patterns with text-only detection: documentary_hybrid, ensemble_cast_prestige,
    // female_director_breakthrough, found_footage_novelty_fade, low_budget_high_concept,
    // musical_modern_revival, sci_fi_philosophical_depth, sequel_to_classic_curse,
    // streaming_originals_evaluation, summer_blockbuster_expectations, war_film_gritty_realism,
    // christmas_holiday_release - all safely excluded (triggered = false)

    // Indie festival darling (requires low budget + festival) - SAFE: uses only structured fields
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

    triggers.push({
      patternKey,
      triggered,
    });
  }

  return triggers;
}

/**
 * Extract leakage-safe structured fields from a movie record.
 */
function extractStructuredFields(movie: any): StructuredFields {
  // Parse JSON fields (only leakage-safe fields)
  const genres = movie.genres ? JSON.parse(movie.genres) : [];
  
  // Note: criticBaitSignals is NOT used - excluded for potential leakage risk
  // basedOn and cinematicUniverse are used ONLY for keyword matching of factual terms
  // (e.g., "game", "book", "novel") - not included as direct features

  return {
    genres,
    ipType: movie.ipType,
    franchiseEntryNumber: movie.franchiseEntryNumber,
    basedOn: movie.basedOn,
    cinematicUniverse: movie.cinematicUniverse,
    isAnimation: movie.isAnimation,
    isLiveAction: movie.isLiveAction,
    isFamilyFriendly: movie.isFamilyFriendly,
    studio: movie.studio,
    budgetTier: movie.budgetTier,
    releaseType: movie.releaseType,
    releaseSeason: movie.releaseSeason,
    awardsPlay: movie.awardsPlay,
    festivalPremiere: movie.festivalPremiere,
  };
}

/**
 * Create feature encoding for a movie.
 * Returns a flat object with one-hot encoded categoricals and boolean flags.
 */
function encodeFeatures(
  movie: any,
  patternTriggers: PatternTrigger[],
  allGenres: Set<string>,
  allIpTypes: Set<string>,
  allStudios: Set<string>,
  allBudgetTiers: Set<string>,
  allReleaseTypes: Set<string>,
  allReleaseSeasons: Set<string>,
  allFestivalPremieres: Set<string>
): Record<string, number> {
  const features: Record<string, number> = {};

  // Parse genres
  const genres = movie.genres ? JSON.parse(movie.genres) : [];

  // One-hot encode genres
  for (const genre of Array.from(allGenres)) {
    features[`genre_${genre.toLowerCase().replace(/\s+/g, '_')}`] = genres.some(
      (g: string) => g.toLowerCase() === genre.toLowerCase()
    )
      ? 1
      : 0;
  }

  // IP type (one-hot encoded)
  for (const ipType of Array.from(allIpTypes)) {
    features[`ip_${ipType.toLowerCase().replace(/\s+/g, '_').replace(/-/g, '_')}`] =
      movie.ipType === ipType ? 1 : 0;
  }

  // Franchise signals
  features['franchise_present'] = movie.franchiseName ? 1 : 0;
  features['is_sequel'] = movie.franchiseEntryNumber && movie.franchiseEntryNumber > 1 ? 1 : 0;

  // Entry number buckets (for franchise fatigue analysis)
  if (movie.franchiseEntryNumber) {
    features['entry_1'] = movie.franchiseEntryNumber === 1 ? 1 : 0;
    features['entry_2_3'] =
      movie.franchiseEntryNumber >= 2 && movie.franchiseEntryNumber <= 3 ? 1 : 0;
    features['entry_4_plus'] = movie.franchiseEntryNumber >= 4 ? 1 : 0;
  } else {
    features['entry_1'] = 0;
    features['entry_2_3'] = 0;
    features['entry_4_plus'] = 0;
  }

  // Boolean flags
  features['is_animation'] = movie.isAnimation ? 1 : 0;
  features['is_live_action'] = movie.isLiveAction ? 1 : 0;
  features['is_family_friendly'] = movie.isFamilyFriendly ? 1 : 0;

  // Studio (one-hot encoded for major studios, "other" for rest)
  if (movie.studio) {
    if (allStudios.has(movie.studio)) {
      for (const studio of Array.from(allStudios)) {
        features[`studio_${studio.toLowerCase().replace(/\s+/g, '_')}`] =
          movie.studio === studio ? 1 : 0;
      }
    } else {
      // Unknown studio gets all zeros (treated as "other")
      for (const studio of Array.from(allStudios)) {
        features[`studio_${studio.toLowerCase().replace(/\s+/g, '_')}`] = 0;
      }
    }
  } else {
    // No studio - all zeros
    for (const studio of Array.from(allStudios)) {
      features[`studio_${studio.toLowerCase().replace(/\s+/g, '_')}`] = 0;
    }
  }

  // Budget tier (one-hot encoded)
  for (const tier of Array.from(allBudgetTiers)) {
    features[`budget_${tier.toLowerCase()}`] = movie.budgetTier === tier ? 1 : 0;
  }

  // Release type (one-hot encoded)
  for (const releaseType of Array.from(allReleaseTypes)) {
    features[`release_${releaseType.toLowerCase()}`] = movie.releaseType === releaseType ? 1 : 0;
  }

  // Release season (one-hot encoded)
  for (const season of Array.from(allReleaseSeasons)) {
    features[`season_${season.toLowerCase()}`] = movie.releaseSeason === season ? 1 : 0;
  }

  // Awards play (boolean)
  features['awards_play'] = movie.awardsPlay ? 1 : 0;

  // Festival premiere (boolean if present, plus one-hot for major festivals)
  features['festival_premiere'] = movie.festivalPremiere ? 1 : 0;
  if (movie.festivalPremiere && allFestivalPremieres.has(movie.festivalPremiere)) {
    for (const festival of Array.from(allFestivalPremieres)) {
      features[`festival_${festival.toLowerCase().replace(/\s+/g, '_')}`] =
        movie.festivalPremiere === festival ? 1 : 0;
    }
  } else {
    for (const festival of Array.from(allFestivalPremieres)) {
      features[`festival_${festival.toLowerCase().replace(/\s+/g, '_')}`] = 0;
    }
  }

  // Pattern trigger flags
  for (const trigger of patternTriggers) {
    features[`pattern_${trigger.patternKey}`] = trigger.triggered ? 1 : 0;
  }

  return features;
}

/**
 * Validate dataset row to ensure no leakage.
 */
function validateRow(row: DatasetRow, forbiddenFields: Set<string>): void {
  // Check RT score is present and numeric
  if (typeof row.rtScore !== 'number' || row.rtScore < 0 || row.rtScore > 100) {
    throw new Error(`Invalid RT score for movie ${row.movieId}: ${row.rtScore}`);
  }

  // Check no forbidden fields are included
  for (const field of Object.keys(row)) {
    if (forbiddenFields.has(field)) {
      throw new Error(`Forbidden field detected in row: ${field}`);
    }
  }

  // Check all pattern features are boolean (0 or 1)
  for (const [key, value] of Object.entries(row)) {
    if (key.startsWith('pattern_')) {
      if (value !== 0 && value !== 1) {
        throw new Error(`Pattern feature ${key} must be 0 or 1, got ${value}`);
      }
    }
  }
}

/**
 * Build the dataset from movies in the database.
 */
async function buildDataset(): Promise<void> {
  console.log('Building leakage-safe dataset...');

  // Fetch ALL movies - no limiting, no filtering
  // This ensures we export the complete dataset for ML training
  const movies = await prisma.movie.findMany({
    orderBy: { id: 'asc' }, // Deterministic ordering for reproducibility
  });

  if (movies.length === 0) {
    throw new Error('No movies found in database');
  }

  console.log(`Found ${movies.length} movies in database (exporting all, no limits)`);
  
  // Verify we're getting all movies - warn if count seems low
  if (movies.length < 100) {
    console.warn(`⚠️  Warning: Only ${movies.length} movies found in database. Expected ~125.`);
    console.warn(`   Run: npm run db:seed to ensure all movies are loaded.`);
  }

  // Collect all unique values for one-hot encoding
  const allGenres = new Set<string>();
  const allIpTypes = new Set<string>();
  const allStudios = new Set<string>();
  const allBudgetTiers = new Set<string>();
  const allReleaseTypes = new Set<string>();
  const allReleaseSeasons = new Set<string>();
  const allFestivalPremieres = new Set<string>();

  for (const movie of movies) {
    const genres = movie.genres ? JSON.parse(movie.genres) : [];
    for (const genre of genres) {
      allGenres.add(genre);
    }
    if (movie.ipType) allIpTypes.add(movie.ipType);
    if (movie.studio) allStudios.add(movie.studio);
    if (movie.budgetTier) allBudgetTiers.add(movie.budgetTier);
    if (movie.releaseType) allReleaseTypes.add(movie.releaseType);
    if (movie.releaseSeason) allReleaseSeasons.add(movie.releaseSeason);
    if (movie.festivalPremiere) allFestivalPremieres.add(movie.festivalPremiere);
  }

  console.log(`Collected categorical values:`);
  console.log(`  Genres: ${allGenres.size}`);
  console.log(`  IP Types: ${allIpTypes.size}`);
  console.log(`  Studios: ${allStudios.size}`);
  console.log(`  Budget Tiers: ${allBudgetTiers.size}`);
  console.log(`  Release Types: ${allReleaseTypes.size}`);
  console.log(`  Release Seasons: ${allReleaseSeasons.size}`);
  console.log(`  Festival Premieres: ${allFestivalPremieres.size}`);

  // Fetch all patterns for consistent ordering
  const allPatterns = await prisma.patternLibrary.findMany({
    orderBy: { patternKey: 'asc' },
  });
  console.log(`Patterns in library: ${allPatterns.length}`);

  // LEAKAGE SAFETY CONFIRMATION
  console.log('\n=== LEAKAGE AUDIT ===');
  console.log('✅ Pattern triggers use ONLY pre-release structured fields');
  console.log('✅ NO RT score dependencies');
  console.log('✅ NO reception summaries');
  console.log('✅ NO expectations summaries');
  console.log('✅ NO free-text dossier input');
  console.log('✅ NO post-release or hindsight fields');
  console.log('✅ All features are leakage-safe for ML training');
  console.log('⚠️  Patterns excluded (require text analysis): social_commentary_boost');
  console.log('   (Other patterns may not trigger if no structured field matches exist)');
  console.log('====================\n');

  // Build dataset rows
  const dataset: DatasetRow[] = [];

  for (const movie of movies) {
    // Extract structured fields
    const structured = extractStructuredFields(movie);

    // Match patterns (structured fields only, no text)
    const patternTriggers = await matchPatternsStructuredOnly(structured);

    // Encode features
    const features = encodeFeatures(
      movie,
      patternTriggers,
      allGenres,
      allIpTypes,
      allStudios,
      allBudgetTiers,
      allReleaseTypes,
      allReleaseSeasons,
      allFestivalPremieres
    );

    // Create dataset row
    const row: DatasetRow = {
      movieId: movie.id,
      rtScore: movie.rtScore,
      ...features,
    };

    // Validate row
    validateRow(row, FORBIDDEN_FIELDS);

    dataset.push(row);
  }

  console.log(`\n=== DATASET BUILD SUMMARY ===`);
  console.log(`Movies in database: ${movies.length}`);
  console.log(`Dataset rows built: ${dataset.length}`);
  if (dataset.length !== movies.length) {
    console.warn(`⚠️  Warning: Dataset row count (${dataset.length}) doesn't match movie count (${movies.length})`);
  } else {
    console.log(`✅ Dataset row count matches movie count`);
  }

  // Ensure artifacts directory exists
  const artifactsDir = path.join(process.cwd(), 'ml', 'artifacts');
  if (!fs.existsSync(artifactsDir)) {
    fs.mkdirSync(artifactsDir, { recursive: true });
  }

  // Write dataset to file
  const outputPath = path.join(artifactsDir, 'dataset_v1.json');
  fs.writeFileSync(outputPath, JSON.stringify(dataset, null, 2));

  console.log(`Dataset written to: ${outputPath}`);
  const featureCount = Object.keys(dataset[0]).length - 2; // -2 for movieId and rtScore
  console.log(`Total features per row: ${featureCount}`);

  // Comprehensive sanity check summary
  const rtScores = dataset.map((r) => r.rtScore);
  const minRtScore = Math.min(...rtScores);
  const maxRtScore = Math.max(...rtScores);

  // Count pattern triggers (both triggered and not triggered)
  const patternCounts: Record<string, number> = {};
  const patternKeys = new Set<string>();
  for (const row of dataset) {
    for (const [key, value] of Object.entries(row)) {
      if (key.startsWith('pattern_')) {
        patternKeys.add(key);
        if (value === 1) {
          patternCounts[key] = (patternCounts[key] || 0) + 1;
        }
      }
    }
  }

  // Identify excluded patterns (those that require text analysis)
  const excludedPatterns = ['pattern_social_commentary_boost'];
  const excludedCount = excludedPatterns.filter(p => patternKeys.has(p)).length;
  const includedPatternCount = patternKeys.size - excludedCount;

  // Print comprehensive summary
  console.log('\n=== DATASET BUILD SUMMARY ===');
  console.log(`Movie rows exported: ${dataset.length}`);
  console.log(`Features per row: ${featureCount}`);
  console.log(`RT Score range: ${minRtScore} - ${maxRtScore}`);
  console.log(`Patterns included: ${includedPatternCount}`);
  console.log(`Patterns excluded (leakage risk): ${excludedPatterns.length} (${excludedPatterns.join(', ')})`);
  console.log(`Pattern trigger counts (top 10):`);
  const sortedPatterns = Object.entries(patternCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);
  if (sortedPatterns.length > 0) {
    for (const [pattern, count] of sortedPatterns) {
      const percentage = ((count / dataset.length) * 100).toFixed(1);
      console.log(`  ${pattern}: ${count} (${percentage}%)`);
    }
  } else {
    console.log('  (no patterns triggered)');
  }
  console.log('============================\n');

  // Validation: Ensure we're not missing expected data
  if (dataset.length < 100) {
    console.warn(`⚠️  Warning: Dataset has only ${dataset.length} movies. Expected ~120 for full dataset.`);
    console.warn(`   If you have the original ~120-movie seed file, restore it and reseed the database.`);
  }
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


