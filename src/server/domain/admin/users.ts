import 'server-only';

import { and, asc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '../../db';
import { passwordResetTokens, userRoleEnum, users, userStatusEnum } from '../../db/schema';
import { generateToken, hashToken } from '../../auth/crypto';
import { hashPassword, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../../auth/password';
import { canManageUserWithRole, type Role } from '../../auth/permissions';
import { revokeAllSessionsForUser } from '../../auth/session';
import { requirePermission } from '../guard';
import { conflict, forbidden, notFound } from '../errors';
import { normalizeEmail } from '../auth/login';
import { recordAudit, requiredText } from './shared';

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
  return rows.map((user) => ({
    ...user,
    manageable: canManageUserWithRole(auth.user.role, user.role),
    isSelf: user.id === auth.user.id,
  }));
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

export const userRoleSchema = z.enum(userRoleEnum.enumValues);
export const userStatusSchema = z.enum(userStatusEnum.enumValues);

export const createUserSchema = z.object({
  email: z.string().trim().max(320).email('Enter a valid email address').transform(normalizeEmail),
  displayName: requiredText(200),
  role: userRoleSchema,
  /** Absent: the account gets a one-time reset link instead of a password. */
  password: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH).optional(),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;

/**
 * Creates an account. With no temporary password, the stored hash is of a
 * random value nobody knows and a reset link is returned for the admin to
 * hand over, so the new user sets their own password.
 */
export async function createUser(
  input: CreateUserInput,
): Promise<{ id: string; reset?: { token: string; expiresAt: Date } }> {
  const auth = await requirePermission('user:write');
  if (!canManageUserWithRole(auth.user.role, input.role)) throw forbidden('Only a super admin can create a super admin');

  const db = await getDb();
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1);
  if (existing) throw conflict('An account with this email address already exists');

  const passwordHash = await hashPassword(input.password ?? generateToken());
  const [row] = await db
    .insert(users)
    .values({ email: input.email, displayName: input.displayName, role: input.role, passwordHash })
    .returning({ id: users.id });
  const id = row!.id;

  await recordAudit({
    actorId: auth.user.id,
    action: 'user.created',
    entityType: 'user',
    entityId: id,
    metadata: { role: input.role, withPassword: Boolean(input.password) },
  });
  if (input.password) return { id };
  return { id, reset: await issuePasswordReset(id) };
}

/**
 * Loads the target for a change and applies the rules every change shares:
 * nobody edits their own account here, and only a super admin touches a
 * super admin.
 */
async function loadManageableTarget(userId: string) {
  const auth = await requirePermission('user:write');
  if (userId === auth.user.id) throw forbidden('You cannot change your own role or status');
  const db = await getDb();
  const [target] = await db
    .select({ id: users.id, role: users.role, status: users.status })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!target) throw notFound('User not found');
  if (!canManageUserWithRole(auth.user.role, target.role)) throw forbidden('Only a super admin can change this account');
  return { auth, db, target };
}

type Db = Awaited<ReturnType<typeof getDb>>;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/**
 * Refuses to leave the platform without an active super admin.
 *
 * The rows are locked so two super admins demoting each other at the same
 * moment cannot both pass the check.
 */
async function assertAnotherActiveSuperAdmin(tx: Tx, userId: string): Promise<void> {
  const active = await tx
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.role, 'super_admin'), eq(users.status, 'active')))
    .for('update');
  if (!active.some((row) => row.id !== userId)) throw conflict('The last active super admin cannot be demoted or suspended');
}

export async function changeUserRole(userId: string, role: Role): Promise<void> {
  const { auth, db, target } = await loadManageableTarget(userId);
  if (!canManageUserWithRole(auth.user.role, role)) throw forbidden('Only a super admin can grant the super admin role');
  if (target.role === role) return;

  await db.transaction(async (tx) => {
    if (target.role === 'super_admin') await assertAnotherActiveSuperAdmin(tx, userId);
    await tx.update(users).set({ role, updatedAt: new Date() }).where(eq(users.id, userId));
  });
  await recordAudit({
    actorId: auth.user.id,
    action: 'user.role_changed',
    entityType: 'user',
    entityId: userId,
    metadata: { from: target.role, to: role },
  });
}

/** Suspending ends every session of the account at once. */
export async function setUserStatus(userId: string, status: z.infer<typeof userStatusSchema>): Promise<void> {
  const { auth, db, target } = await loadManageableTarget(userId);
  if (target.status === status) return;

  await db.transaction(async (tx) => {
    if (status === 'suspended' && target.role === 'super_admin') await assertAnotherActiveSuperAdmin(tx, userId);
    await tx.update(users).set({ status, updatedAt: new Date() }).where(eq(users.id, userId));
  });
  if (status === 'suspended') await revokeAllSessionsForUser(userId);
  await recordAudit({
    actorId: auth.user.id,
    action: status === 'suspended' ? 'user.suspended' : 'user.reactivated',
    entityType: 'user',
    entityId: userId,
  });
}
