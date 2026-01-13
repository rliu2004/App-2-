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

  // Enable WAL mode (use queryRaw since PRAGMA returns results)
  try {
    await prisma.$queryRawUnsafe('PRAGMA journal_mode=WAL;');
    console.log('[db] WAL mode enabled');
  } catch (error) {
    console.warn('[db] WAL mode skipped (non-fatal):', error);
  }

  // Clear existing data with retry (only if tables exist)
  await retryOperation(async () => {
    try {
      await prisma.attemptThreshold.deleteMany();
    } catch (e: any) {
      if (!e.message?.includes('does not exist')) throw e;
    }
    try {
      await prisma.attempt.deleteMany();
    } catch (e: any) {
      if (!e.message?.includes('does not exist')) throw e;
    }
    try {
      await prisma.dossierRun.deleteMany();
    } catch (e: any) {
      if (!e.message?.includes('does not exist')) throw e;
    }
    try {
      await prisma.dossier.deleteMany();
    } catch (e: any) {
      if (!e.message?.includes('does not exist')) throw e;
    }
    try {
      await prisma.movie.deleteMany();
    } catch (e: any) {
      if (!e.message?.includes('does not exist')) throw e;
    }
    try {
      await prisma.patternLibrary.deleteMany();
    } catch (e: any) {
      if (!e.message?.includes('does not exist')) throw e;
    }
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

  // Load extra movies if present
  const extraMoviesPath = path.join(process.cwd(), 'data', 'movies_seed_extra.json');
  let extraMoviesData: any[] = [];
  if (fs.existsSync(extraMoviesPath)) {
    try {
      extraMoviesData = JSON.parse(fs.readFileSync(extraMoviesPath, 'utf-8'));
      console.log(`Loaded ${extraMoviesData.length} extra movies from movies_seed_extra.json`);
    } catch (error) {
      console.warn(`Warning: Could not load movies_seed_extra.json: ${error}`);
    }
  }

  // Normalize extra movies to match schema
  const normalizedExtraMovies = extraMoviesData.map((movie) => {
    // Detect animation from genres
    const isAnimation = movie.genres?.some((g: string) => 
      g.toLowerCase().includes('animation') || g.toLowerCase().includes('animated')
    ) || false;

    // Normalize budget tier: "High" -> "Big", "Medium" -> "Mid"
    let budgetTier = movie.budgetTier;
    if (budgetTier === 'High') budgetTier = 'Big';
    else if (budgetTier === 'Medium') budgetTier = 'Mid';
    else if (!budgetTier) budgetTier = 'Mid'; // default

    // Normalize festival premiere: boolean -> string | null
    let festivalPremiere: string | null = null;
    if (movie.festivalPremiere === true) {
      // Set to generic "Festival" if true but no specific festival name
      festivalPremiere = 'Festival';
    } else if (typeof movie.festivalPremiere === 'string') {
      festivalPremiere = movie.festivalPremiere;
    }

    // Map entryNumber to franchiseEntryNumber
    const franchiseEntryNumber = movie.entryNumber || movie.franchiseEntryNumber || null;

    // Normalize ipType (handle variations)
    let ipType = movie.ipType;
    if (ipType === 'Spinoff') {
      ipType = 'SpinOff'; // Match schema format
    } else if (!ipType) {
      ipType = 'Original'; // default
    }

    // Detect isFamilyFriendly from genres
    const isFamilyFriendly = movie.genres?.some((g: string) => 
      g.toLowerCase().includes('family') || g.toLowerCase().includes('children')
    ) || false;

    return {
      title: movie.title,
      year: movie.year,
      posterUrl: movie.posterUrl || null,
      rtScore: movie.rtScore,
      genres: movie.genres || [],
      runtimeMinutes: movie.runtimeMinutes || null,
      mpaaRating: movie.mpaaRating || null,
      directorName: movie.directorName || 'Unknown',
      directorTrackRecord: movie.directorTrackRecord || null,
      ipType: ipType,
      franchiseName: movie.franchiseName || null,
      franchiseEntryNumber: franchiseEntryNumber,
      basedOn: movie.basedOn || null,
      cinematicUniverse: movie.cinematicUniverse || null,
      isAnimation: isAnimation,
      isLiveAction: !isAnimation, // Opposite of animation
      isFamilyFriendly: isFamilyFriendly,
      studio: movie.studio || null,
      budgetTier: budgetTier,
      releaseType: movie.releaseType || 'Wide',
      releaseSeason: movie.releaseSeason || 'Fall',
      awardsPlay: movie.awardsPlay || false,
      festivalPremiere: festivalPremiere,
      criticBaitSignals: movie.criticBaitSignals || [],
      expectationsSummary: movie.expectationsSummary || '',
      receptionSummary: movie.receptionSummary || '',
      keySignals: movie.keySignals || [],
    };
  });

  // Merge both datasets
  const allMovies = [...moviesData, ...normalizedExtraMovies];
  console.log(`\n=== SEED SUMMARY ===`);
  console.log(`Base movies (movies_seed.json): ${moviesData.length}`);
  console.log(`Extra movies (movies_seed_extra.json): ${normalizedExtraMovies.length}`);
  console.log(`Total movies to seed: ${allMovies.length} (${moviesData.length} base + ${normalizedExtraMovies.length} extra)`);

  let moviesCreated = 0;
  let moviesUpdated = 0;

  for (const movie of allMovies) {
    await retryOperation(async () => {
      // Use title+year as stable unique key (idempotent - safe to re-run)
      const existing = await prisma.movie.findFirst({
        where: {
          title: movie.title,
          year: movie.year,
        },
      });

      const movieData = {
        posterUrl: movie.posterUrl ?? null,
        rtScore: movie.rtScore,
        genres: JSON.stringify(movie.genres),
        runtimeMinutes: movie.runtimeMinutes ?? null,
        mpaaRating: movie.mpaaRating ?? null,
        directorName: movie.directorName,
        directorTrackRecord: movie.directorTrackRecord ?? null,
        ipType: movie.ipType,
        franchiseName: movie.franchiseName ?? null,
        franchiseEntryNumber: movie.franchiseEntryNumber ?? null,
        basedOn: movie.basedOn ?? null,
        cinematicUniverse: movie.cinematicUniverse ?? null,
        isAnimation: movie.isAnimation ?? false,
        isLiveAction: movie.isLiveAction ?? true,
        isFamilyFriendly: movie.isFamilyFriendly ?? false,
        studio: movie.studio ?? null,
        budgetTier: movie.budgetTier,
        releaseType: movie.releaseType,
        releaseSeason: movie.releaseSeason,
        awardsPlay: movie.awardsPlay ?? false,
        festivalPremiere: movie.festivalPremiere ?? null,
        criticBaitSignals: JSON.stringify(movie.criticBaitSignals || []),
        expectationsSummary: movie.expectationsSummary || '',
        receptionSummary: movie.receptionSummary || '',
        keySignals: JSON.stringify(movie.keySignals || []),
      };

      if (existing) {
        // Update existing record (idempotent - safe to re-run)
        await prisma.movie.update({
          where: { id: existing.id },
          data: movieData,
        });
        moviesUpdated++;
      } else {
        // Create new record
        await prisma.movie.create({
          data: {
            title: movie.title,
            year: movie.year,
            ...movieData,
          },
        });
        moviesCreated++;
      }
    });
  }

  console.log(`\n=== SEED RESULTS ===`);
  console.log(`Seeded ${moviesCreated} new movies, updated ${moviesUpdated} existing movies`);
  console.log(`Total processed: ${moviesCreated + moviesUpdated} movies`);

  // Verify final count in database
  const finalCount = await prisma.movie.count();
  console.log(`\n=== SEED VERIFICATION ===`);
  console.log(`Movies in database: ${finalCount}`);
  console.log(`Expected: ${allMovies.length} (${moviesData.length} base + ${normalizedExtraMovies.length} extra)`);
  if (finalCount < allMovies.length * 0.9) {
    console.warn(`⚠️  Warning: Database count (${finalCount}) is significantly less than expected (${allMovies.length})`);
    console.warn(`   This may indicate duplicate titles/years or database write issues.`);
  } else if (finalCount === allMovies.length) {
    console.log(`✅ Database count exactly matches expected (${finalCount} movies)`);
  } else {
    console.log(`✅ Database count matches expected range (${finalCount} vs ${allMovies.length})`);
  }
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

