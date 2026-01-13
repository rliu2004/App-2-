import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

/**
 * GET /api/movies
 * List movies with optional filters
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const status = searchParams.get('status');
    const search = searchParams.get('search');
    
    const where: any = {};
    if (status && ['HISTORICAL', 'UPCOMING', 'RELEASED_LABELED'].includes(status)) {
      where.status = status;
    }
    if (search) {
      where.title = { contains: search, mode: 'insensitive' };
    }

    const movies = await prisma.movie.findMany({
      where,
      include: {
        outcomes: {
          where: { isFinal: true },
          take: 1,
          orderBy: { snapshotDate: 'desc' },
        },
        movieTags: {
          include: {
            tag: true,
          },
        },
        dossiers: {
          take: 1,
          orderBy: { capturedAt: 'desc' },
        },
      },
      orderBy: { releaseDate: 'desc' },
      take: 100, // Limit for MVP
    });

    return NextResponse.json({ movies });
  } catch (error: any) {
    console.error('Error fetching movies:', error);
    return NextResponse.json(
      { error: 'Failed to fetch movies', message: error.message },
      { status: 500 }
    );
  }
}

/**
 * POST /api/movies
 * Create a new movie
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      title,
      releaseDate,
      studio,
      distributionType,
      genres,
      ipType,
      franchiseId,
      sequelNumber,
      festivalPremiere,
      awardsPlaySignals,
      rating,
      runtime,
      status,
      year,
    } = body;

    // Validate required fields
    if (!title) {
      return NextResponse.json(
        { error: 'Title is required' },
        { status: 400 }
      );
    }

    // Build movie data - use fields that exist in the CURRENT database schema
    // The old schema has: title, year, rt_score, genres, director_name, budget_tier, release_type, etc.
    // New schema adds: release_date, distribution_type, franchise_id, sequel_number, etc.
    // For now, we'll use the old schema fields and map new fields to old ones
    
    const movieYear = year || (releaseDate ? new Date(releaseDate).getFullYear() : new Date().getFullYear());
    
    const movieData: any = {
      // Required fields (old schema)
      title,
      year: movieYear,
      rtScore: body.rtScore !== undefined ? body.rtScore : 0, // Required in old schema
      genres: genres ? JSON.stringify(genres) : '[]',
      directorName: body.directorName || 'Unknown', // Required in old schema
      ipType: ipType || 'Original', // Required in old schema
      budgetTier: body.budgetTier || 'Mid', // Required in old schema
      releaseType: body.releaseType || distributionType || 'Wide', // Required in old schema
      releaseSeason: body.releaseSeason || 'Fall', // Required in old schema
      isAnimation: body.isAnimation !== undefined ? body.isAnimation : false,
      isLiveAction: body.isLiveAction !== undefined ? body.isLiveAction : true,
      isFamilyFriendly: body.isFamilyFriendly !== undefined ? body.isFamilyFriendly : false,
      awardsPlay: body.awardsPlay !== undefined ? body.awardsPlay : (body.awardsPlaySignals || false),
      criticBaitSignals: body.criticBaitSignals || '[]', // Required in old schema
      expectationsSummary: body.expectationsSummary || '', // Required in old schema
      receptionSummary: body.receptionSummary || '', // Required in old schema
      keySignals: body.keySignals || '[]', // Required in old schema
      
      // Optional fields (old schema)
      studio,
      mpaaRating: body.mpaaRating || body.rating || null,
      runtimeMinutes: body.runtimeMinutes || body.runtime || null,
      directorTrackRecord: body.directorTrackRecord || null,
      basedOn: body.basedOn || null,
      cinematicUniverse: body.cinematicUniverse || null,
      franchiseName: body.franchiseName || body.franchiseId || null,
      franchiseEntryNumber: body.franchiseEntryNumber !== undefined ? body.franchiseEntryNumber : (body.sequelNumber || null),
      festivalPremiere: body.festivalPremiere || null,
      posterUrl: body.posterUrl || null,
      
      // Don't include new schema fields that don't exist in DB yet
      // These fields will be available after running: npx prisma migrate reset
      // For now, we map them to old schema fields:
      // - releaseDate -> stored in year field (already done above)
      // - distributionType -> stored in releaseType (already done above)
      // - franchiseId -> stored in franchiseName (already done above)
      // - sequelNumber -> stored in franchiseEntryNumber (already done above)
      // - awardsPlaySignals -> stored in awardsPlay (already done above)
      // - rating -> stored in mpaaRating (already done above)
      // - runtime -> stored in runtimeMinutes (already done above)
    };

    const movie = await prisma.movie.create({
      data: movieData,
      include: {
        outcomes: true,
        movieTags: {
          include: { tag: true },
        },
        dossiers: true,
      },
    });

    return NextResponse.json({ movie }, { status: 201 });
  } catch (error: any) {
    console.error('Error creating movie:', error);
    return NextResponse.json(
      { error: 'Failed to create movie', message: error.message },
      { status: 500 }
    );
  }
}

