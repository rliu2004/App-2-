import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

/**
 * GET /api/model/runs
 * List all model runs
 */
export async function GET(request: NextRequest) {
  try {
    const runs = await prisma.modelRun.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    // Parse JSON fields
    const runsData = runs.map(run => ({
      ...run,
      artifactPaths: JSON.parse(run.artifactPaths || '[]'),
      metricsJson: JSON.parse(run.metricsJson || '{}'),
    }));

    return NextResponse.json({ runs: runsData });
  } catch (error: any) {
    console.error('Error fetching model runs:', error);
    return NextResponse.json(
      { error: 'Failed to fetch model runs', message: error.message },
      { status: 500 }
    );
  }
}

/**
 * POST /api/model/runs
 * Activate a model run
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { modelRunId } = body;

    if (!modelRunId) {
      return NextResponse.json(
        { error: 'modelRunId is required' },
        { status: 400 }
      );
    }

    // Verify model run exists
    const modelRun = await prisma.modelRun.findUnique({
      where: { id: modelRunId },
    });

    if (!modelRun) {
      return NextResponse.json(
        { error: 'Model run not found' },
        { status: 404 }
      );
    }

    // Deactivate all other model runs
    await prisma.modelRun.updateMany({
      where: { isActive: true },
      data: { isActive: false },
    });

    // Activate this model run
    const updated = await prisma.modelRun.update({
      where: { id: modelRunId },
      data: { isActive: true },
    });

    return NextResponse.json({ modelRun: updated });
  } catch (error: any) {
    console.error('Error activating model run:', error);
    return NextResponse.json(
      { error: 'Failed to activate model run', message: error.message },
      { status: 500 }
    );
  }
}

