import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(
  request: NextRequest,
  { params }: { params: { patternKey: string } }
) {
  try {
    const pattern = await prisma.patternLibrary.findUnique({
      where: { patternKey: params.patternKey },
    });

    if (!pattern) {
      return NextResponse.json({ error: 'Pattern not found' }, { status: 404 });
    }

    const patternWithParsed = {
      ...pattern,
      examples: JSON.parse(pattern.examples),
      counterexamples: JSON.parse(pattern.counterexamples),
      relatedPatterns: JSON.parse(pattern.relatedPatterns),
    };

    return NextResponse.json(patternWithParsed);
  } catch (error) {
    console.error('Error fetching pattern:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}


