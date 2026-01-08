import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET() {
  try {
    const attemptsWithThresholds = await prisma.attempt.findMany({
      include: {
        movie: true,
        thresholds: true,
      },
      take: 1000, // Limit to avoid performance issues
    });

    if (attemptsWithThresholds.length === 0) {
      return NextResponse.json({
        overallThresholdAccuracy: 0,
        last10ThresholdAccuracy: 0,
        thresholdAccuracyByLevel: {},
        breakdownByIpType: {},
        breakdownByBudgetTier: {},
        breakdownByReleaseType: {},
        optimismBias: 0,
      });
    }

    // Overall threshold accuracy
    const thresholdAttempts = attemptsWithThresholds.filter(a => a.thresholdTotal && a.thresholdTotal > 0);
    const overallThresholdAccuracy =
      thresholdAttempts.length > 0
        ? thresholdAttempts.reduce((sum, a) => sum + (a.thresholdCorrect || 0), 0) /
          thresholdAttempts.reduce((sum, a) => sum + (a.thresholdTotal || 0), 0)
        : 0;

    // Last 10 threshold accuracy
    const last10 = attemptsWithThresholds.slice(0, 10);
    const last10ThresholdAttempts = last10.filter(a => a.thresholdTotal && a.thresholdTotal > 0);
    const last10ThresholdAccuracy =
      last10ThresholdAttempts.length > 0
        ? last10ThresholdAttempts.reduce((sum, a) => sum + (a.thresholdCorrect || 0), 0) /
          last10ThresholdAttempts.reduce((sum, a) => sum + (a.thresholdTotal || 0), 0)
        : 0;

    // Accuracy by threshold level
    const thresholdLevelStats: Record<number, { correct: number; total: number }> = {};
    for (const attempt of attemptsWithThresholds) {
      if (attempt.thresholds && Array.isArray(attempt.thresholds)) {
        for (const th of attempt.thresholds) {
          if (!thresholdLevelStats[th.threshold]) {
            thresholdLevelStats[th.threshold] = { correct: 0, total: 0 };
          }
          thresholdLevelStats[th.threshold].total++;
          if (th.correct) thresholdLevelStats[th.threshold].correct++;
        }
      }
    }

    const thresholdAccuracyByLevel: Record<string, number> = {};
    Object.entries(thresholdLevelStats).forEach(([level, stats]) => {
      thresholdAccuracyByLevel[`≥${level}`] = stats.total > 0 ? stats.correct / stats.total : 0;
    });

    // Optimism bias (tendency to call high thresholds YES too often)
    let optimismCount = 0;
    let optimismTotal = 0;
    for (const attempt of attemptsWithThresholds) {
      if (attempt.thresholds && Array.isArray(attempt.thresholds)) {
        for (const th of attempt.thresholds) {
          if (th.threshold >= 80) {
            // High thresholds
            optimismTotal++;
            if (th.predictedYes && !th.actualYes) {
              optimismCount++;
            }
          }
        }
      }
    }
    const optimismBias = optimismTotal > 0 ? optimismCount / optimismTotal : 0;

    // Breakdown by IP type
    const ipTypeBreakdown: Record<string, { count: number; accuracy: number }> = {};
    attemptsWithThresholds.forEach((a) => {
      if (a.thresholdTotal && a.thresholdTotal > 0) {
        const ipType = a.movie.ipType;
        if (!ipTypeBreakdown[ipType]) {
          ipTypeBreakdown[ipType] = { count: 0, accuracy: 0 };
        }
        ipTypeBreakdown[ipType].count++;
        const accuracy = (a.thresholdCorrect || 0) / (a.thresholdTotal || 1);
        ipTypeBreakdown[ipType].accuracy += accuracy;
      }
    });
    Object.keys(ipTypeBreakdown).forEach((key) => {
      ipTypeBreakdown[key].accuracy = ipTypeBreakdown[key].accuracy / ipTypeBreakdown[key].count;
    });

    // Breakdown by budget tier
    const budgetBreakdown: Record<string, { count: number; accuracy: number }> = {};
    attemptsWithThresholds.forEach((a) => {
      if (a.thresholdTotal && a.thresholdTotal > 0) {
        const tier = a.movie.budgetTier;
        if (!budgetBreakdown[tier]) {
          budgetBreakdown[tier] = { count: 0, accuracy: 0 };
        }
        budgetBreakdown[tier].count++;
        const accuracy = (a.thresholdCorrect || 0) / (a.thresholdTotal || 1);
        budgetBreakdown[tier].accuracy += accuracy;
      }
    });
    Object.keys(budgetBreakdown).forEach((key) => {
      budgetBreakdown[key].accuracy = budgetBreakdown[key].accuracy / budgetBreakdown[key].count;
    });

    // Breakdown by release type
    const releaseTypeBreakdown: Record<string, { count: number; accuracy: number }> = {};
    attemptsWithThresholds.forEach((a) => {
      if (a.thresholdTotal && a.thresholdTotal > 0) {
        const type = a.movie.releaseType;
        if (!releaseTypeBreakdown[type]) {
          releaseTypeBreakdown[type] = { count: 0, accuracy: 0 };
        }
        releaseTypeBreakdown[type].count++;
        const accuracy = (a.thresholdCorrect || 0) / (a.thresholdTotal || 1);
        releaseTypeBreakdown[type].accuracy += accuracy;
      }
    });
    Object.keys(releaseTypeBreakdown).forEach((key) => {
      releaseTypeBreakdown[key].accuracy = releaseTypeBreakdown[key].accuracy / releaseTypeBreakdown[key].count;
    });

    return NextResponse.json({
      overallThresholdAccuracy,
      last10ThresholdAccuracy,
      thresholdAccuracyByLevel,
      breakdownByIpType: ipTypeBreakdown,
      breakdownByBudgetTier: budgetBreakdown,
      breakdownByReleaseType: releaseTypeBreakdown,
      optimismBias,
    });
  } catch (error) {
    console.error('Error fetching stats:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
