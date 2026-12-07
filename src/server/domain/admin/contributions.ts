import 'server-only';

import { desc, eq, sql } from 'drizzle-orm';
import { getDb } from '../../db';
import { contributions } from '../../db/schema';
import { requirePermission } from '../guard';
import { notFound } from '../errors';
import { recordAudit } from './shared';

/** Moderation is a publishing decision, so reading and deciding both need content:publish. */
export async function listContributionsForAdmin() {
  await requirePermission('content:publish');
  const db = await getDb();
  return db
    .select()
    .from(contributions)
    .orderBy(sql`${contributions.status} = 'pending' desc`, desc(contributions.createdAt))
    .limit(300);
}

export async function moderateContribution(id: string, status: 'approved' | 'rejected'): Promise<void> {
  const auth = await requirePermission('content:publish');
  const db = await getDb();
  const [row] = await db
    .update(contributions)
    .set({ status, reviewedBy: auth.user.id, reviewedAt: new Date() })
    .where(eq(contributions.id, id))
    .returning({ id: contributions.id });
  if (!row) throw notFound('Contribution not found');
  await recordAudit({ actorId: auth.user.id, action: `contribution.${status}`, entityType: 'contribution', entityId: id });
}
