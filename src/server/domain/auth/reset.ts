import 'server-only';

import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { getDb } from '../../db';
import { auditLog, passwordResetTokens, users } from '../../db/schema';
import { hashToken } from '../../auth/crypto';
import { consumeRateLimit, ipKey, RATE_LIMITS } from '../../auth/rate-limit';
import { revokeAllSessionsForUser } from '../../auth/session';
import { rateLimited, validation } from '../errors';

/**
 * Completes a reset from a link an admin issued (see issuePasswordReset).
 *
 * Rate-limited per address so tokens cannot be guessed at speed; every
 * failure gives the same message, so an invalid, used and expired link look
 * alike. On success every session of the account ends, in case the reset
 * was prompted by a stolen password.
 */
export async function completePasswordReset(token: string, newPasswordHash: string, ip: string): Promise<void> {
  const limit = await consumeRateLimit(ipKey('password-reset', ip), RATE_LIMITS.passwordReset);
  if (!limit.allowed) throw rateLimited(limit.retryAfterSeconds);

  const db = await getDb();
  const [row] = await db
    .update(passwordResetTokens)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(passwordResetTokens.tokenHash, hashToken(token)),
        isNull(passwordResetTokens.usedAt),
        gt(passwordResetTokens.expiresAt, new Date()),
      ),
    )
    .returning({ userId: passwordResetTokens.userId });
  if (!row) throw validation('This reset link is invalid or has expired. Ask an administrator for a new one.');

  // A reset also lifts a lockout: being locked out is the usual reason for one.
  await db
    .update(users)
    .set({ passwordHash: newPasswordHash, failedLoginCount: 0, lockedUntil: null, updatedAt: sql`now()` })
    .where(eq(users.id, row.userId));
  await db.insert(auditLog).values({ actorId: row.userId, action: 'auth.password_reset.completed', metadata: {} });
  await revokeAllSessionsForUser(row.userId);
}
