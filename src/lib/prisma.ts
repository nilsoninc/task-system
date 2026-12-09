import { PrismaClient } from '@prisma/client';
import { DEFAULT_SYSTEM_TIMEZONE, resolveSystemTimezone } from './timezone';

const globalForPrisma = global as unknown as { prisma: PrismaClient };

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    log: ['error', 'warn'],
  });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

/**
 * Resolve configured system timezone from global SystemSettings (defaults to Asia/Kolkata).
 */
export async function getServerSystemTimezone(): Promise<string> {
  try {
    const settings = await prisma.systemSettings.findUnique({
      where: { id: 'global-settings' },
      select: { timezone: true },
    });
    return resolveSystemTimezone(settings?.timezone || DEFAULT_SYSTEM_TIMEZONE);
  } catch {
    return DEFAULT_SYSTEM_TIMEZONE;
  }
}
