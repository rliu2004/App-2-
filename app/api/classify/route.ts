import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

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

    return NextResponse.json({
      patterns: matchedPatterns,
      scoreRange,
      topDrivers,
      counterfactuals,
      runId: run.id,
    });
  } catch (error) {
    console.error('Error classifying:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}


