import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

// Retry helper for SQLite operations
async function retryOperation<T>(operation: () => Promise<T>, maxRetries = 3, delay = 1000): Promise<T> {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await operation();
    } catch (error: any) {
      if (error.message?.includes('locked') && i < maxRetries - 1) {
        console.log(`Database locked, retrying in ${delay}ms... (${i + 1}/${maxRetries})`);
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }
      throw error;
    }
  }
  throw new Error('Max retries exceeded');
}

async function main() {
  console.log('Seeding database...');

  // Enable WAL mode
  try {
    await prisma.$executeRaw`PRAGMA journal_mode=WAL;`;
    console.log('WAL mode enabled');
  } catch (error) {
    console.warn('Could not enable WAL mode:', error);
  }

  // Clear existing data with retry
  await retryOperation(async () => {
    await prisma.attemptThreshold.deleteMany();
    await prisma.attempt.deleteMany();
    await prisma.dossierRun.deleteMany();
    await prisma.dossier.deleteMany();
    await prisma.movie.deleteMany();
    await prisma.patternLibrary.deleteMany();
  });

  // Seed Patterns
  console.log('Seeding patterns...');
  const patternsPath = path.join(process.cwd(), 'data', 'patterns_seed.json');
  const patternsData = JSON.parse(fs.readFileSync(patternsPath, 'utf-8'));

  for (const pattern of patternsData) {
    await retryOperation(async () => {
      await prisma.patternLibrary.upsert({
        where: { patternKey: pattern.patternKey },
        update: {
          name: pattern.name,
          description: pattern.description,
          howToUse: pattern.howToUse,
          typicalDirection: pattern.typicalDirection,
          typicalMagnitude: pattern.typicalMagnitude,
          examples: JSON.stringify(pattern.examples),
          counterexamples: JSON.stringify(pattern.counterexamples),
          relatedPatterns: JSON.stringify(pattern.relatedPatterns || []),
        },
        create: {
          patternKey: pattern.patternKey,
          name: pattern.name,
          description: pattern.description,
          howToUse: pattern.howToUse,
          typicalDirection: pattern.typicalDirection,
          typicalMagnitude: pattern.typicalMagnitude,
          examples: JSON.stringify(pattern.examples),
          counterexamples: JSON.stringify(pattern.counterexamples),
          relatedPatterns: JSON.stringify(pattern.relatedPatterns || []),
        },
      });
    });
  }

  console.log(`Seeded ${patternsData.length} patterns`);

  // Seed Movies
  console.log('Seeding movies...');
  const moviesPath = path.join(process.cwd(), 'data', 'movies_seed.json');
  const moviesData = JSON.parse(fs.readFileSync(moviesPath, 'utf-8'));

  let moviesCreated = 0;
  for (const movie of moviesData) {
    await retryOperation(async () => {
      // Use upsert to prevent duplicates based on title+year
      const existing = await prisma.movie.findFirst({
        where: {
          title: movie.title,
          year: movie.year,
        },
      });

      if (!existing) {
        await prisma.movie.create({
          data: {
            title: movie.title,
            year: movie.year,
            posterUrl: movie.posterUrl,
            rtScore: movie.rtScore,
            genres: JSON.stringify(movie.genres),
            runtimeMinutes: movie.runtimeMinutes,
            mpaaRating: movie.mpaaRating,
            directorName: movie.directorName,
            directorTrackRecord: movie.directorTrackRecord,
            ipType: movie.ipType,
            franchiseName: movie.franchiseName,
            franchiseEntryNumber: movie.franchiseEntryNumber,
            basedOn: movie.basedOn,
            cinematicUniverse: movie.cinematicUniverse,
            isAnimation: movie.isAnimation,
            isLiveAction: movie.isLiveAction,
            isFamilyFriendly: movie.isFamilyFriendly,
            studio: movie.studio,
            budgetTier: movie.budgetTier,
            releaseType: movie.releaseType,
            releaseSeason: movie.releaseSeason,
            awardsPlay: movie.awardsPlay,
            festivalPremiere: movie.festivalPremiere,
            criticBaitSignals: JSON.stringify(movie.criticBaitSignals || []),
            expectationsSummary: movie.expectationsSummary,
            receptionSummary: movie.receptionSummary,
            keySignals: JSON.stringify(movie.keySignals || []),
          },
        });
        moviesCreated++;
      }
    });
  }

  console.log(`Seeded ${moviesCreated} movies (${moviesData.length - moviesCreated} already existed)`);
  console.log('Seeding complete!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

