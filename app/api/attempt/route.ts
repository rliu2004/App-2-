import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { movie_id, selected_band, threshold_predictions, one_sentence_justification } = body;

    // Validation
    if (!movie_id || !selected_band || !threshold_predictions || !one_sentence_justification) {
      return NextResponse.json(
        { error: 'Missing required fields: movie_id, selected_band, threshold_predictions, one_sentence_justification' },
        { status: 400 }
      );
    }

    if (one_sentence_justification.length > 200) {
      return NextResponse.json(
        { error: 'justification must be 200 characters or less' },
        { status: 400 }
      );
    }

    if (!selected_band.low || selected_band.high === undefined) {
      return NextResponse.json(
        { error: 'selected_band must have low and high properties' },
        { status: 400 }
      );
    }

    // Get the movie
    const movie = await prisma.movie.findUnique({
      where: { id: movie_id },
    });

    if (!movie) {
      return NextResponse.json({ error: 'Movie not found' }, { status: 404 });
    }

    const actualScore = movie.rtScore;

    // Process threshold predictions and determine correctness
    const thresholdResults: Array<{
      threshold: number;
      predictedYes: boolean;
      actualYes: boolean;
      correct: boolean;
    }> = [];

    let correctCount = 0;
    let totalCount = 0;

    for (const [thresholdStr, predictedYes] of Object.entries(threshold_predictions)) {
      const threshold = parseInt(thresholdStr);
      const actualYes = actualScore >= threshold;
      const correct = predictedYes === actualYes;
      
      thresholdResults.push({
        threshold,
        predictedYes: Boolean(predictedYes),
        actualYes,
        correct,
      });

      if (correct) correctCount++;
      totalCount++;
    }

    // Create the attempt
    const attempt = await prisma.attempt.create({
      data: {
        movieId: movie_id,
        actualScore,
        selectedBandLow: selected_band.low,
        selectedBandHigh: selected_band.high,
        thresholdCorrect: correctCount,
        thresholdTotal: totalCount,
        oneSentenceJustification: one_sentence_justification,
        // Legacy fields set to null
        guessedScore: null,
        absoluteError: null,
        signedError: null,
        confidence: null,
      },
    });

    // Create threshold records
    for (const result of thresholdResults) {
      await prisma.attemptThreshold.create({
        data: {
          attemptId: attempt.id,
          threshold: result.threshold,
          predictedYes: result.predictedYes,
          actualYes: result.actualYes,
          correct: result.correct,
        },
      });
    }

    // Get patterns used for this movie
    const keySignals = JSON.parse(movie.keySignals || '[]') as string[];
    const patterns = await prisma.patternLibrary.findMany({
      where: {
        patternKey: { in: keySignals },
      },
    });

    const patternsWithParsed = patterns.map((p) => ({
      ...p,
      examples: JSON.parse(p.examples),
      counterexamples: JSON.parse(p.counterexamples),
      relatedPatterns: JSON.parse(p.relatedPatterns),
    }));

    // Calculate boundary miss (how many thresholds off)
    const sortedThresholds = thresholdResults.sort((a, b) => b.threshold - a.threshold);
    let boundaryMiss = 0;
    for (const t of sortedThresholds) {
      if (!t.correct) {
        // Find the actual boundary
        if (t.predictedYes && !t.actualYes) {
          // Predicted too high
          boundaryMiss = Math.max(boundaryMiss, Math.abs(actualScore - t.threshold));
        } else if (!t.predictedYes && t.actualYes) {
          // Predicted too low
          boundaryMiss = Math.max(boundaryMiss, Math.abs(actualScore - t.threshold));
        }
      }
    }

    // Return reveal payload
    return NextResponse.json({
      attempt,
      actual_score: actualScore,
      threshold_accuracy: totalCount > 0 ? correctCount / totalCount : 0,
      threshold_correct: correctCount,
      threshold_total: totalCount,
      boundary_miss: boundaryMiss,
      threshold_results: thresholdResults,
      expectations_summary: movie.expectationsSummary,
      reception_summary: movie.receptionSummary,
      patterns_used: patternsWithParsed,
    });
  } catch (error) {
    console.error('Error creating attempt:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
