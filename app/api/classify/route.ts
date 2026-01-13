import { NextRequest, NextResponse } from 'next/server';
import * as path from 'path';
import { prisma } from '@/lib/prisma';
import {
  loadModelArtifact,
  buildFeatureVector,
  generateReasoning,
  type ReasoningResult,
} from '@/lib/reasoning';
import {
  loadLearnedModelArtifact,
  predictThresholdsFromFeatures,
  enforceMonotonicity,
  predictBandFromThresholds,
  type LearnedPrediction,
} from '@/lib/learnedModel';
import {
  buildFeatureVectorForLearnedModel,
  type StructuredFieldsForFeatures,
} from '@/lib/featureVector';

// Feature flags
const USE_LEARNED_REASONING = process.env.USE_LEARNED_REASONING === 'true';
const USE_LEARNED_MODEL = process.env.USE_LEARNED_MODEL === 'true';

type StructuredFields = {
  title?: string;
  year?: number | null;
  genres?: string[];
  director_name?: string;
  studio?: string;
  ip_type?: string;
  franchise_name?: string | null;
  entry_number?: number | null;
  based_on?: string | null;
  cinematic_universe?: string | null;
  budget_tier?: string;
  release_type?: string;
  release_season?: string;
  awards_play?: 'yes' | 'no' | 'unknown';
  festival_premiere?: string | null;
  critic_bait_signals?: string[];
};

type PatternMatch = {
  patternKey: string;
  name: string;
  score: number;
  evidence: {
    structured: string[];
    dossier: string[];
  };
  direction: string;
  magnitude: string;
};

function getMagnitudeValue(magnitude: string): number {
  const mag = magnitude.toLowerCase();
  if (mag.includes('small')) return 4.5; // (3-6)
  if (mag.includes('medium')) return 9.5; // (7-12)
  if (mag.includes('large')) return 16.5; // (13-20)
  return 4.5; // default small
}

