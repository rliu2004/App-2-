import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { predict } from '@/lib/inference';

/**
 * POST /api/predict
 * Run inference for a movie and return threshold probabilities, band probabilities, and top drivers
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { movieId } = body;

    if (!movieId) {
      return NextResponse.json(
        { error: 'movieId is required' },
        { status: 400 }
      );
    }

    // Load movie with tags
    const movie = await prisma.movie.findUnique({
      where: { id: movieId },
      include: {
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
    });

    if (!movie) {
      return NextResponse.json(
        { error: 'Movie not found' },
        { status: 404 }
      );
    }

    // Check if model is available
    const activeModel = await prisma.modelRun.findFirst({
      where: { isActive: true },
    });

    if (!activeModel) {
      return NextResponse.json(
        { error: 'No active model found. Train a model first.' },
        { status: 503 }
      );
    }

    // Run prediction
    const prediction = await predict(movie, activeModel);

    return NextResponse.json(prediction);
  } catch (error: any) {
    console.error('Error running prediction:', error);
    return NextResponse.json(
      { error: 'Failed to run prediction', message: error.message },
      { status: 500 }
    );
  }
}

