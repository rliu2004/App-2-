import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

/**
 * GET /api/movies/[id]
 * Get movie by ID with full details
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const movie = await prisma.movie.findUnique({
      where: { id: params.id },
      include: {
        outcomes: {
          orderBy: { snapshotDate: 'desc' },
        },
        movieTags: {
          include: {
            tag: true,
          },
        },
        dossiers: {
          orderBy: { capturedAt: 'desc' },
        },
      },
    });

    if (!movie) {
      return NextResponse.json(
        { error: 'Movie not found' },
        { status: 404 }
      );
    }

    // Parse JSON fields
    const parsedMovie = {
      ...movie,
      genres: JSON.parse(movie.genres || '[]'),
    };

    return NextResponse.json({ movie: parsedMovie });
  } catch (error: any) {
    console.error('Error fetching movie:', error);
    return NextResponse.json(
      { error: 'Failed to fetch movie', message: error.message },
      { status: 500 }
    );
  }
}

