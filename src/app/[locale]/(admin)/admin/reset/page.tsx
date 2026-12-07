import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslator, isAppLocale, type AppLocale } from '@/lib/i18n';
import { ResetPasswordForm } from '@/components/admin/ResetPasswordForm';
import { Wordmark } from '@/components/chrome/Wordmark';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Set a new password',
  robots: { index: false, follow: false },
  // The token is in the fragment, but keep the page itself out of any referrer too.
  referrer: 'no-referrer',
};

export default async function ResetPasswordPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  if (!isAppLocale(raw)) notFound();
  const locale: AppLocale = raw;
  const t = getTranslator(locale);

  return (
    <div className="grid min-h-dvh place-items-center px-5 py-16">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-3 text-lime">
          <Wordmark size={28} />
          <span className="display text-xl">{t('common.appName')}</span>
        </div>
        <h1 className="display mb-6 text-2xl text-lime">Set a new password</h1>
        <ResetPasswordForm locale={locale} />
      </div>
    </div>
  );
}