function matchPatterns(
  structured: StructuredFields,
  dossierText: string
): Promise<PatternMatch[]> {
  return new Promise(async (resolve) => {
    const patterns = await prisma.patternLibrary.findMany();
    const matches: PatternMatch[] = [];
    const dossierLower = dossierText.toLowerCase();

    for (const pattern of patterns) {
      let score = 0;
      const evidence = { structured: [] as string[], dossier: [] as string[] };

      // Hard rules from structured fields
      const patternKey = pattern.patternKey;

      // Game adaptation
      if (patternKey === 'game_adaptation_penalty') {
        if (structured.based_on?.toLowerCase().includes('game') || structured.ip_type === 'Adaptation-Game') {
          score += 50;
          evidence.structured.push('Video game adaptation detected');
        }
      }

      // Late franchise fatigue
      if (patternKey === 'late_franchise_fatigue') {
        if (structured.entry_number && structured.entry_number >= 4) {
          score += 40 + (structured.entry_number - 4) * 5;
          evidence.structured.push(`Franchise entry #${structured.entry_number}`);
        }
      }

      // Book adaptation
      if (patternKey === 'book_adaptation_prestige') {
        if (structured.ip_type === 'Adaptation-Book' || structured.based_on?.toLowerCase().includes('book') || structured.based_on?.toLowerCase().includes('novel')) {
          score += 35;
          evidence.structured.push('Book adaptation detected');
        }
      }

      // Comic/superhero
      if (patternKey === 'comic_book_superhero_saturation') {
        if (structured.ip_type === 'Adaptation-Comic' || structured.cinematic_universe) {
          score += 30;
          evidence.structured.push('Comic book/superhero adaptation');
        }
      }

      // Horror
      if (patternKey === 'horror_genre_ceiling') {
        if (structured.genres?.some(g => g.toLowerCase().includes('horror'))) {
          score += 30;
          evidence.structured.push('Horror genre');
        }
      }

      // Comedy
      if (patternKey === 'comedy_critics_difficulty') {
        if (structured.genres?.some(g => g.toLowerCase().includes('comedy'))) {
          score += 25;
          evidence.structured.push('Comedy genre');
        }
      }

      // Festival premiere
      if (patternKey === 'festival_premiere_boost') {
        if (structured.festival_premiere) {
          score += 40;
          evidence.structured.push(`Festival premiere: ${structured.festival_premiere}`);
        }
      }

      // Reboot/remake
      if (patternKey === 'reboot_curse') {
        if (structured.ip_type === 'Adaptation-Remake' || structured.ip_type === 'Reboot') {
          score += 30;
          evidence.structured.push('Remake/reboot detected');
        }
      }

      // Animation
      if (patternKey === 'animated_family_boost') {
        if (structured.genres?.some(g => g.toLowerCase().includes('animation')) || structured.genres?.some(g => g.toLowerCase().includes('animated'))) {
          score += 35;
          evidence.structured.push('Animation detected');
        }
      }

      // True story
      if (patternKey === 'true_story_dramatization') {
        if (structured.ip_type === 'Adaptation-TrueStory' || structured.based_on?.toLowerCase().includes('true') || structured.based_on?.toLowerCase().includes('biography')) {
          score += 30;
          evidence.structured.push('True story/biopic');
        }
      }

      // Awards play
      if (patternKey === 'auteur_prestige_boost' || patternKey === 'biopic_oscar_bait') {
        if (structured.awards_play === 'yes') {
          score += 25;
          evidence.structured.push('Awards play positioning');
        }
      }

      // Dossier text keyword matching (soft rules)
      const dossierKeywords: Record<string, string[]> = {
        game_adaptation_penalty: ['video game', 'game adaptation', 'based on the game', 'from the game'],
        late_franchise_fatigue: ['sequel', 'franchise fatigue', 'entry', 'part 4', 'part 5', 'part 6'],
        book_adaptation_prestige: ['based on the novel', 'adapted from the book', 'literary adaptation'],
        comic_book_superhero_saturation: ['superhero', 'comic book', 'mcu', 'dceu', 'dcu', 'marvel', 'dc'],
        horror_genre_ceiling: ['horror', 'scary', 'thriller', 'elevated horror'],
        comedy_critics_difficulty: ['comedy', 'funny', 'comedic', 'humor'],
        festival_premiere_boost: ['cannes', 'sundance', 'toronto', 'venice', 'berlin', 'tiff', 'sxsw', 'festival', 'premiere'],
        reboot_curse: ['remake', 'reboot', 'reimagining', 'retelling'],
        animated_family_boost: ['animated', 'animation', 'pixar', 'disney animation'],
        true_story_dramatization: ['true story', 'based on true events', 'biopic', 'real life'],
        social_commentary_boost: ['social commentary', 'relevant', 'timely', 'current events', 'political'],
        auteur_prestige_boost: ['auteur', 'visionary director', 'artistic', 'prestige', 'acclaimed director'],
        indie_festival_darling: ['indie', 'independent', 'low budget', 'breakout', 'darling'],
        biopic_oscar_bait: ['oscar', 'awards', 'biopic', 'biographical'],
      };

      if (dossierKeywords[patternKey]) {
        for (const keyword of dossierKeywords[patternKey]) {
          if (dossierLower.includes(keyword)) {
            score += 15;
            const context = dossierText.substring(
              Math.max(0, dossierLower.indexOf(keyword) - 30),
              Math.min(dossierText.length, dossierLower.indexOf(keyword) + keyword.length + 30)
            );
            evidence.dossier.push(`"...${context}..."`);
            break; // Only count once per pattern
          }
        }
      }

      // Boost for related patterns if main pattern triggered
      if (score > 0) {
        const related = JSON.parse(pattern.relatedPatterns);
        for (const relatedKey of related) {
          const relatedMatch = matches.find(m => m.patternKey === relatedKey);
          if (relatedMatch) {
            score += 5;
          }
        }
      }

      if (score > 0) {
        matches.push({
          patternKey: pattern.patternKey,
          name: pattern.name,
          score,
          evidence,
          direction: pattern.typicalDirection,
          magnitude: pattern.typicalMagnitude,
        });
      }
    }

    // Sort by score descending
    matches.sort((a, b) => b.score - a.score);
    resolve(matches.slice(0, 8)); // Top 8
  });
}

