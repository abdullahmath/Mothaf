'use client';

import { changeUserRoleAction, createUserAction, setUserStatusAction } from '@/server/actions/users';
import type { AppLocale } from '@/lib/i18n/config';
import { AdminForm, Field, Select, TextInput } from './AdminForm';

const roleLabel = (role: string) => role.replace('_', ' ');

/** `roles` holds only the roles the signed-in admin may grant. */
export function CreateUserForm({ locale, roles }: { locale: AppLocale; roles: string[] }) {
  return (
    <AdminForm action={createUserAction} submitLabel="Create user">
      {(state) => {
        const fieldError = (name: string) => (state && !state.ok ? state.fields?.[name] : undefined);
        return (
          <>
            <input type="hidden" name="locale" value={locale} />
            <Field label="Email" name="email" error={fieldError('email')}>
              <TextInput name="email" type="email" autoComplete="off" latin required />
            </Field>
            <Field label="Display name" name="displayName" error={fieldError('displayName')}>
              <TextInput name="displayName" required />
            </Field>
            <Field label="Role" name="role" error={fieldError('role')}>
              <Select name="role" defaultValue="content_editor" options={roles.map((r) => ({ value: r, label: roleLabel(r) }))} />
            </Field>
            <Field
              label="Temporary password (optional)"
              name="password"
              hint="At least 12 characters. Leave empty to get a one-time link instead, so they choose their own."
              error={fieldError('password')}
            >
              <TextInput name="password" type="password" autoComplete="new-password" latin />
            </Field>
          </>
        );
      }}
    </AdminForm>
  );
}

export function RoleForm({ locale, userId, role, roles }: { locale: AppLocale; userId: string; role: string; roles: string[] }) {
  return (
    <AdminForm action={changeUserRoleAction} submitLabel="Change role">
      {() => (
        <>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="userId" value={userId} />
          <select name="role" defaultValue={role} aria-label="Role" className="admin-select">
            {roles.map((r) => (
              <option key={r} value={r}>
                {roleLabel(r)}
              </option>
            ))}
          </select>
        </>
      )}
    </AdminForm>
  );
}

export function StatusForm({ locale, userId, status }: { locale: AppLocale; userId: string; status: string }) {
  const next = status === 'active' ? 'suspended' : 'active';
  return (
    <AdminForm action={setUserStatusAction} submitLabel={next === 'suspended' ? 'Suspend' : 'Reactivate'}>
      {() => (
        <>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="userId" value={userId} />
          <input type="hidden" name="status" value={next} />
        </>
      )}
    </AdminForm>
  );
}
