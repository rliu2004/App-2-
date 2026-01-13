import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

/**
 * POST /api/movies/[id]/dossier
 * Add or update dossier for a movie
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await request.json();
    const { rawText, sourceNotes, extractedTagsVersion, createdBy } = body;

    if (!rawText) {
      return NextResponse.json(
        { error: 'rawText is required' },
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

    const dossier = await prisma.dossier.create({
      data: {
        movieId: params.id,
        rawText,
        sourceNotes,
        extractedTagsVersion,
        createdBy: createdBy || 'manual',
      },
    });

    return NextResponse.json({ dossier }, { status: 201 });
  } catch (error: any) {
    console.error('Error creating dossier:', error);
    return NextResponse.json(
      { error: 'Failed to create dossier', message: error.message },
      { status: 500 }
    );
  }
}

