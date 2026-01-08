import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const ipType = searchParams.get('ip_type');
    const genre = searchParams.get('genre');
    const director = searchParams.get('director');
    const franchise = searchParams.get('franchise_name');

    // Build where clause for movies
    const movieWhere: any = {};
    if (ipType) movieWhere.ipType = ipType;
    if (genre) movieWhere.genres = { contains: genre };
    if (director) movieWhere.directorName = director;
    if (franchise) movieWhere.franchiseName = franchise;

    const attempts = await prisma.attempt.findMany({
      where: {
        movie: movieWhere,
      },
      include: {
        movie: {
          select: {
            id: true,
            title: true,
            year: true,
            rtScore: true,
            genres: true,
            directorName: true,
            ipType: true,
            franchiseName: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100, // Limit to recent 100
    });

    // Calculate threshold accuracy
    const thresholdAttempts = attempts.filter(a => a.thresholdTotal && a.thresholdTotal > 0);
    const last10Attempts = attempts.slice(0, 10);
    const last10ThresholdAttempts = last10Attempts.filter(a => a.thresholdTotal && a.thresholdTotal > 0);

    const overallThresholdAccuracy =
      thresholdAttempts.length > 0
        ? thresholdAttempts.reduce((sum, a) => sum + (a.thresholdCorrect || 0), 0) /
          thresholdAttempts.reduce((sum, a) => sum + (a.thresholdTotal || 0), 0)
        : 0;

    const last10ThresholdAccuracy =
      last10ThresholdAttempts.length > 0
        ? last10ThresholdAttempts.reduce((sum, a) => sum + (a.thresholdCorrect || 0), 0) /
          last10ThresholdAttempts.reduce((sum, a) => sum + (a.thresholdTotal || 0), 0)
        : 0;

    const attemptsWithParsed = attempts.map((a) => {
      try {
        return {
          ...a,
          movie: {
            ...a.movie,
            genres: JSON.parse(a.movie.genres || '[]'),
          },
        };
      } catch (e) {
        return {
          ...a,
          movie: {
            ...a.movie,
            genres: [],
          },
        };
      }
    });

    return NextResponse.json({
      attempts: attemptsWithParsed,
      overallThresholdAccuracy,
      last10ThresholdAccuracy,
    });
  } catch (error) {
    console.error('Error fetching history:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

