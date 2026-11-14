import { PrismaClient } from '@prisma/client'

/**
 * Prisma client backed by Supabase Postgres.
 *
 * DATABASE_URL points at Supabase's transaction pooler (port 6543,
 * `pgbouncer=true`), which is what serverless functions on Vercel need.
 * DIRECT_URL (port 5432, session pooler) is only used by Prisma CLI commands.
 */
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'production' ? ['error'] : ['query', 'error'],
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
