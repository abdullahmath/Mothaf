import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslator, isAppLocale, type AppLocale } from '@/lib/i18n';
import { getEraForAdmin } from '@/server/domain/admin/eras';
import { listDestinationsForAdmin } from '@/server/domain/admin/destinations';
import { isDomainError } from '@/server/domain/errors';
import { AdminPage } from '@/components/admin/AdminPage';
import { EraForm } from '@/components/admin/EraForm';
import { toTranslationValues } from '@/lib/content/translations';
import { DangerZone } from '@/components/admin/DangerZone';
import { deleteEraAction } from '@/server/actions/content';
import { can } from '@/server/domain/guard';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function EraEditPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: raw, id } = await params;
  if (!isAppLocale(raw)) notFound();
  const locale: AppLocale = raw;
  const t = getTranslator(locale);

  const [destinations, canPublish] = await Promise.all([listDestinationsForAdmin(), can('content:publish')]);
  const destinationOptions = destinations.map((destination) => ({
    value: destination.id,
    label:
      destination.translations.find((tr) => tr.locale === locale)?.name ??
      destination.translations[0]?.name ??
      destination.slug,
  }));
  const back = { backHref: `/${locale}/admin/eras`, backLabel: t('admin.eras') };

  if (id === 'new') {
    return (
      <AdminPage title={`${t('common.create')} — ${t('admin.eras')}`} {...back}>
        {destinationOptions.length === 0 ? (
          <p className="text-sm text-lime-dim">Create a destination first.</p>
        ) : (
          <EraForm
            locale={locale}
            destinationOptions={destinationOptions}
            values={{ destinationId: destinationOptions[0]!.value, slug: '', startYear: null, endYear: null, position: 0, translations: {} }}
          />
        )}
      </AdminPage>
    );
  }

  const era = await getEraForAdmin(id).catch((error) => {
    if (isDomainError(error) && error.code === 'not_found') notFound();
    throw error;
  });
  const title = era.translations.find((tr) => tr.locale === locale)?.name ?? era.translations[0]?.name ?? era.slug;

  return (
    <AdminPage title={title} description={era.slug} {...back}>
      <EraForm
        locale={locale}
        destinationOptions={destinationOptions}
        values={{
          id: era.id,
          destinationId: era.destinationId,
          slug: era.slug,
          startYear: era.startYear,
          endYear: era.endYear,
          position: era.position,
          translations: toTranslationValues(era.translations),
        }}
      />
      {canPublish && (
        <DangerZone
          action={deleteEraAction}
          id={era.id}
          locale={locale}
          label={t('common.delete')}
          warning="Sites in this era are kept; they just lose their era."
        />
      )}
    </AdminPage>
  );
}
