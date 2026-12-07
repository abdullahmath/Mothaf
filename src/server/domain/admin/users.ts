import 'server-only';

import { and, asc, eq, isNull } from 'drizzle-orm';
import { getDb } from '../../db';
import { passwordResetTokens, users } from '../../db/schema';
import { generateToken, hashToken } from '../../auth/crypto';
import { canManageUserWithRole } from '../../auth/permissions';
import { requirePermission } from '../guard';
import { forbidden, notFound } from '../errors';
import { recordAudit } from './shared';

export const RESET_LINK_MINUTES = 60;

export async function listUsersForAdmin() {
  const auth = await requirePermission('user:read');
  const db = await getDb();
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      role: users.role,
      status: users.status,
      lastLoginAt: users.lastLoginAt,
    })
    .from(users)
    .orderBy(asc(users.email));
  return rows.map((user) => ({ ...user, manageable: canManageUserWithRole(auth.user.role, user.role) }));
}

/**
 * Creates a single-use reset token for another user and returns it once.
 *
 * There is no email service, so the admin hands the link over privately.
 * Only the hash is stored; issuing a new link voids any earlier unused one.
 */
export async function issuePasswordReset(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const auth = await requirePermission('user:write');
  const db = await getDb();

  const [target] = await db.select({ id: users.id, role: users.role }).from(users).where(eq(users.id, userId)).limit(1);
  if (!target) throw notFound('User not found');
  if (!canManageUserWithRole(auth.user.role, target.role)) throw forbidden('Only a super admin can reset this account');

  const token = generateToken();
  const expiresAt = new Date(Date.now() + RESET_LINK_MINUTES * 60_000);

  await db
    .update(passwordResetTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(passwordResetTokens.userId, userId), isNull(passwordResetTokens.usedAt)));
  await db.insert(passwordResetTokens).values({ userId, tokenHash: hashToken(token), expiresAt });

  await recordAudit({ actorId: auth.user.id, action: 'user.password_reset_issued', entityType: 'user', entityId: userId });
  return { token, expiresAt };
}
