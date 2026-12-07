import 'server-only';

import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '../../db';
import { contributions, destinations } from '../../db/schema';
import { hashIdentifier } from '../../auth/crypto';
import { consumeRateLimit, ipKey, RATE_LIMITS } from '../../auth/rate-limit';
import { notFound, rateLimited } from '../errors';

export const contributionInputSchema = z.object({
  destinationSlug: z.string().min(1).max(120),
  name: z.string().trim().min(1, 'Write your name').max(120),
  topic: z.string().trim().max(80).optional(),
  note: z.string().trim().min(1, 'Write your note').max(2000),
  locale: z.enum(['ar', 'en']),
});

export type ContributionInput = z.infer<typeof contributionInputSchema>;

/**
 * Stores a visitor's contribution as pending. Anonymous and public, so it is
 * rate-limited per address and the address is kept only as a hash.
 */
export async function submitContribution(input: ContributionInput, ip: string): Promise<void> {
  const limit = await consumeRateLimit(ipKey('contribution', ip), RATE_LIMITS.contribution);
  if (!limit.allowed) throw rateLimited(limit.retryAfterSeconds);

  const db = await getDb();
  const [destination] = await db
    .select({ id: destinations.id })
    .from(destinations)
    .where(and(eq(destinations.slug, input.destinationSlug), eq(destinations.status, 'published')))
    .limit(1);
  if (!destination) throw notFound('Destination not found');

  await db.insert(contributions).values({
    destinationId: destination.id,
    name: input.name,
    topic: input.topic || null,
    note: input.note,
    locale: input.locale,
    ipHash: hashIdentifier(ip),
  });
}

/** Approved contributions only; read by the cached destination page. */
export async function listApprovedContributions(destinationId: string, limit = 6) {
  const db = await getDb();
  return db
    .select({
      id: contributions.id,
      name: contributions.name,
      topic: contributions.topic,
      note: contributions.note,
      locale: contributions.locale,
      createdAt: contributions.createdAt,
    })
    .from(contributions)
    .where(and(eq(contributions.destinationId, destinationId), eq(contributions.status, 'approved')))
    .orderBy(desc(contributions.createdAt))
    .limit(limit);
}
