import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

/**
 * Seed v2: Rotten Tomatoes Tomatometer Predictor
 * Seeds minimal sample data for MVP testing
 */

async function main() {
  console.log('Seeding database v2...');

  // Enable WAL mode
  try {
    await prisma.$queryRawUnsafe('PRAGMA journal_mode=WAL;');
    console.log('[db] WAL mode enabled');
  } catch (error) {
    console.warn('[db] WAL mode skipped (non-fatal):', error);
  }

  // Clear existing data (optional - for clean seed)
  console.log('Clearing existing data...');
  try {
    await prisma.outcome.deleteMany();
    await prisma.movieTag.deleteMany();
    await prisma.dossier.deleteMany();
    await prisma.tag.deleteMany();
    await prisma.modelRun.deleteMany();
    await prisma.movie.deleteMany();
  } catch (e: any) {
    if (!e.message?.includes('does not exist')) {
      console.warn('Warning during cleanup:', e.message);
    }
  }

  // Seed Tags (pattern library for interpretability)
  console.log('Seeding tags...');
  const tags = [
    {
      key: 'animated_family_boost',
      name: 'Animated Family Boost',
      description: 'Animated family films often score higher with critics',
      category: 'Genre',
      valueType: 'BOOL',
    },
    {
      key: 'festival_premiere_boost',
      name: 'Festival Premiere Boost',
      description: 'Films premiering at major festivals tend to score higher',
      category: 'Distribution',
      valueType: 'BOOL',
    },
    {
      key: 'awards_play_signals',
      name: 'Awards Play Signals',
      description: 'Films positioned for awards consideration',
      category: 'Marketing',
      valueType: 'BOOL',
    },
    {
      key: 'late_franchise_fatigue',
      name: 'Late Franchise Fatigue',
      description: 'Franchise entries beyond #3 often score lower',
      category: 'IP',
      valueType: 'BOOL',
    },
    {
      key: 'horror_genre_ceiling',
      name: 'Horror Genre Ceiling',
      description: 'Horror films typically have lower critical scores',
      category: 'Genre',
      valueType: 'BOOL',
    },
    {
      key: 'prestige_studio',
      name: 'Prestige Studio',
      description: 'Films from prestige studios (A24, Searchlight, etc.)',
      category: 'Studio',
      valueType: 'BOOL',
    },
  ];

  const tagMap: Record<string, any> = {};
  for (const tagData of tags) {
    const tag = await prisma.tag.upsert({
      where: { key: tagData.key },
      update: tagData,
      create: tagData,
    });
    tagMap[tagData.key] = tag;
  }
  console.log(`Seeded ${tags.length} tags`);

  // Seed Historical Movies (with outcomes)
  console.log('Seeding historical movies...');
  const historicalMovies = [
    {
      title: 'Parasite',
      releaseDate: new Date('2019-05-30'),
      studio: 'CJ Entertainment',
      distributionType: 'Limited',
      genres: JSON.stringify(['Thriller', 'Drama', 'Comedy']),
      ipType: 'Original',
      festivalPremiere: 'CANNES',
      awardsPlaySignals: true,
      rating: 'R',
      runtime: 132,
      status: 'HISTORICAL',
      year: 2019,
      tomatometer: 99,
      tags: ['festival_premiere_boost', 'awards_play_signals'],
    },
    {
      title: 'Get Out',
      releaseDate: new Date('2017-02-24'),
      studio: 'Universal',
      distributionType: 'Wide',
      genres: JSON.stringify(['Horror', 'Thriller']),
      ipType: 'Original',
      festivalPremiere: 'SUNDANCE',
      awardsPlaySignals: false,
      rating: 'R',
      runtime: 104,
      status: 'HISTORICAL',
      year: 2017,
      tomatometer: 98,
      tags: ['festival_premiere_boost', 'horror_genre_ceiling'],
    },
    {
      title: 'Spider-Man: Into the Spider-Verse',
      releaseDate: new Date('2018-12-14'),
      studio: 'Sony Pictures',
      distributionType: 'Wide',
      genres: JSON.stringify(['Animation', 'Action', 'Adventure']),
      ipType: 'Adaptation-Comic',
      franchiseId: 'spiderman',
      sequelNumber: null,
      festivalPremiere: 'NONE',
      awardsPlaySignals: true,
      rating: 'PG',
      runtime: 117,
      status: 'HISTORICAL',
      year: 2018,
      tomatometer: 97,
      tags: ['animated_family_boost'],
    },
    {
      title: 'The Dark Knight',
      releaseDate: new Date('2008-07-18'),
      studio: 'Warner Bros.',
      distributionType: 'Wide',
      genres: JSON.stringify(['Action', 'Crime', 'Drama']),
      ipType: 'Adaptation-Comic',
      franchiseId: 'batman',
      sequelNumber: 2,
      festivalPremiere: 'NONE',
      awardsPlaySignals: false,
      rating: 'PG-13',
      runtime: 152,
      status: 'HISTORICAL',
      year: 2008,
      tomatometer: 94,
      tags: [],
    },
    {
      title: 'Mad Max: Fury Road',
      releaseDate: new Date('2015-05-15'),
      studio: 'Warner Bros.',
      distributionType: 'Wide',
      genres: JSON.stringify(['Action', 'Adventure', 'Sci-Fi']),
      ipType: 'Sequel',
      franchiseId: 'madmax',
      sequelNumber: 4,
      festivalPremiere: 'CANNES',
      awardsPlaySignals: true,
      rating: 'R',
      runtime: 120,
      status: 'HISTORICAL',
      year: 2015,
      tomatometer: 97,
      tags: ['festival_premiere_boost', 'awards_play_signals', 'late_franchise_fatigue'],
    },
    {
      title: 'The Favourite',
      releaseDate: new Date('2018-11-23'),
      studio: 'Searchlight Pictures',
      distributionType: 'Limited',
      genres: JSON.stringify(['Drama', 'Comedy', 'History']),
      ipType: 'Original',
      festivalPremiere: 'VENICE',
      awardsPlaySignals: true,
      rating: 'R',
      runtime: 119,
      status: 'HISTORICAL',
      year: 2018,
      tomatometer: 93,
      tags: ['festival_premiere_boost', 'awards_play_signals', 'prestige_studio'],
    },
    {
      title: 'Avengers: Endgame',
      releaseDate: new Date('2019-04-26'),
      studio: 'Marvel Studios',
      distributionType: 'Wide',
      genres: JSON.stringify(['Action', 'Adventure', 'Sci-Fi']),
      ipType: 'Sequel',
      franchiseId: 'avengers',
      sequelNumber: 4,
      festivalPremiere: 'NONE',
      awardsPlaySignals: false,
      rating: 'PG-13',
      runtime: 181,
      status: 'HISTORICAL',
      year: 2019,
      tomatometer: 94,
      tags: ['late_franchise_fatigue'],
    },
    {
      title: 'Everything Everywhere All at Once',
      releaseDate: new Date('2022-03-25'),
      studio: 'A24',
      distributionType: 'Limited',
      genres: JSON.stringify(['Action', 'Comedy', 'Drama', 'Sci-Fi']),
      ipType: 'Original',
      festivalPremiere: 'SXSW',
      awardsPlaySignals: true,
      rating: 'R',
      runtime: 139,
      status: 'HISTORICAL',
      year: 2022,
      tomatometer: 95,
      tags: ['festival_premiere_boost', 'awards_play_signals', 'prestige_studio'],
    },
    {
      title: 'The Lion King (2019)',
      releaseDate: new Date('2019-07-19'),
      studio: 'Walt Disney Pictures',
      distributionType: 'Wide',
      genres: JSON.stringify(['Animation', 'Adventure', 'Drama']),
      ipType: 'Adaptation-Remake',
      franchiseId: 'lionking',
      sequelNumber: null,
      festivalPremiere: 'NONE',
      awardsPlaySignals: false,
      rating: 'PG',
      runtime: 118,
      status: 'HISTORICAL',
      year: 2019,
      tomatometer: 52,
      tags: ['animated_family_boost'],
    },
    {
      title: 'The Last Jedi',
      releaseDate: new Date('2017-12-15'),
      studio: 'Walt Disney Pictures',
      distributionType: 'Wide',
      genres: JSON.stringify(['Action', 'Adventure', 'Sci-Fi']),
      ipType: 'Sequel',
      franchiseId: 'starwars',
      sequelNumber: 8,
      festivalPremiere: 'NONE',
      awardsPlaySignals: false,
      rating: 'PG-13',
      runtime: 152,
      status: 'HISTORICAL',
      year: 2017,
      tomatometer: 91,
      tags: ['late_franchise_fatigue'],
    },
    {
      title: 'The Shape of Water',
      releaseDate: new Date('2017-12-01'),
      studio: 'Searchlight Pictures',
      distributionType: 'Limited',
      genres: JSON.stringify(['Drama', 'Fantasy', 'Romance']),
      ipType: 'Original',
      festivalPremiere: 'VENICE',
      awardsPlaySignals: true,
      rating: 'R',
      runtime: 123,
      status: 'HISTORICAL',
      year: 2017,
      tomatometer: 92,
      tags: ['festival_premiere_boost', 'awards_play_signals', 'prestige_studio'],
    },
    {
      title: 'La La Land',
      releaseDate: new Date('2016-12-09'),
      studio: 'Lionsgate',
      distributionType: 'Limited',
      genres: JSON.stringify(['Musical', 'Comedy', 'Drama']),
      ipType: 'Original',
      festivalPremiere: 'VENICE',
      awardsPlaySignals: true,
      rating: 'PG-13',
      runtime: 128,
      status: 'HISTORICAL',
      year: 2016,
      tomatometer: 91,
      tags: ['festival_premiere_boost', 'awards_play_signals'],
    },
    {
      title: 'Moonlight',
      releaseDate: new Date('2016-10-21'),
      studio: 'A24',
      distributionType: 'Limited',
      genres: JSON.stringify(['Drama']),
      ipType: 'Original',
      festivalPremiere: 'VENICE',
      awardsPlaySignals: true,
      rating: 'R',
      runtime: 111,
      status: 'HISTORICAL',
      year: 2016,
      tomatometer: 98,
      tags: ['festival_premiere_boost', 'awards_play_signals', 'prestige_studio'],
    },
    {
      title: 'Whiplash',
      releaseDate: new Date('2014-10-10'),
      studio: 'Sony Pictures Classics',
      distributionType: 'Limited',
      genres: JSON.stringify(['Drama', 'Music']),
      ipType: 'Original',
      festivalPremiere: 'SUNDANCE',
      awardsPlaySignals: true,
      rating: 'R',
      runtime: 107,
      status: 'HISTORICAL',
      year: 2014,
      tomatometer: 94,
      tags: ['festival_premiere_boost', 'awards_play_signals', 'prestige_studio'],
    },
    {
      title: 'Inception',
      releaseDate: new Date('2010-07-16'),
      studio: 'Warner Bros.',
      distributionType: 'Wide',
      genres: JSON.stringify(['Action', 'Sci-Fi', 'Thriller']),
      ipType: 'Original',
      festivalPremiere: 'NONE',
      awardsPlaySignals: false,
      rating: 'PG-13',
      runtime: 148,
      status: 'HISTORICAL',
      year: 2010,
      tomatometer: 87,
      tags: [],
    },
    {
      title: 'The Social Network',
      releaseDate: new Date('2010-10-01'),
      studio: 'Sony Pictures',
      distributionType: 'Wide',
      genres: JSON.stringify(['Biography', 'Drama']),
      ipType: 'Adaptation-Book',
      festivalPremiere: 'NONE',
      awardsPlaySignals: true,
      rating: 'PG-13',
      runtime: 120,
      status: 'HISTORICAL',
      year: 2010,
      tomatometer: 96,
      tags: ['awards_play_signals'],
    },
    {
      title: '12 Years a Slave',
      releaseDate: new Date('2013-10-18'),
      studio: 'Searchlight Pictures',
      distributionType: 'Limited',
      genres: JSON.stringify(['Biography', 'Drama', 'History']),
      ipType: 'Adaptation-Book',
      festivalPremiere: 'TORONTO',
      awardsPlaySignals: true,
      rating: 'R',
      runtime: 134,
      status: 'HISTORICAL',
      year: 2013,
      tomatometer: 95,
      tags: ['festival_premiere_boost', 'awards_play_signals', 'prestige_studio'],
    },
    {
      title: 'Gravity',
      releaseDate: new Date('2013-10-04'),
      studio: 'Warner Bros.',
      distributionType: 'Wide',
      genres: JSON.stringify(['Drama', 'Sci-Fi', 'Thriller']),
      ipType: 'Original',
      festivalPremiere: 'VENICE',
      awardsPlaySignals: true,
      rating: 'PG-13',
      runtime: 91,
      status: 'HISTORICAL',
      year: 2013,
      tomatometer: 96,
      tags: ['festival_premiere_boost', 'awards_play_signals'],
    },
    {
      title: 'Toy Story 4',
      releaseDate: new Date('2019-06-21'),
      studio: 'Pixar',
      distributionType: 'Wide',
      genres: JSON.stringify(['Animation', 'Adventure', 'Comedy', 'Family']),
      ipType: 'Sequel',
      franchiseId: 'toystory',
      sequelNumber: 4,
      festivalPremiere: 'NONE',
      awardsPlaySignals: true,
      rating: 'G',
      runtime: 100,
      status: 'HISTORICAL',
      year: 2019,
      tomatometer: 97,
      tags: ['animated_family_boost', 'late_franchise_fatigue'],
    },
    {
      title: 'Once Upon a Time in Hollywood',
      releaseDate: new Date('2019-07-26'),
      studio: 'Sony Pictures',
      distributionType: 'Wide',
      genres: JSON.stringify(['Comedy', 'Drama']),
      ipType: 'Original',
      festivalPremiere: 'CANNES',
      awardsPlaySignals: true,
      rating: 'R',
      runtime: 161,
      status: 'HISTORICAL',
      year: 2019,
      tomatometer: 85,
      tags: ['festival_premiere_boost', 'awards_play_signals'],
    },
    {
      title: 'Blade Runner 2049',
      releaseDate: new Date('2017-10-06'),
      studio: 'Warner Bros.',
      distributionType: 'Wide',
      genres: JSON.stringify(['Sci-Fi', 'Thriller']),
      ipType: 'Sequel',
      franchiseId: 'bladerunner',
      sequelNumber: 2,
      festivalPremiere: 'NONE',
      awardsPlaySignals: false,
      rating: 'R',
      runtime: 164,
      status: 'HISTORICAL',
      year: 2017,
      tomatometer: 88,
      tags: [],
    },
    {
      title: 'Arrival',
      releaseDate: new Date('2016-11-11'),
      studio: 'Paramount',
      distributionType: 'Limited',
      genres: JSON.stringify(['Drama', 'Sci-Fi', 'Thriller']),
      ipType: 'Adaptation-Book',
      festivalPremiere: 'VENICE',
      awardsPlaySignals: true,
      rating: 'PG-13',
      runtime: 116,
      status: 'HISTORICAL',
      year: 2016,
      tomatometer: 94,
      tags: ['festival_premiere_boost', 'awards_play_signals'],
    },
    {
      title: 'Dunkirk',
      releaseDate: new Date('2017-07-21'),
      studio: 'Warner Bros.',
      distributionType: 'Wide',
      genres: JSON.stringify(['Action', 'Drama', 'History', 'War']),
      ipType: 'Original',
      festivalPremiere: 'NONE',
      awardsPlaySignals: true,
      rating: 'PG-13',
      runtime: 106,
      status: 'HISTORICAL',
      year: 2017,
      tomatometer: 92,
      tags: ['awards_play_signals'],
    },
    {
      title: 'The Revenant',
      releaseDate: new Date('2015-12-25'),
      studio: '20th Century Fox',
      distributionType: 'Limited',
      genres: JSON.stringify(['Adventure', 'Drama', 'Thriller', 'Western']),
      ipType: 'Adaptation-Book',
      festivalPremiere: 'NONE',
      awardsPlaySignals: true,
      rating: 'R',
      runtime: 156,
      status: 'HISTORICAL',
      year: 2015,
      tomatometer: 78,
      tags: ['awards_play_signals'],
    },
    {
      title: 'Call Me by Your Name',
      releaseDate: new Date('2017-11-24'),
      studio: 'Sony Pictures Classics',
      distributionType: 'Limited',
      genres: JSON.stringify(['Drama', 'Romance']),
      ipType: 'Adaptation-Book',
      festivalPremiere: 'SUNDANCE',
      awardsPlaySignals: true,
      rating: 'R',
      runtime: 132,
      status: 'HISTORICAL',
      year: 2017,
      tomatometer: 95,
      tags: ['festival_premiere_boost', 'awards_play_signals', 'prestige_studio'],
    },
    {
      title: 'Hereditary',
      releaseDate: new Date('2018-06-08'),
      studio: 'A24',
      distributionType: 'Limited',
      genres: JSON.stringify(['Horror', 'Mystery', 'Thriller']),
      ipType: 'Original',
      festivalPremiere: 'SUNDANCE',
      awardsPlaySignals: false,
      rating: 'R',
      runtime: 127,
      status: 'HISTORICAL',
      year: 2018,
      tomatometer: 89,
      tags: ['festival_premiere_boost', 'horror_genre_ceiling', 'prestige_studio'],
    },
    {
      title: 'Joker',
      releaseDate: new Date('2019-10-04'),
      studio: 'Warner Bros.',
      distributionType: 'Wide',
      genres: JSON.stringify(['Crime', 'Drama', 'Thriller']),
      ipType: 'Adaptation-Comic',
      franchiseId: 'batman',
      sequelNumber: null,
      festivalPremiere: 'VENICE',
      awardsPlaySignals: true,
      rating: 'R',
      runtime: 122,
      status: 'HISTORICAL',
      year: 2019,
      tomatometer: 68,
      tags: ['festival_premiere_boost', 'awards_play_signals'],
    },
    {
      title: '1917',
      releaseDate: new Date('2019-12-25'),
      studio: 'Universal',
      distributionType: 'Limited',
      genres: JSON.stringify(['Drama', 'War']),
      ipType: 'Original',
      festivalPremiere: 'NONE',
      awardsPlaySignals: true,
      rating: 'R',
      runtime: 119,
      status: 'HISTORICAL',
      year: 2019,
      tomatometer: 89,
      tags: ['awards_play_signals'],
    },
    {
      title: 'Lady Bird',
      releaseDate: new Date('2017-11-03'),
      studio: 'A24',
      distributionType: 'Limited',
      genres: JSON.stringify(['Comedy', 'Drama']),
      ipType: 'Original',
      festivalPremiere: 'TORONTO',
      awardsPlaySignals: true,
      rating: 'R',
      runtime: 94,
      status: 'HISTORICAL',
      year: 2017,
      tomatometer: 99,
      tags: ['festival_premiere_boost', 'awards_play_signals', 'prestige_studio'],
    },
    {
      title: 'Spider-Man: No Way Home',
      releaseDate: new Date('2021-12-17'),
      studio: 'Sony Pictures',
      distributionType: 'Wide',
      genres: JSON.stringify(['Action', 'Adventure', 'Fantasy', 'Sci-Fi']),
      ipType: 'Sequel',
      franchiseId: 'spiderman',
      sequelNumber: 3,
      festivalPremiere: 'NONE',
      awardsPlaySignals: false,
      rating: 'PG-13',
      runtime: 148,
      status: 'HISTORICAL',
      year: 2021,
      tomatometer: 93,
      tags: [],
    },
    {
      title: 'Top Gun: Maverick',
      releaseDate: new Date('2022-05-27'),
      studio: 'Paramount',
      distributionType: 'Wide',
      genres: JSON.stringify(['Action', 'Drama']),
      ipType: 'Sequel',
      franchiseId: 'topgun',
      sequelNumber: 2,
      festivalPremiere: 'CANNES',
      awardsPlaySignals: false,
      rating: 'PG-13',
      runtime: 130,
      status: 'HISTORICAL',
      year: 2022,
      tomatometer: 96,
      tags: ['festival_premiere_boost'],
    },
    {
      title: 'The Grand Budapest Hotel',
      releaseDate: new Date('2014-03-07'),
      studio: 'Searchlight Pictures',
      distributionType: 'Limited',
      genres: JSON.stringify(['Adventure', 'Comedy', 'Drama']),
      ipType: 'Original',
      festivalPremiere: 'BERLIN',
      awardsPlaySignals: true,
      rating: 'R',
      runtime: 99,
      status: 'HISTORICAL',
      year: 2014,
      tomatometer: 92,
      tags: ['festival_premiere_boost', 'awards_play_signals', 'prestige_studio'],
    },
    {
      title: 'Interstellar',
      releaseDate: new Date('2014-11-07'),
      studio: 'Paramount',
      distributionType: 'Wide',
      genres: JSON.stringify(['Adventure', 'Drama', 'Sci-Fi']),
      ipType: 'Original',
      festivalPremiere: 'NONE',
      awardsPlaySignals: false,
      rating: 'PG-13',
      runtime: 169,
      status: 'HISTORICAL',
      year: 2014,
      tomatometer: 73,
      tags: [],
    },
    {
      title: 'Black Panther',
      releaseDate: new Date('2018-02-16'),
      studio: 'Marvel Studios',
      distributionType: 'Wide',
      genres: JSON.stringify(['Action', 'Adventure', 'Sci-Fi']),
      ipType: 'Adaptation-Comic',
      franchiseId: 'marvel',
      sequelNumber: null,
      festivalPremiere: 'NONE',
      awardsPlaySignals: true,
      rating: 'PG-13',
      runtime: 134,
      status: 'HISTORICAL',
      year: 2018,
      tomatometer: 96,
      tags: ['awards_play_signals'],
    },
    {
      title: 'The Batman',
      releaseDate: new Date('2022-03-04'),
      studio: 'Warner Bros.',
      distributionType: 'Wide',
      genres: JSON.stringify(['Action', 'Crime', 'Drama']),
      ipType: 'Adaptation-Comic',
      franchiseId: 'batman',
      sequelNumber: null,
      festivalPremiere: 'NONE',
      awardsPlaySignals: false,
      rating: 'PG-13',
      runtime: 176,
      status: 'HISTORICAL',
      year: 2022,
      tomatometer: 85,
      tags: [],
    },
  ];

  for (const movieData of historicalMovies) {
    const { tags: movieTags, tomatometer, ...movieFields } = movieData;
    
    // Check if movie exists (by title + year)
    const existing = await prisma.movie.findFirst({
      where: {
        title: movieData.title,
        year: movieData.year,
      },
    });

    let movie;
    if (existing) {
      // Update existing
      movie = await prisma.movie.update({
        where: { id: existing.id },
        data: movieFields as any,
      });
    } else {
      // Create new
      movie = await prisma.movie.create({
        data: movieFields as any,
      });
    }

    // Create or update outcome
    const existingOutcome = await prisma.outcome.findFirst({
      where: { movieId: movie.id, isFinal: true },
    });

    if (existingOutcome) {
      await prisma.outcome.update({
        where: { id: existingOutcome.id },
        data: {
          tomatometer,
          isFinal: true,
        },
      });
    } else {
      await prisma.outcome.create({
        data: {
          movieId: movie.id,
          tomatometer,
          isFinal: true,
          snapshotDate: new Date(),
        },
      });
    }

    // Create movie tags (delete existing first for clean seed)
    await prisma.movieTag.deleteMany({
      where: { movieId: movie.id },
    });

    for (const tagKey of movieTags || []) {
      const tag = tagMap[tagKey];
      if (tag) {
        // Check if movie tag already exists (by movieId + tagId)
        const existing = await prisma.movieTag.findFirst({
          where: {
            movieId: movie.id,
            tagId: tag.id,
          },
        });

        if (existing) {
          await prisma.movieTag.update({
            where: { id: existing.id },
            data: {
              value: 'true',
              provenance: 'MANUAL',
            },
          });
        } else {
          await prisma.movieTag.create({
            data: {
              movieId: movie.id,
              tagId: tag.id,
              value: 'true',
              provenance: 'MANUAL',
            },
          });
        }
      }
    }
  }
  console.log(`Seeded ${historicalMovies.length} historical movies with outcomes`);

  // Seed a few upcoming movies (no outcomes yet)
  console.log('Seeding upcoming movies...');
  const upcomingMovies = [
    {
      title: 'Dune: Part Two',
      releaseDate: new Date('2024-03-01'),
      studio: 'Warner Bros.',
      distributionType: 'Wide',
      genres: JSON.stringify(['Sci-Fi', 'Adventure', 'Drama']),
      ipType: 'Sequel',
      franchiseId: 'dune',
      sequelNumber: 2,
      festivalPremiere: 'NONE',
      awardsPlaySignals: true,
      rating: 'PG-13',
      runtime: 166,
      status: 'UPCOMING',
      year: 2024,
      tags: ['awards_play_signals'],
    },
    {
      title: 'Inside Out 2',
      releaseDate: new Date('2024-06-14'),
      studio: 'Pixar',
      distributionType: 'Wide',
      genres: JSON.stringify(['Animation', 'Comedy', 'Family']),
      ipType: 'Sequel',
      franchiseId: 'insideout',
      sequelNumber: 2,
      festivalPremiere: 'NONE',
      awardsPlaySignals: false,
      rating: 'PG',
      runtime: null,
      status: 'UPCOMING',
      year: 2024,
      tags: ['animated_family_boost'],
    },
  ];

  for (const movieData of upcomingMovies) {
    const { tags: movieTags, ...movieFields } = movieData;
    
    const movie = await prisma.movie.create({
      data: movieFields as any,
    });

    // Create movie tags
    for (const tagKey of movieTags || []) {
      const tag = tagMap[tagKey];
      if (tag) {
        await prisma.movieTag.create({
          data: {
            movieId: movie.id,
            tagId: tag.id,
            value: 'true',
            provenance: 'MANUAL',
          },
        });
      }
    }
  }
  console.log(`Seeded ${upcomingMovies.length} upcoming movies`);

  // Summary
  const movieCount = await prisma.movie.count();
  const outcomeCount = await prisma.outcome.count();
  const tagCount = await prisma.tag.count();
  const movieTagCount = await prisma.movieTag.count();

  console.log('\n=== SEED SUMMARY ===');
  console.log(`Movies: ${movieCount}`);
  console.log(`Outcomes: ${outcomeCount}`);
  console.log(`Tags: ${tagCount}`);
  console.log(`MovieTags: ${movieTagCount}`);
  console.log('Seeding complete!');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

