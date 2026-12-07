import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslator, isAppLocale, type AppLocale } from '@/lib/i18n';
import { listUsersForAdmin } from '@/server/domain/admin/users';
import { requireAuth } from '@/server/domain/guard';
import { canManageUserWithRole, hasPermission } from '@/server/auth/permissions';
import { userRoleEnum } from '@/server/db/schema';
import { AdminPage } from '@/components/admin/AdminPage';
import { ResetLinkForm } from '@/components/admin/ResetLinkForm';
import { CreateUserForm, RoleForm, StatusForm } from '@/components/admin/UserForms';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Users', robots: { index: false, follow: false } };

export default async function UsersAdminPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  if (!isAppLocale(raw)) notFound();
  const locale: AppLocale = raw;
  const t = getTranslator(locale);

  const [rows, auth] = await Promise.all([listUsersForAdmin(), requireAuth()]);
  const mayWrite = hasPermission(auth.user.role, 'user:write');
  const roles = userRoleEnum.enumValues.filter((role) => canManageUserWithRole(auth.user.role, role));

  return (
    <AdminPage
      title={t('admin.users')}
      description="Without an email service, new accounts and forgotten passwords get a one-time link that you send to the person yourself. Suspending an account signs it out everywhere."
    >
      {mayWrite && (
        <details className="mb-8">
          <summary className="btn btn-quiet">New user</summary>
          <div className="mt-6 max-w-lg">
            <CreateUserForm locale={locale} roles={roles} />
          </div>
        </details>
      )}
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
              <th scope="col">
                <span className="visually-hidden">Role and status</span>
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
                <td>
                  {mayWrite && user.manageable && !user.isSelf && (
                    <div className="grid gap-4">
                      <RoleForm locale={locale} userId={user.id} role={user.role} roles={roles} />
                      <StatusForm locale={locale} userId={user.id} status={user.status} />
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminPage>
  );
}
