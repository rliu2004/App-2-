import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

/**
 * GET /api/model/active
 * Get active model run metadata
 */
export async function GET(request: NextRequest) {
  try {
    const activeModel = await prisma.modelRun.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });

    if (!activeModel) {
      return NextResponse.json(
        { error: 'No active model found' },
        { status: 404 }
      );
    }

    // Parse JSON fields
    const modelData = {
      ...activeModel,
      artifactPaths: JSON.parse(activeModel.artifactPaths || '[]'),
      metricsJson: JSON.parse(activeModel.metricsJson || '{}'),
    };

    return NextResponse.json({ model: modelData });
  } catch (error: any) {
    console.error('Error fetching active model:', error);
    return NextResponse.json(
      { error: 'Failed to fetch active model', message: error.message },
      { status: 500 }
    );
  }
}

