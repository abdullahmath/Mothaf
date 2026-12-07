import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { actAs, mockAuthCookies } from '../helpers/auth';

// Hoisted by Vitest, so it must come before the modules under test are used.
mockAuthCookies();

import { createTestDb, schema, type TestDb } from '../helpers/db';
import { makeUser } from '../helpers/fixtures';
import { verifyPassword } from '@/server/auth/password';
import { createSession, resolveSession } from '@/server/auth/session';
import { changeUserRole, createUser, createUserSchema, setUserStatus } from '@/server/domain/admin/users';

/**
 * User management: who may create, re-role and suspend whom, and the two
 * invariants that keep the platform administrable — nobody edits their own
 * account, and the last active super admin always remains.
 */

let db: TestDb;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});

afterAll(async () => {
  await close();
});

beforeEach(async () => {
  await db.delete(schema.sessions);
  await db.delete(schema.passwordResetTokens);
  await db.delete(schema.auditLog);
  await db.delete(schema.users);
  actAs(null);
});

const errorOf = (promise: Promise<unknown>) => promise.then(() => null).catch((e) => e);
const userRow = async (id: string) => (await db.select().from(schema.users).where(eq(schema.users.id, id)))[0]!;
const auditFor = async (id: string) =>
  (await db.select().from(schema.auditLog).where(eq(schema.auditLog.entityId, id))).map((e) => e.action);
const input = (role: 'content_editor' | 'super_admin' = 'content_editor', password?: string) =>
  createUserSchema.parse({ email: ` New.Person@Test.Local `, displayName: 'New Person', role, password });

describe('creating a user', () => {
  it('refuses roles without user management', async () => {
    const editor = await makeUser(db, 'content_editor');
    actAs({ id: editor.id, role: 'content_editor' });
    expect((await errorOf(createUser(input())))?.code).toBe('forbidden');
    actAs(null);
    expect((await errorOf(createUser(input())))?.code).toBe('unauthenticated');
  });

  it('lets only a super admin create a super admin', async () => {
    const admin = await makeUser(db, 'administrator');
    actAs({ id: admin.id, role: 'administrator' });
    expect((await errorOf(createUser(input('super_admin'))))?.code).toBe('forbidden');

    const owner = await makeUser(db, 'super_admin');
    actAs({ id: owner.id, role: 'super_admin' });
    const { id } = await createUser(input('super_admin', 'a-temporary-passphrase'));
    expect((await userRow(id)).role).toBe('super_admin');
  });

  it('stores a temporary password as a hash, with a normalised email', async () => {
    const admin = await makeUser(db, 'administrator');
    actAs({ id: admin.id, role: 'administrator' });
    const { id, reset } = await createUser(input('content_editor', 'a-temporary-passphrase'));
    const row = await userRow(id);
    expect(reset).toBeUndefined();
    expect(row.email).toBe('new.person@test.local');
    expect(await verifyPassword('a-temporary-passphrase', row.passwordHash)).toBe(true);
    expect(await auditFor(id)).toEqual(['user.created']);
  });

  it('returns a one-time reset link when no password is given', async () => {
    const admin = await makeUser(db, 'administrator');
    actAs({ id: admin.id, role: 'administrator' });
    const { id, reset } = await createUser(input());
    expect(reset?.token).toBeTruthy();
    expect(await db.select().from(schema.passwordResetTokens).where(eq(schema.passwordResetTokens.userId, id))).toHaveLength(1);
    expect(await auditFor(id)).toEqual(['user.created', 'user.password_reset_issued']);
  });

  it('refuses a duplicate email', async () => {
    const admin = await makeUser(db, 'administrator');
    actAs({ id: admin.id, role: 'administrator' });
    await createUser(input());
    expect((await errorOf(createUser(input())))?.code).toBe('conflict');
  });

  it('rejects a short temporary password at the schema', () => {
    expect(createUserSchema.safeParse({ email: 'a@b.co', displayName: 'A', role: 'analyst', password: 'short' }).success).toBe(false);
  });
});

