import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { actAs, mockAuthCookies } from '../helpers/auth';

// Hoisted by Vitest, so it must come before the modules under test are used.
mockAuthCookies();

import { createTestDb, schema, type TestDb } from '../helpers/db';
import { makeDestination, makeUser } from '../helpers/fixtures';
import { listApprovedContributions, submitContribution } from '@/server/domain/public/contributions';
import { listContributionsForAdmin, moderateContribution } from '@/server/domain/admin/contributions';

/** Visitor contributions: stored as pending, public only after a publisher approves them. */

let db: TestDb;
let close: () => Promise<void>;
let ipCounter = 0;
const ip = () => `192.0.2.${++ipCounter % 250}`;
const errorOf = (promise: Promise<unknown>) => promise.then(() => null).catch((e) => e);

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});

afterAll(async () => {
  await close();
});

beforeEach(async () => {
  await db.delete(schema.contributions);
  await db.delete(schema.destinations);
  await db.delete(schema.users);
  await db.delete(schema.rateLimits);
});

const memory = (destinationSlug: string) => ({
  destinationSlug,
  name: 'Rana',
  topic: 'Crafts',
  note: 'The copper workshop near the souq.',
  locale: 'en' as const,
});

describe('contributions', () => {
  it('stores a submission as pending and shows it only after approval', async () => {
    const destination = await makeDestination(db, { slug: 'coast-town', status: 'published' });
    await submitContribution(memory('coast-town'), ip());
    expect(await listApprovedContributions(destination.id)).toHaveLength(0);

    const editor = await makeUser(db, 'content_editor');
    actAs({ id: editor.id, role: 'content_editor' });
    expect((await errorOf(listContributionsForAdmin()))?.code).toBe('forbidden');

    const admin = await makeUser(db, 'administrator');
    actAs({ id: admin.id, role: 'administrator' });
    const [pending] = await listContributionsForAdmin();
    expect(pending?.status).toBe('pending');
    expect(pending?.ipHash).not.toContain('192.0.2');

    actAs({ id: editor.id, role: 'content_editor' });
    expect((await errorOf(moderateContribution(pending!.id, 'approved')))?.code).toBe('forbidden');

    actAs({ id: admin.id, role: 'administrator' });
    await moderateContribution(pending!.id, 'approved');
    const shown = await listApprovedContributions(destination.id);
    expect(shown.map((c) => c.note)).toEqual(['The copper workshop near the souq.']);
  });

  it('refuses a destination that is not published', async () => {
    await makeDestination(db, { slug: 'hidden-town', status: 'draft' });
    expect((await errorOf(submitContribution(memory('hidden-town'), ip())))?.code).toBe('not_found');
  });

  it('rate-limits one address', async () => {
    await makeDestination(db, { slug: 'busy-town', status: 'published' });
    const codes = [];
    for (let i = 0; i < 7; i++) codes.push((await errorOf(submitContribution(memory('busy-town'), '203.0.113.7')))?.code ?? 'ok');
    expect(codes.slice(0, 5)).toEqual(['ok', 'ok', 'ok', 'ok', 'ok']);
    expect(codes).toContain('rate_limited');
  });
});
