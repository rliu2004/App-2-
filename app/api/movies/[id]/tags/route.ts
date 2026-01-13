import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

/**
 * POST /api/movies/[id]/tags
 * Add or update tags for a movie
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await request.json();
    const { tags } = body; // Array of { tagKey, value, provenance }

    if (!Array.isArray(tags)) {
      return NextResponse.json(
        { error: 'tags must be an array' },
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

    const results = [];

    for (const tagData of tags) {
      const { tagKey, value, provenance } = tagData;

      if (!tagKey || value === undefined) {
        continue; // Skip invalid entries
      }

      // Find tag by key
      const tag = await prisma.tag.findUnique({
        where: { key: tagKey },
      });

      if (!tag) {
        console.warn(`Tag not found: ${tagKey}`);
        continue;
      }

      // Find existing movie tag
      const existing = await prisma.movieTag.findFirst({
        where: {
          movieId: params.id,
          tagId: tag.id,
        },
      });

      // Update or create movie tag
      const movieTag = existing
        ? await prisma.movieTag.update({
            where: { id: existing.id },
            data: {
              value: String(value),
              provenance: (provenance || 'MANUAL') as string,
            },
          })
        : await prisma.movieTag.create({
            data: {
              movieId: params.id,
              tagId: tag.id,
              value: String(value),
              provenance: (provenance || 'MANUAL') as string,
            },
          });

      results.push(movieTag);
    }

    return NextResponse.json({ tags: results }, { status: 201 });
  } catch (error: any) {
    console.error('Error updating tags:', error);
    return NextResponse.json(
      { error: 'Failed to update tags', message: error.message },
      { status: 500 }
    );
  }
}

