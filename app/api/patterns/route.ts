import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const search = searchParams.get('search');

    let where: any = {};
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { description: { contains: search } },
        { patternKey: { contains: search } },
      ];
    }

    const patterns = await prisma.patternLibrary.findMany({
      where,
      orderBy: { name: 'asc' },
    });

    const patternsWithParsed = patterns.map((p) => ({
      ...p,
      examples: JSON.parse(p.examples),
      counterexamples: JSON.parse(p.counterexamples),
      relatedPatterns: JSON.parse(p.relatedPatterns),
    }));

    return NextResponse.json(patternsWithParsed);
  } catch (error) {
    console.error('Error fetching patterns:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}


