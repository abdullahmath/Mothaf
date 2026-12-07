'use client';

import { useEffect, useState } from 'react';
import { completePasswordResetAction } from '@/server/actions/auth';
import type { AppLocale } from '@/lib/i18n/config';
import { AdminForm, Field, TextInput } from './AdminForm';

/** The token arrives in the URL fragment, which the browser never sends to the server. */
export function ResetPasswordForm({ locale }: { locale: AppLocale }) {
  const [token, setToken] = useState('');
  useEffect(() => setToken(window.location.hash.slice(1)), []);

  return (
    <AdminForm action={completePasswordResetAction} submitLabel="Set new password">
      {(state) => {
        const fieldError = (name: string) => (state && !state.ok ? state.fields?.[name] : undefined);
        return (
          <>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="token" value={token} />
            <Field label="New password" name="newPassword" hint="At least 12 characters." error={fieldError('newPassword')}>
              <TextInput name="newPassword" type="password" autoComplete="new-password" latin required />
            </Field>
            <Field label="Repeat the new password" name="confirmPassword" error={fieldError('confirmPassword')}>
              <TextInput name="confirmPassword" type="password" autoComplete="new-password" latin required />
            </Field>
          </>
        );
      }}
    </AdminForm>
  );
}
