'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { assertSameOrigin, getClientIp } from '../auth/cookies';
import { CACHE_TAGS } from '../domain/public/cache';
import { isDomainError } from '../domain/errors';
import { contributionInputSchema, submitContribution } from '../domain/public/contributions';
import { moderateContribution } from '../domain/admin/contributions';
import { fail, field, zodFields, type ActionResult } from '../domain/admin/shared';
import { getTranslator, isAppLocale } from '@/lib/i18n';
import { DEFAULT_LOCALE } from '@/lib/i18n/config';

/** Public: a visitor shares a memory. It is stored as pending until a moderator approves it. */
export async function submitContributionAction(
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  await assertSameOrigin();
  const raw = field(formData, 'locale');
  const locale = isAppLocale(raw) ? raw : DEFAULT_LOCALE;
  const t = getTranslator(locale);

  // Honeypot: hidden from people, filled by bots. Pretend it worked.
  if (field(formData, 'website')) return { ok: true, message: t('contribute.thanks') };

  const parsed = contributionInputSchema.safeParse({
    destinationSlug: field(formData, 'destination'),
    name: field(formData, 'name') ?? '',
    topic: field(formData, 'topic') ?? undefined,
    note: field(formData, 'note') ?? '',
    locale,
  });
  if (!parsed.success) return fail(t('contribute.invalid'), zodFields(parsed.error));

  try {
    await submitContribution(parsed.data, await getClientIp());
  } catch (error) {
    if (isDomainError(error)) return fail(error.code === 'rate_limited' ? t('contribute.tooMany') : t('contribute.invalid'));
    throw error;
  }
  return { ok: true, message: t('contribute.thanks') };
}

/** Admin: approve or reject. Approval makes it public, so the page caches are cleared. */
export async function moderateContributionAction(formData: FormData): Promise<void> {
  await assertSameOrigin();
  const id = field(formData, 'id');
  const decision = field(formData, 'decision');
  const raw = field(formData, 'locale');
  const locale = isAppLocale(raw) ? raw : DEFAULT_LOCALE;
  if (!id || (decision !== 'approved' && decision !== 'rejected')) return;
  await moderateContribution(id, decision);
  revalidateTag(CACHE_TAGS.content);
  revalidatePath(`/${locale}`, 'layout');
}
