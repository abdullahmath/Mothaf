import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { actAs, mockAuthCookies } from '../helpers/auth';

// Hoisted by Vitest, so it must come before the modules under test are used.
mockAuthCookies();

import { createTestDb, schema, type TestDb } from '../helpers/db';
import { makeUser } from '../helpers/fixtures';
import { hashPassword, verifyPassword } from '@/server/auth/password';
import { createSession, resolveSession } from '@/server/auth/session';
import { issuePasswordReset } from '@/server/domain/admin/users';
import { completePasswordReset } from '@/server/domain/auth/reset';

/**
 * Admin-issued password reset links (there is no email service): who may
 * issue them, and that a link works once, only while fresh, and ends every
 * session of the account.
 */

let db: TestDb;
let close: () => Promise<void>;
const NEW = 'a-brand-new-passphrase';
let ipCounter = 0;
const ip = () => `198.51.100.${++ipCounter % 250}`; // fresh rate-limit bucket per call

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});

afterAll(async () => {
  await close();
});

beforeEach(async () => {
  await db.delete(schema.sessions);
  await db.delete(schema.passwordResetTokens);
  await db.delete(schema.users);
  await db.delete(schema.rateLimits);
});

const errorOf = (promise: Promise<unknown>) => promise.then(() => null).catch((e) => e);

describe('issuing a reset link', () => {
  it('lets an administrator reset an editor, but not a super admin', async () => {
    const admin = await makeUser(db, 'administrator');
    const editor = await makeUser(db, 'content_editor');
    const owner = await makeUser(db, 'super_admin');
    actAs({ id: admin.id, role: 'administrator' });

    await expect(issuePasswordReset(editor.id)).resolves.toHaveProperty('token');
    expect((await errorOf(issuePasswordReset(owner.id)))?.code).toBe('forbidden');
  });

  it('refuses roles without user management', async () => {
    const editor = await makeUser(db, 'content_editor');
    const other = await makeUser(db, 'content_editor');
    actAs({ id: editor.id, role: 'content_editor' });
    expect((await errorOf(issuePasswordReset(other.id)))?.code).toBe('forbidden');
  });

  it('stores only a hash of the token', async () => {
    const admin = await makeUser(db, 'administrator');
    const editor = await makeUser(db, 'content_editor');
    actAs({ id: admin.id, role: 'administrator' });
    const { token } = await issuePasswordReset(editor.id);
    const rows = await db.select().from(schema.passwordResetTokens);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.tokenHash).not.toContain(token);
  });
});

describe('completing a reset', () => {
  async function setup() {
    const admin = await makeUser(db, 'administrator');
    const editor = await makeUser(db, 'content_editor', await hashPassword('the-old-forgotten-one'));
    actAs({ id: admin.id, role: 'administrator' });
    return { editor, ...(await issuePasswordReset(editor.id)) };
  }

  it('sets the password, lifts a lockout, ends sessions, and works only once', async () => {
    const { editor, token } = await setup();
    await db
      .update(schema.users)
      .set({ failedLoginCount: 8, lockedUntil: new Date(Date.now() + 600_000) })
      .where(eq(schema.users.id, editor.id));
    const session = await createSession(editor.id, { ip: '192.0.2.1', userAgent: 'test' });

    await completePasswordReset(token, await hashPassword(NEW), ip());

    const [user] = await db.select().from(schema.users).where(eq(schema.users.id, editor.id));
    expect(await verifyPassword(NEW, user!.passwordHash)).toBe(true);
    expect(user!.failedLoginCount).toBe(0);
    expect(user!.lockedUntil).toBeNull();
    expect(await resolveSession(session.token)).toBeNull();

    expect((await errorOf(completePasswordReset(token, await hashPassword(NEW), ip())))?.code).toBe('validation');
  });

  it('rejects an expired link and one replaced by a newer link', async () => {
    const { editor, token: first } = await setup();
    const { token: second } = await issuePasswordReset(editor.id);
    expect((await errorOf(completePasswordReset(first, await hashPassword(NEW), ip())))?.code).toBe('validation');

    await db.update(schema.passwordResetTokens).set({ expiresAt: new Date(Date.now() - 1000) });
    expect((await errorOf(completePasswordReset(second, await hashPassword(NEW), ip())))?.code).toBe('validation');
  });

  it('rate-limits guessing from one address', async () => {
    await setup();
    const hash = await hashPassword(NEW);
    const codes = [];
    for (let i = 0; i < 5; i++) codes.push((await errorOf(completePasswordReset(`guess-${i}-xxxxxxxxxxxxxxxx`, hash, '203.0.113.99')))?.code);
    expect(codes).toContain('rate_limited');
  });
});