function predictScore(matches: PatternMatch[]): { point: number; low: number; high: number } {
  let baseline = 65; // Default baseline

  // Adjust baseline based on genre/IP type patterns
  const hasGameAdaptation = matches.some(m => m.patternKey === 'game_adaptation_penalty');
  const hasAnimation = matches.some(m => m.patternKey === 'animated_family_boost');
  const hasHorror = matches.some(m => m.patternKey === 'horror_genre_ceiling');
  const hasComedy = matches.some(m => m.patternKey === 'comedy_critics_difficulty');

  if (hasAnimation) baseline = 75;
  if (hasHorror) baseline = 50;
  if (hasComedy) baseline = 55;
  if (hasGameAdaptation) baseline = 40;

  let adjustment = 0;
  for (const match of matches) {
    const magValue = getMagnitudeValue(match.magnitude);
    if (match.direction === 'Boost') {
      adjustment += magValue;
    } else if (match.direction === 'Penalty') {
      adjustment -= magValue;
    }
    // "Depends" doesn't adjust baseline
  }

  const point = Math.round(Math.max(0, Math.min(100, baseline + adjustment)));
  const range = 12; // Typical range
  const low = Math.max(0, point - range);
  const high = Math.min(100, point + range);

  return { point, low, high };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { structured_fields, dossier_text } = body;

    if (!structured_fields && !dossier_text) {
      return NextResponse.json(
        { error: 'Either structured_fields or dossier_text required' },
        { status: 400 }
      );
    }

    // Match patterns
    const matchedPatterns = await matchPatterns(structured_fields || {}, dossier_text || '');

    // Predict score
    const scoreRange = predictScore(matchedPatterns);

    // Generate top drivers
    const topDrivers = matchedPatterns.slice(0, 5).map(m => `${m.name}: ${m.evidence.structured.join(', ')}`);

    // Generate counterfactuals
    const counterfactuals = [
      'If test screenings are poor, reduce by 10-15 points',
      'If Cannes/Venice competition buzz is strong, increase by 8-12 points',
      'If early reviews mention "messy" or "uneven", reduce by 5-10 points',
      'If festival standing ovation reported, increase by 5-8 points',
      'If word-of-mouth is weak, reduce by 8-12 points',
    ];

    // Generate learned model predictions if flag is enabled
    let learnedPrediction: LearnedPrediction | null = null;
    
    if (USE_LEARNED_MODEL) {
      learnedPrediction = {
        enabled: true,
        available: false,
        thresholds: {},
        band: { low: 0, high: 0 },
      };
      
      try {
        const learnedArtifact = loadLearnedModelArtifact();
        
        // Debug logging (only when flag is ON)
        if (process.env.NODE_ENV === 'development') {
          console.log(`[Learned Model] Artifact loaded: ${learnedArtifact.feature_names.length} features, ${Object.keys(learnedArtifact.models).length} thresholds`);
        }
        
        // Convert structured fields to format expected by feature vector builder
        const normalizedFields: StructuredFieldsForFeatures = {
          genres: structured_fields?.genres || [],
          ipType: structured_fields?.ip_type || undefined,
          franchiseEntryNumber: structured_fields?.entry_number || null,
          basedOn: structured_fields?.based_on || null,
          cinematicUniverse: structured_fields?.cinematic_universe || null,
          isAnimation: structured_fields?.genres?.some(g => 
            g.toLowerCase().includes('animation') || g.toLowerCase().includes('animated')
          ) || false,
          isLiveAction: true, // Default
          isFamilyFriendly: structured_fields?.genres?.some(g => 
            g.toLowerCase().includes('family')
          ) || false,
          studio: structured_fields?.studio || null,
          budgetTier: structured_fields?.budget_tier || undefined,
          releaseType: structured_fields?.release_type || undefined,
          releaseSeason: structured_fields?.release_season || undefined,
          awardsPlay: structured_fields?.awards_play === 'yes',
          festivalPremiere: structured_fields?.festival_premiere || null,
          franchiseName: structured_fields?.franchise_name || null,
        };
        
        // Build feature vector (leakage-safe, structured fields only)
        const featureMap = await buildFeatureVectorForLearnedModel(
          normalizedFields,
          learnedArtifact.feature_names
        );
        
        // Predict threshold probabilities
        let thresholdProbs = predictThresholdsFromFeatures(
          featureMap,
          learnedArtifact
        );
        
        // Enforce monotonicity
        thresholdProbs = enforceMonotonicity(thresholdProbs);
        
        // Predict band from thresholds
        const band = predictBandFromThresholds(thresholdProbs);
        
        // Success - learned prediction is available
        learnedPrediction.available = true;
        learnedPrediction.thresholds = thresholdProbs;
        learnedPrediction.band = band;
        learnedPrediction.pointEstimate = band.pointEstimate;
      } catch (error: any) {
        // Handle different error types gracefully
        const errorMessage = error?.message || 'Unknown error';
        
        if (errorMessage.includes('not found') || errorMessage.includes('Missing model artifact')) {
          learnedPrediction.reason = 'Missing model artifact. Run python ml/train_thresholds.py';
          console.warn('[Learned Model] Unavailable: Model artifact not found');
          console.warn(`[Learned Model] Expected path: ${path.join(process.cwd(), 'ml', 'artifacts', 'model_thresholds_v1.json')}`);
        } else if (errorMessage.includes('Feature') && (errorMessage.includes('mismatch') || errorMessage.includes('ordering'))) {
          learnedPrediction.reason = 'Feature schema mismatch. Regenerate model artifact with: python ml/train_thresholds.py';
          console.warn('Learned model unavailable: Feature schema mismatch');
        } else {
          learnedPrediction.reason = `Learned model prediction failed: ${errorMessage}`;
          // Log concise error message
          const shortError = errorMessage.length > 100 ? errorMessage.substring(0, 100) + '...' : errorMessage;
          console.warn(`Learned model unavailable: ${shortError}`);
        }
        
        // Continue without learned prediction - don't crash the request
      }
    }

    // Generate learned reasoning if flag is enabled
    let reasoning: ReasoningResult | null = null;
    let reasoningStatus: {
      enabled: boolean;
      available: boolean;
      reason?: string;
    } | null = null;
    
    if (USE_LEARNED_REASONING) {
      reasoningStatus = {
        enabled: true,
        available: false,
      };
      
      // If both flags are on and learned model is available, use learned threshold
      let reasoningThreshold = 80; // Default
      if (USE_LEARNED_MODEL && learnedPrediction?.available && learnedPrediction.thresholds) {
        // Select threshold with highest probability >= 0.5, or default to 80
        const sortedThresholds = Object.keys(learnedPrediction.thresholds)
          .map(t => parseInt(t, 10))
          .sort((a, b) => b - a);
        
        for (const thresh of sortedThresholds) {
          if (learnedPrediction.thresholds[String(thresh)] >= 0.5) {
            reasoningThreshold = thresh;
            break;
          }
        }
      }
      
      try {
        const modelArtifact = loadModelArtifact();
        
        // Debug logging (only when flag is ON)
        if (process.env.NODE_ENV === 'development') {
          console.log(`[Reasoning] Artifact loaded: ${modelArtifact.feature_names.length} features, ${Object.keys(modelArtifact.models).length} thresholds`);
        }
        
        // Convert structured fields to format expected by buildFeatureVector
        const normalizedFields = {
          genres: structured_fields?.genres || [],
          ipType: structured_fields?.ip_type || undefined,
          franchiseEntryNumber: structured_fields?.entry_number || null,
          basedOn: structured_fields?.based_on || null,
          cinematicUniverse: structured_fields?.cinematic_universe || null,
          isAnimation: structured_fields?.genres?.some(g => 
            g.toLowerCase().includes('animation') || g.toLowerCase().includes('animated')
          ) || false,
          isLiveAction: true, // Default, can be inferred
          isFamilyFriendly: structured_fields?.genres?.some(g => 
            g.toLowerCase().includes('family')
          ) || false,
          studio: structured_fields?.studio || null,
          budgetTier: structured_fields?.budget_tier || undefined,
          releaseType: structured_fields?.release_type || undefined,
          releaseSeason: structured_fields?.release_season || undefined,
          awardsPlay: structured_fields?.awards_play === 'yes',
          festivalPremiere: structured_fields?.festival_premiere || null,
          franchiseName: structured_fields?.franchise_name || null,
        };
        
        // Extract pattern triggers from matched patterns
        const patternTriggers = matchedPatterns.map(m => ({
          patternKey: m.patternKey,
          triggered: true,
        }));
        
        // Build feature vector (same as learned model if both flags are on)
        const featureVector = buildFeatureVector(
          normalizedFields,
          modelArtifact.feature_names,
          patternTriggers
        );
        
        // Generate reasoning with selected threshold
        reasoning = generateReasoning(
          featureVector,
          modelArtifact.feature_names,
          modelArtifact,
          reasoningThreshold
        );
        
        // Success - reasoning is available
        reasoningStatus.available = true;
      } catch (error: any) {
        // Handle different error types gracefully
        const errorMessage = error?.message || 'Unknown error';
        
        if (errorMessage.includes('not found') || errorMessage.includes('Missing model artifact')) {
          reasoningStatus.reason = 'Missing model artifact. Run python ml/train_thresholds.py';
          console.warn('Reasoning unavailable: Model artifact not found');
        } else if (errorMessage.includes('Feature ordering') || errorMessage.includes('mismatch')) {
          reasoningStatus.reason = 'Feature ordering mismatch. Regenerate model artifact with: python ml/train_thresholds.py';
          console.warn('Reasoning unavailable: Feature ordering mismatch');
        } else if (errorMessage.includes('Threshold') && errorMessage.includes('not found')) {
          reasoningStatus.reason = 'Model artifact missing required threshold. Regenerate with: python ml/train_thresholds.py';
          console.warn('Reasoning unavailable: Missing threshold in artifact');
        } else {
          reasoningStatus.reason = `Reasoning generation failed: ${errorMessage}`;
          // Log concise error message (no huge dumps)
          const shortError = errorMessage.length > 100 ? errorMessage.substring(0, 100) + '...' : errorMessage;
          console.warn(`Reasoning unavailable: ${shortError}`);
        }
        
        // Continue without reasoning - don't crash the request
        reasoning = null;
      }
    }

    // Persist results
    const dossier = await prisma.dossier.create({
      data: {
        structuredFields: JSON.stringify(structured_fields || {}),
        dossierText: dossier_text || '',
      },
    });

    const run = await prisma.dossierRun.create({
      data: {
        dossierId: dossier.id,
        triggeredPatterns: JSON.stringify(matchedPatterns),
        predictedPoint: scoreRange.point,
        predictedLow: scoreRange.low,
        predictedHigh: scoreRange.high,
        topDrivers: JSON.stringify(topDrivers),
        counterfactuals: JSON.stringify(counterfactuals),
      },
    });

    const response: any = {
      patterns: matchedPatterns,
      scoreRange,
      topDrivers,
      counterfactuals,
      runId: run.id,
    };
    
    // Add learned prediction if flag is enabled
    if (USE_LEARNED_MODEL) {
      response.learnedPrediction = learnedPrediction;
    }
    // When flag is off, no learnedPrediction field is added
    // This ensures backward compatibility
    
    // Add reasoning and status if flag is enabled
    if (USE_LEARNED_REASONING) {
      response.reasoningStatus = reasoningStatus;
      if (reasoning) {
        response.reasoning = reasoning;
      }
    }
    // When flag is off, no reasoning or reasoningStatus fields are added
    // This ensures backward compatibility
    
    return NextResponse.json(response);
  } catch (error) {
    console.error('Error classifying:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}


