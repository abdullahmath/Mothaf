'use server';

import { revalidatePath } from 'next/cache';
import { assertSameOrigin } from '../auth/cookies';
import { isDomainError } from '../domain/errors';
import { fail, field, zodFields, type ActionResult } from '../domain/admin/shared';
import {
  changeUserRole,
  createUser,
  createUserSchema,
  RESET_LINK_MINUTES,
  setUserStatus,
  userRoleSchema,
  userStatusSchema,
} from '../domain/admin/users';
import { DEFAULT_LOCALE, isAppLocale } from '@/lib/i18n/config';
import { env } from '../config/env';

/**
 * User management. Every rule (who may manage whom, no self-edits, never
 * losing the last super admin) lives in the domain layer; these only parse
 * the form and report the outcome.
 */

function localeOf(formData: FormData) {
  const raw = field(formData, 'locale');
  return isAppLocale(raw) ? raw : DEFAULT_LOCALE;
}

function toResult(error: unknown): ActionResult {
  if (isDomainError(error)) return fail(error.message, error.fields);
  throw error;
}

export async function createUserAction(_previous: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await assertSameOrigin();
  const locale = localeOf(formData);
  // Read raw, not trimmed — same reasoning as the login form.
  const rawPassword = formData.get('password');
  const parsed = createUserSchema.safeParse({
    email: field(formData, 'email') ?? '',
    displayName: field(formData, 'displayName') ?? '',
    role: field(formData, 'role'),
    password: typeof rawPassword === 'string' && rawPassword.length > 0 ? rawPassword : undefined,
  });
  if (!parsed.success) return fail('Please check the highlighted fields.', zodFields(parsed.error));

  try {
    const { reset } = await createUser(parsed.data);
    revalidatePath(`/${locale}/admin/users`);
    if (!reset) {
      return { ok: true, message: 'Account created. Give them the temporary password privately and ask them to change it.' };
    }
    const link = `${env().APP_ORIGIN}/${locale}/admin/reset#${reset.token}`;
    return {
      ok: true,
      message: `Account created. Send this link privately so they can set a password. It works once and expires in ${RESET_LINK_MINUTES} minutes: ${link}`,
    };
  } catch (error) {
    return toResult(error);
  }
}

export async function changeUserRoleAction(_previous: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await assertSameOrigin();
  const userId = field(formData, 'userId');
  const role = userRoleSchema.safeParse(field(formData, 'role'));
  if (!userId || !role.success) return fail('Choose a role.');
  try {
    await changeUserRole(userId, role.data);
    revalidatePath(`/${localeOf(formData)}/admin/users`);
    return { ok: true, message: 'Role changed.' };
  } catch (error) {
    return toResult(error);
  }
}

export async function setUserStatusAction(_previous: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await assertSameOrigin();
  const userId = field(formData, 'userId');
  const status = userStatusSchema.safeParse(field(formData, 'status'));
  if (!userId || !status.success) return fail('Missing user.');
  try {
    await setUserStatus(userId, status.data);
    revalidatePath(`/${localeOf(formData)}/admin/users`);
    return { ok: true, message: status.data === 'suspended' ? 'Account suspended and signed out.' : 'Account reactivated.' };
  } catch (error) {
    return toResult(error);
  }
}
