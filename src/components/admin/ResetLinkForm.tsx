'use client';

import { issuePasswordResetAction } from '@/server/actions/auth';
import type { AppLocale } from '@/lib/i18n/config';
import { AdminForm } from './AdminForm';

/** One button per user; the issued link appears in the form's result message, once. */
export function ResetLinkForm({ locale, userId }: { locale: AppLocale; userId: string }) {
  return (
    <AdminForm action={issuePasswordResetAction} submitLabel="Create reset link">
      {() => (
        <>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="userId" value={userId} />
        </>
      )}
    </AdminForm>
  );
}
