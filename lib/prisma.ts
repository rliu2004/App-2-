import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

// Enable WAL mode for SQLite to reduce locking issues
if (!globalForPrisma.prisma) {
  // Execute PRAGMA on first connection (use queryRaw since PRAGMA returns results)
  prisma.$queryRawUnsafe('PRAGMA journal_mode=WAL;').catch((err) => {
    console.warn('[db] WAL mode skipped (non-fatal):', err);
  });
}

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