describe('changing a role', () => {
  it('lets an administrator re-role ordinary users and records it', async () => {
    const admin = await makeUser(db, 'administrator');
    const editor = await makeUser(db, 'content_editor');
    actAs({ id: admin.id, role: 'administrator' });
    await changeUserRole(editor.id, 'event_manager');
    expect((await userRow(editor.id)).role).toBe('event_manager');
    const [entry] = await db.select().from(schema.auditLog).where(eq(schema.auditLog.entityId, editor.id));
    expect(entry).toMatchObject({ action: 'user.role_changed', actorId: admin.id, metadata: { from: 'content_editor', to: 'event_manager' } });
  });

  it('keeps an administrator from granting or removing super admin', async () => {
    const admin = await makeUser(db, 'administrator');
    const editor = await makeUser(db, 'content_editor');
    const owner = await makeUser(db, 'super_admin');
    actAs({ id: admin.id, role: 'administrator' });
    expect((await errorOf(changeUserRole(editor.id, 'super_admin')))?.code).toBe('forbidden');
    expect((await errorOf(changeUserRole(owner.id, 'analyst')))?.code).toBe('forbidden');
    expect((await userRow(owner.id)).role).toBe('super_admin');
  });

  it('refuses roles without user management', async () => {
    const editor = await makeUser(db, 'content_editor');
    const other = await makeUser(db, 'analyst');
    actAs({ id: editor.id, role: 'content_editor' });
    expect((await errorOf(changeUserRole(other.id, 'administrator')))?.code).toBe('forbidden');
  });

  it('refuses a change to your own role', async () => {
    const admin = await makeUser(db, 'administrator');
    actAs({ id: admin.id, role: 'administrator' });
    expect((await errorOf(changeUserRole(admin.id, 'analyst')))?.code).toBe('forbidden');
    const owner = await makeUser(db, 'super_admin');
    actAs({ id: owner.id, role: 'super_admin' });
    expect((await errorOf(changeUserRole(owner.id, 'administrator')))?.code).toBe('forbidden');
  });

  it('lets a super admin demote another while one active super admin remains', async () => {
    const first = await makeUser(db, 'super_admin');
    const second = await makeUser(db, 'super_admin');
    actAs({ id: first.id, role: 'super_admin' });
    await changeUserRole(second.id, 'administrator');
    expect((await userRow(second.id)).role).toBe('administrator');
  });

  it('never demotes the last active super admin', async () => {
    // Two owners demoting each other at once: the second request still
    // carries its session, but by then it is the only super admin left.
    const first = await makeUser(db, 'super_admin');
    const second = await makeUser(db, 'super_admin');
    actAs({ id: first.id, role: 'super_admin' });
    await changeUserRole(second.id, 'administrator');
    actAs({ id: second.id, role: 'super_admin' });
    expect((await errorOf(changeUserRole(first.id, 'administrator')))?.code).toBe('conflict');
    expect((await userRow(first.id)).role).toBe('super_admin');
  });

  it('does not count a suspended super admin as the one that remains', async () => {
    const first = await makeUser(db, 'super_admin');
    const second = await makeUser(db, 'super_admin');
    actAs({ id: first.id, role: 'super_admin' });
    await setUserStatus(second.id, 'suspended');
    actAs({ id: second.id, role: 'super_admin' });
    expect((await errorOf(changeUserRole(first.id, 'administrator')))?.code).toBe('conflict');
  });
});

describe('suspending and reactivating', () => {
  it('ends every session of the suspended account and records it', async () => {
    const admin = await makeUser(db, 'administrator');
    const editor = await makeUser(db, 'content_editor');
    const { token } = await createSession(editor.id, { ip: '203.0.113.1', userAgent: 'vitest' });
    expect(await resolveSession(token)).not.toBeNull();

    actAs({ id: admin.id, role: 'administrator' });
    await setUserStatus(editor.id, 'suspended');
    expect((await userRow(editor.id)).status).toBe('suspended');
    const sessions = await db.select().from(schema.sessions).where(eq(schema.sessions.userId, editor.id));
    expect(sessions.every((s) => s.revokedAt !== null)).toBe(true);

    await setUserStatus(editor.id, 'active');
    expect((await userRow(editor.id)).status).toBe('active');
    // Reactivating does not bring old sessions back.
    expect(await resolveSession(token)).toBeNull();
    expect(await auditFor(editor.id)).toEqual(['user.suspended', 'user.reactivated']);
  });

  it('keeps an administrator away from a super admin, and other roles away entirely', async () => {
    const admin = await makeUser(db, 'administrator');
    const owner = await makeUser(db, 'super_admin');
    const editor = await makeUser(db, 'content_editor');
    actAs({ id: admin.id, role: 'administrator' });
    expect((await errorOf(setUserStatus(owner.id, 'suspended')))?.code).toBe('forbidden');
    actAs({ id: editor.id, role: 'content_editor' });
    expect((await errorOf(setUserStatus(admin.id, 'suspended')))?.code).toBe('forbidden');
  });

  it('refuses to suspend yourself', async () => {
    const admin = await makeUser(db, 'administrator');
    actAs({ id: admin.id, role: 'administrator' });
    expect((await errorOf(setUserStatus(admin.id, 'suspended')))?.code).toBe('forbidden');
    expect((await userRow(admin.id)).status).toBe('active');
  });

  it('never suspends the last active super admin', async () => {
    const first = await makeUser(db, 'super_admin');
    const second = await makeUser(db, 'super_admin');
    actAs({ id: first.id, role: 'super_admin' });
    await setUserStatus(second.id, 'suspended');
    actAs({ id: second.id, role: 'super_admin' });
    expect((await errorOf(setUserStatus(first.id, 'suspended')))?.code).toBe('conflict');
    expect((await userRow(first.id)).status).toBe('active');
  });

  it('answers not found for an unknown user', async () => {
    const admin = await makeUser(db, 'administrator');
    actAs({ id: admin.id, role: 'administrator' });
    expect((await errorOf(setUserStatus('00000000-0000-0000-0000-000000000000', 'suspended')))?.code).toBe('not_found');
  });
});
