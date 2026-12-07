import 'server-only';

import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '../../db';
import { eras, eraTranslations } from '../../db/schema';
import { requirePermission } from '../guard';
import { notFound, validation } from '../errors';
import { assertSlugAvailable, recordAudit, replaceTranslations, slugSchema, type TranslationInput } from './shared';

export const ERA_TRANSLATION_FIELDS = ['name', 'dateLabel', 'description'] as const;

const year = z.coerce.number().int().min(-10000).max(3000).nullable().optional();

export const eraInputSchema = z.object({
  destinationId: z.string().uuid(),
  slug: slugSchema,
  startYear: year,
  endYear: year,
  position: z.coerce.number().int().min(0).max(1000).default(0),
});

export type EraInput = z.infer<typeof eraInputSchema>;

function assertYearsInOrder(input: EraInput): void {
  if (input.startYear != null && input.endYear != null && input.endYear < input.startYear) {
    throw validation('The end year is before the start year.', { endYear: 'Must be after the start year' });
  }
}

export async function listErasForAdmin(destinationId?: string) {
  await requirePermission('content:read');
  const db = await getDb();
  const rows = await db
    .select()
    .from(eras)
    .where(destinationId ? eq(eras.destinationId, destinationId) : undefined)
    .orderBy(asc(eras.position), asc(eras.startYear));
  if (rows.length === 0) return [];
  const translations = await db.select().from(eraTranslations);
  return rows.map((era) => ({ ...era, translations: translations.filter((t) => t.eraId === era.id) }));
}

export async function getEraForAdmin(id: string) {
  await requirePermission('content:read');
  const db = await getDb();
  const [era] = await db.select().from(eras).where(eq(eras.id, id)).limit(1);
  if (!era) throw notFound('Era not found');
  const translations = await db.select().from(eraTranslations).where(eq(eraTranslations.eraId, id));
  return { ...era, translations };
}

/** Used by the heritage-site form: an era must belong to the site's own destination. */
export async function assertEraInDestination(eraId: string, destinationId: string): Promise<void> {
  const db = await getDb();
  const [row] = await db
    .select({ id: eras.id })
    .from(eras)
    .where(and(eq(eras.id, eraId), eq(eras.destinationId, destinationId)))
    .limit(1);
  if (!row) throw validation('Choose an era of the same destination.', { eraId: 'Not an era of this destination' });
}

export async function createEra(input: EraInput, translations: TranslationInput[]): Promise<string> {
  const auth = await requirePermission('content:write');
  assertYearsInOrder(input);
  const db = await getDb();
  await assertSlugAvailable({
    table: eras,
    slugColumn: eras.slug,
    idColumn: eras.id,
    slug: input.slug,
    scope: eq(eras.destinationId, input.destinationId),
  });
  const [row] = await db
    .insert(eras)
    .values({
      destinationId: input.destinationId,
      slug: input.slug,
      startYear: input.startYear ?? null,
      endYear: input.endYear ?? null,
      position: input.position,
    })
    .returning({ id: eras.id });
  const id = row!.id;
  await replaceTranslations({ table: eraTranslations, parentColumn: eraTranslations.eraId, parentId: id, rows: translations });
  await recordAudit({ actorId: auth.user.id, action: 'era.create', entityType: 'era', entityId: id, metadata: { slug: input.slug } });
  return id;
}

export async function updateEra(id: string, input: EraInput, translations: TranslationInput[]): Promise<void> {
  const auth = await requirePermission('content:write');
  assertYearsInOrder(input);
  const db = await getDb();
  const [existing] = await db.select({ id: eras.id }).from(eras).where(eq(eras.id, id)).limit(1);
  if (!existing) throw notFound('Era not found');
  await assertSlugAvailable({
    table: eras,
    slugColumn: eras.slug,
    idColumn: eras.id,
    slug: input.slug,
    scope: eq(eras.destinationId, input.destinationId),
    excludeId: id,
  });
  await db
    .update(eras)
    .set({
      destinationId: input.destinationId,
      slug: input.slug,
      startYear: input.startYear ?? null,
      endYear: input.endYear ?? null,
      position: input.position,
      updatedAt: new Date(),
    })
    .where(eq(eras.id, id));
  await replaceTranslations({ table: eraTranslations, parentColumn: eraTranslations.eraId, parentId: id, rows: translations });
  await recordAudit({ actorId: auth.user.id, action: 'era.update', entityType: 'era', entityId: id });
}

/** Sites in the era keep existing; their era link is cleared by the foreign key. */
export async function deleteEra(id: string): Promise<void> {
  const auth = await requirePermission('content:publish');
  const db = await getDb();
  await db.delete(eras).where(eq(eras.id, id));
  await recordAudit({ actorId: auth.user.id, action: 'era.delete', entityType: 'era', entityId: id });
}
