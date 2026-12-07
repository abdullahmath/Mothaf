import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslator, isAppLocale, type AppLocale } from '@/lib/i18n';
import { listDestinationsForAdmin } from '@/server/domain/admin/destinations';
import { listErasForAdmin } from '@/server/domain/admin/eras';
import { can } from '@/server/domain/guard';
import { AdminPage, EmptyState } from '@/components/admin/AdminPage';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: isAppLocale(locale) ? getTranslator(locale)('admin.eras') : 'Timeline eras',
    robots: { index: false, follow: false },
  };
}

export default async function ErasAdminPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  if (!isAppLocale(raw)) notFound();
  const locale: AppLocale = raw;
  const t = getTranslator(locale);

  const [destinations, rows, mayWrite] = await Promise.all([
    listDestinationsForAdmin(),
    listErasForAdmin(),
    can('content:write'),
  ]);
  const destName = (id: string) => {
    const d = destinations.find((x) => x.id === id);
    return d?.translations.find((tr) => tr.locale === locale)?.name ?? d?.translations[0]?.name ?? d?.slug ?? '';
  };

  return (
    <AdminPage
      title={t('admin.eras')}
      actions={
        mayWrite ? (
          <Link href={`/${locale}/admin/eras/new`} className="btn btn-primary">
            + {t('common.create')}
          </Link>
        ) : null
      }
    >
      {rows.length === 0 ? (
        <EmptyState
          message={t('admin.emptyEras')}
          actionHref={mayWrite ? `/${locale}/admin/eras/new` : undefined}
          actionLabel={t('common.create')}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">{t('admin.eras')}</th>
                <th scope="col">{t('admin.destinations')}</th>
                <th scope="col">
                  <span className="visually-hidden">{t('common.edit')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((era) => {
                const tr = era.translations.find((x) => x.locale === locale) ?? era.translations[0];
                return (
                  <tr key={era.id}>
                    <td>
                      <Link href={`/${locale}/admin/eras/${era.id}`} className="text-lime transition-colors hover:text-verdigris-bright">
                        {tr?.name ?? era.slug}
                      </Link>
                      <p className="readout">{tr?.dateLabel ?? era.slug}</p>
                    </td>
                    <td className="text-sm text-lime-dim">{destName(era.destinationId)}</td>
                    <td>
                      <div className="flex justify-end">
                        <Link href={`/${locale}/admin/eras/${era.id}`} className="text-xs text-lime-dim transition-colors hover:text-lime">
                          {t('common.edit')}
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </AdminPage>
  );
}
