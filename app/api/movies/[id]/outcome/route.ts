import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

/**
 * POST /api/movies/[id]/outcome
 * Add or update outcome (tomatometer) for a movie
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await request.json();
    const { tomatometer, isFinal } = body;

    if (tomatometer === undefined || tomatometer === null) {
      return NextResponse.json(
        { error: 'tomatometer is required' },
        { status: 400 }
      );
    }

    if (typeof tomatometer !== 'number' || tomatometer < 0 || tomatometer > 100) {
      return NextResponse.json(
        { error: 'tomatometer must be a number between 0 and 100' },
        { status: 400 }
      );
    }

    // Verify movie exists
    const movie = await prisma.movie.findUnique({
      where: { id: params.id },
    });

    if (!movie) {
      return NextResponse.json(
        { error: 'Movie not found' },
        { status: 404 }
      );
    }

    // If this is marked as final, unmark other final outcomes for this movie
    if (isFinal) {
      await prisma.outcome.updateMany({
        where: {
          movieId: params.id,
          isFinal: true,
        },
        data: {
          isFinal: false,
        },
      });
    }

    const outcome = await prisma.outcome.create({
      data: {
        movieId: params.id,
        tomatometer: Math.round(tomatometer),
        isFinal: isFinal || false,
        snapshotDate: new Date(),
      },
    });

    // Update movie status if final outcome
    if (isFinal && movie.status === 'UPCOMING') {
      await prisma.movie.update({
        where: { id: params.id },
        data: { status: 'RELEASED_LABELED' },
      });
    }

    return NextResponse.json({ outcome }, { status: 201 });
  } catch (error: any) {
    console.error('Error creating outcome:', error);
    return NextResponse.json(
      { error: 'Failed to create outcome', message: error.message },
      { status: 500 }
    );
  }
}

