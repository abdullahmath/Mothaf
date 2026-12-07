import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslator, isAppLocale, type AppLocale } from '@/lib/i18n';
import { listUsersForAdmin } from '@/server/domain/admin/users';
import { can } from '@/server/domain/guard';
import { AdminPage } from '@/components/admin/AdminPage';
import { ResetLinkForm } from '@/components/admin/ResetLinkForm';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Users', robots: { index: false, follow: false } };

export default async function UsersAdminPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  if (!isAppLocale(raw)) notFound();
  const locale: AppLocale = raw;
  const t = getTranslator(locale);

  const [rows, mayWrite] = await Promise.all([listUsersForAdmin(), can('user:write')]);

  return (
    <AdminPage
      title={t('admin.users')}
      description="Without an email service, a forgotten password is reset with a one-time link that you send to the person yourself."
    >
      <div className="overflow-x-auto">
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">{t('admin.users')}</th>
              <th scope="col">Role</th>
              <th scope="col">Last sign-in</th>
              <th scope="col">
                <span className="visually-hidden">Password reset</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((user) => (
              <tr key={user.id}>
                <td>
                  <span className="text-lime">{user.displayName}</span>
                  <p className="readout">{user.email}</p>
                </td>
                <td className="text-sm text-lime-dim">
                  {user.role.replace('_', ' ')}
                  {user.status !== 'active' && ` · ${user.status}`}
                </td>
                <td className="text-sm text-lime-dim">{user.lastLoginAt?.toISOString().slice(0, 16).replace('T', ' ') ?? '—'}</td>
                <td>{mayWrite && user.manageable && <ResetLinkForm locale={locale} userId={user.id} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminPage>
  );
}
