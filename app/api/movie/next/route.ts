import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { generateBandsAndThresholds } from '@/lib/bandUtils';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const mode = searchParams.get('mode') || 'Mixed';
    const genre = searchParams.get('genre');
    
    // Get recently attempted movie IDs (last 10 attempts)
    let recentMovieIds: string[] = [];
    try {
      const recentAttempts = await prisma.attempt.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: { movieId: true },
      });
      recentMovieIds = recentAttempts.map((a) => a.movieId);
    } catch (error) {
      // If attempts table doesn't exist or is empty, that's fine
      console.warn('Could not fetch recent attempts:', error);
      recentMovieIds = [];
    }

    // Build where clause based on training mode
    const whereConditions: any = {};

    // Only exclude recent movies if we have any
    if (recentMovieIds.length > 0) {
      whereConditions.NOT = {
        id: { in: recentMovieIds },
      };
    }

    switch (mode) {
      case 'Franchise drill':
        whereConditions.ipType = { in: ['Sequel', 'Franchise-Entry', 'Reboot', 'SpinOff'] };
        break;
      case 'Adaptation drill':
        whereConditions.ipType = {
          in: ['Adaptation-Book', 'Adaptation-Comic', 'Adaptation-Game', 'Adaptation-Remake'],
        };
        break;
      case 'Prestige drill':
        whereConditions.OR = [
          { awardsPlay: true },
          { festivalPremiere: { not: null } },
          { criticBaitSignals: { contains: 'biopic' } },
          { criticBaitSignals: { contains: 'historical drama' } },
        ];
        break;
      case 'Genre drill':
        // Genre handled below
        break;
      case 'Mixed':
      default:
        // No additional filters
        break;
    }

    // Add genre filter if specified (applies to all modes)
    if (genre) {
      whereConditions.genres = { contains: genre };
    }

    const where = Object.keys(whereConditions).length > 0 ? whereConditions : {};

    // Get a random movie matching criteria
    const count = await prisma.movie.count({ where });
    let movie;
    if (count === 0) {
      // If no movies match (e.g., all attempted), reset and try again
      movie = await prisma.movie.findFirst({
        orderBy: { year: 'desc' },
      });
      if (!movie) {
        return NextResponse.json({ error: 'No movies available' }, { status: 404 });
      }
      // Process fallback movie the same way (will continue to parsing below)
    } else {
      const skip = Math.floor(Math.random() * count);
      movie = await prisma.movie.findFirst({
        where,
        skip,
      });
      if (!movie) {
        return NextResponse.json({ error: 'No movie found' }, { status: 404 });
      }
    }

    // Generate bands and thresholds based on actual score (deterministic, but doesn't reveal score)
    const { bands, thresholds } = generateBandsAndThresholds(movie.rtScore);

    // Parse JSON fields for response - ensure arrays are always arrays
    // Note: We don't send rtScore to avoid leaking the answer
    const { rtScore, ...movieWithoutScore } = movie;
    
    // Safe parsing with fallbacks
    let genresArray: string[] = [];
    try {
      const parsed = JSON.parse(movie.genres || '[]');
      genresArray = Array.isArray(parsed) ? parsed : [];
    } catch {
      genresArray = [];
    }

    let criticBaitArray: string[] = [];
    try {
      const parsed = JSON.parse(movie.criticBaitSignals || '[]');
      criticBaitArray = Array.isArray(parsed) ? parsed : [];
    } catch {
      criticBaitArray = [];
    }

    let keySignalsArray: string[] = [];
    try {
      const parsed = JSON.parse(movie.keySignals || '[]');
      keySignalsArray = Array.isArray(parsed) ? parsed : [];
    } catch {
      keySignalsArray = [];
    }

    const movieWithParsed = {
      ...movieWithoutScore,
      genres: genresArray,
      criticBaitSignals: criticBaitArray,
      keySignals: keySignalsArray,
      bands: Array.isArray(bands) ? bands : [],
      thresholds: Array.isArray(thresholds) ? thresholds : [],
    };

    return NextResponse.json(movieWithParsed);
  } catch (error: any) {
    console.error('Error fetching next movie:', error);
    return NextResponse.json({ 
      error: 'Internal server error',
      message: error?.message || 'Unknown error',
      stack: process.env.NODE_ENV === 'development' ? error?.stack : undefined
    }, { status: 500 });
  }
}

