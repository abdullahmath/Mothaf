import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslator, isAppLocale, type AppLocale } from '@/lib/i18n';
import { listContributionsForAdmin } from '@/server/domain/admin/contributions';
import { moderateContributionAction } from '@/server/actions/contributions';
import { AdminPage, EmptyState, StatusPill } from '@/components/admin/AdminPage';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Contributions', robots: { index: false, follow: false } };

export default async function ContributionsAdminPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  if (!isAppLocale(raw)) notFound();
  const locale: AppLocale = raw;
  const t = getTranslator(locale);
  const rows = await listContributionsForAdmin();

  const decide = (id: string, decision: 'approved' | 'rejected', label: string) => (
    <form action={moderateContributionAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="decision" value={decision} />
      <input type="hidden" name="locale" value={locale} />
      <button type="submit" className="text-xs text-lime-dim transition-colors hover:text-lime">
        {label}
      </button>
    </form>
  );

  return (
    <AdminPage
      title={t('admin.contributions')}
      description="Sent in by visitors. Nothing appears on the site until it is approved."
    >
      {rows.length === 0 ? (
        <EmptyState message={t('contribute.none')} />
      ) : (
        <div className="overflow-x-auto">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Contribution</th>
                <th scope="col">{t('admin.status')}</th>
                <th scope="col">
                  <span className="visually-hidden">Moderation</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td lang={row.locale} dir="auto">
                    <span className="text-lime">{row.name}</span>
                    {row.topic && <span className="readout"> · {row.topic}</span>}
                    <p className="mt-1 max-w-prose whitespace-pre-line text-sm text-lime-dim">{row.note}</p>
                    <p className="readout">{row.createdAt.toISOString().slice(0, 16).replace('T', ' ')}</p>
                  </td>
                  <td>
                    <StatusPill
                      status={row.status === 'approved' ? 'published' : row.status === 'rejected' ? 'archived' : 'draft'}
                      label={row.status}
                    />
                  </td>
                  <td>
                    <div className="flex justify-end gap-3">
                      {row.status !== 'approved' && decide(row.id, 'approved', 'Approve')}
                      {row.status !== 'rejected' && decide(row.id, 'rejected', 'Reject')}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminPage>
  );
}
