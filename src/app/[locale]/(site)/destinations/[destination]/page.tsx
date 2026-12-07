import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getTranslator, formatCount, isAppLocale, type AppLocale } from '@/lib/i18n';
import { getDestinationPage } from '@/server/domain/public/destinations';
import { isDomainError } from '@/server/domain/errors';
import { EventCard } from '@/components/content/EventCard';
import { ContributionForm } from '@/components/content/ContributionForm';
import { Model3DEmbed } from '@/components/content/Model3DEmbed';
import { buildSrcSet } from '@/lib/media/srcset';
import { localeAlternates } from '@/lib/seo/alternates';
import { JsonLd } from '@/components/seo/JsonLd';
import { env } from '@/server/config/env';

// Rendered on request, with the underlying queries served from the data
// cache (see server/domain/public/cache.ts). Prerendering these at build
// time would make `next build` require the production database.
export const dynamic = 'force-dynamic';

type Params = Promise<{ locale: string; destination: string }>;

async function load(params: Params) {
  const { locale, destination } = await params;
  if (!isAppLocale(locale)) notFound();
  try {
    return { locale: locale as AppLocale, page: await getDestinationPage(destination, locale) };
  } catch (error) {
    // A draft or missing destination is a 404 either way — telling an
    // anonymous visitor that a slug exists but is unpublished is a leak.
    if (isDomainError(error) && error.code === 'not_found') notFound();
    throw error;
  }
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, page } = await load(params);
  return {
    title: page.name,
    description: page.summary ?? page.tagline ?? undefined,
    alternates: localeAlternates(locale, `/destinations/${page.slug}`),
    openGraph: {
      title: page.name,
      description: page.summary ?? undefined,
      images: page.cover ? [{ url: page.cover.src }] : undefined,
    },
  };
}

export default async function DestinationPage({ params }: { params: Params }) {
  const { locale, page } = await load(params);
  const t = getTranslator(locale);

  const origin = env().APP_ORIGIN;
  const pageUrl = `${origin}/${locale}/destinations/${page.slug}`;

  // An editor-supplied link wins; coordinates are the fallback.
  const mapsHref =
    page.mapsUrl ??
    (page.latitude !== null && page.longitude !== null
      ? `https://www.google.com/maps?q=${page.latitude},${page.longitude}`
      : null);

  return (
    <article>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'TouristAttraction',
          name: page.name,
          description: page.summary ?? page.tagline ?? undefined,
          url: pageUrl,
          image: page.cover ? page.cover.src : undefined,
          ...(page.latitude !== null && page.longitude !== null
            ? {
                geo: {
                  '@type': 'GeoCoordinates',
                  latitude: page.latitude,
                  longitude: page.longitude,
                },
              }
            : {}),
          ...(page.countryCode ? { address: { '@type': 'PostalAddress', addressCountry: page.countryCode } } : {}),
        }}
      />

      {/* ---- Masthead ---------------------------------------------------- */}
      <header className="relative h-[52dvh] min-h-[380px] overflow-hidden border-b border-[var(--hairline)]">
        {page.cover ? (
          <img
            src={page.cover.src}
            srcSet={buildSrcSet(page.cover.sources)}
            sizes="100vw"
            alt={page.cover.alt ?? ''}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-stone-2 to-ink" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[color-mix(in_oklab,var(--color-ink)_92%,transparent)] via-[color-mix(in_oklab,var(--color-ink)_40%,transparent)] to-transparent" />

        <div className="absolute inset-x-0 bottom-0">
          <div className="mx-auto max-w-[1400px] px-5 pb-10 sm:px-8">
            <h1 className="display max-w-3xl text-3xl text-lime sm:text-5xl">{page.name}</h1>
            {page.tagline && <p className="mt-3 max-w-2xl text-lg text-lime-dim">{page.tagline}</p>}
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1400px] gap-16 px-5 py-16 sm:px-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="grid gap-16">
          {/* ---- About and history ----------------------------------------- */}
          {(page.description || page.historicalContext) && (
            <section className="grid gap-10">
              {page.description && (
                <div>
                  <h2 className="eyebrow mb-3">{t('destination.aboutTitle')}</h2>
                  <div className="prose-body max-w-prose">
                    {page.description.split('\n\n').map((paragraph, index) => (
                      <p key={index}>{paragraph}</p>
                    ))}
                  </div>
                </div>
              )}
              {page.historicalContext && (
                <div className="border-s-2 border-verdigris-deep ps-5">
                  <h2 className="eyebrow mb-3">{t('destination.historyTitle')}</h2>
                  <div className="prose-body max-w-prose">
                    {page.historicalContext.split('\n\n').map((paragraph, index) => (
                      <p key={index}>{paragraph}</p>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* ---- Heritage sites --------------------------------------------- */}
          {page.heritageSites.length > 0 && (
            <section>
              <header className="mb-8 flex items-baseline justify-between border-b border-[var(--hairline)] pb-4">
                <h2 className="display text-2xl text-lime">{t('destination.heritageSitesTitle')}</h2>
                <span className="readout">{String(page.heritageSites.length).padStart(2, '0')}</span>
              </header>

              <ul className="grid gap-6 sm:grid-cols-2">
                {page.heritageSites.map((site) => (
                  <li key={site.id}>
                    <Link
                      href={`/${locale}/destinations/${page.slug}/heritage/${site.slug}`}
                      className="group block"
                    >
                      <div className="relative aspect-16/10 overflow-hidden rounded-md border border-[var(--hairline)] bg-stone">
                        {site.cover ? (
                          <img
                            src={site.cover.src}
                            srcSet={buildSrcSet(site.cover.sources)}
                            sizes="(min-width: 640px) 40vw, 92vw"
                            alt={site.cover.alt ?? ''}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                          />
                        ) : (
                          <div className="h-full w-full bg-gradient-to-br from-stone-2 to-ink" />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-[color-mix(in_oklab,var(--color-ink)_70%,transparent)] to-transparent" />
                      </div>
                      <h3 className="display mt-3 text-lg text-lime transition-colors group-hover:text-verdigris-bright">
                        {site.title}
                      </h3>
                      {site.shortDescription && (
                        <p className="mt-1 text-sm text-lime-dim">{site.shortDescription}</p>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* ---- Timeline ---------------------------------------------------- */}
          {page.timeline.length > 0 && (
            <section id="timeline" aria-labelledby="timeline-title">
              <header className="mb-8 border-b border-[var(--hairline)] pb-4">
                <h2 id="timeline-title" className="display text-2xl text-lime">
                  {t('destination.timelineTitle')}
                </h2>
              </header>

              <ol className="grid gap-8 border-s border-[var(--hairline)] ps-6">
                {page.timeline.map((era) => (
                  <li key={era.slug} id={`era-${era.slug}`} className="relative">
                    <span aria-hidden className="absolute -start-[1.95rem] top-2 h-3 w-3 rotate-45 bg-verdigris" />
                    {era.dateLabel && <p className="readout">{era.dateLabel}</p>}
                    <h3 className="display mt-1 text-lg text-lime">{era.name}</h3>
                    {era.description && (
                      <div className="prose-body mt-2 max-w-prose text-sm text-lime-dim">
                        {era.description.split('\n\n').map((paragraph, index) => (
                          <p key={index}>{paragraph}</p>
                        ))}
                      </div>
                    )}
                    {era.sites.length > 0 && (
                      <ul className="mt-3 flex flex-wrap gap-2">
                        {era.sites.map((site) => (
                          <li key={site.slug}>
                            <Link
                              href={`/${locale}/destinations/${page.slug}/heritage/${site.slug}`}
                              className="inline-block rounded-full border border-[var(--hairline)] px-3 py-1 text-sm text-lime transition-colors hover:text-verdigris-bright"
                            >
                              {site.title}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          )}

          {/* ---- Visitor contributions --------------------------------------- */}
          <section id="contribute" aria-labelledby="contribute-title">
            <header className="mb-6 border-b border-[var(--hairline)] pb-4">
              <h2 id="contribute-title" className="display text-2xl text-lime">
                {t('contribute.title')}
              </h2>
              <p className="mt-2 max-w-prose text-sm text-lime-dim">{t('contribute.text')}</p>
            </header>
            <div className="grid gap-10 md:grid-cols-2">
              <ContributionForm
                locale={locale}
                destination={page.slug}
                labels={{
                  name: t('contribute.name'),
                  namePlaceholder: t('contribute.namePlaceholder'),
                  topic: t('contribute.topic'),
                  note: t('contribute.note'),
                  notePlaceholder: t('contribute.notePlaceholder'),
                  submit: t('contribute.submit'),
                  topics: [t('contribute.topicLandmark'), t('contribute.topicOral'), t('contribute.topicSea'), t('contribute.topicCrafts')],
                }}
              />
              <div>
                <h3 className="eyebrow mb-4">{t('contribute.recent')}</h3>
                {page.contributions.length === 0 ? (
                  <p className="text-sm text-lime-dim">{t('contribute.none')}</p>
                ) : (
                  <ul className="grid gap-4">
                    {page.contributions.map((item) => (
                      <li key={item.id} lang={item.locale} dir="auto" className="rounded-md border border-[var(--hairline)] p-4">
                        {item.topic && <p className="readout">{item.topic}</p>}
                        <p className="display mt-1 text-lime">{item.name}</p>
                        <p className="mt-1 whitespace-pre-line text-sm text-lime-dim">{item.note}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>

          {/* ---- Tours --------------------------------------------------- */}
          <section>
            <header className="mb-8 flex items-baseline justify-between border-b border-[var(--hairline)] pb-4">
              <h2 className="display text-2xl text-lime">{t('destination.toursTitle')}</h2>
              <span className="readout">{String(page.tours.length).padStart(2, '0')}</span>
            </header>

            {page.tours.length === 0 ? (
              <p className="text-lime-dim">{t('destination.toursEmpty')}</p>
            ) : (
              <ul className="grid gap-6 sm:grid-cols-2">
                {page.tours.map((tour) => (
                  <li key={tour.id}>
                    <Link
                      href={`/${locale}/tour/${page.slug}/${tour.slug}`}
                      className="group block"
                    >
                      <div className="relative aspect-16/10 overflow-hidden rounded-md border border-[var(--hairline)] bg-stone">
                        {tour.cover ? (
                          <img
                            src={tour.cover.src}
                            srcSet={buildSrcSet(tour.cover.sources)}
                            sizes="(min-width: 640px) 40vw, 92vw"
                            alt={tour.cover.alt ?? ''}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                          />
                        ) : (
                          <div className="h-full w-full bg-gradient-to-br from-stone-2 to-ink" />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-[color-mix(in_oklab,var(--color-ink)_70%,transparent)] to-transparent" />
                        <span className="btn btn-primary absolute bottom-3 end-3 h-9 min-h-0 px-3 text-xs opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                          {t('destination.startTour')}
                        </span>
                      </div>
                      <h3 className="display mt-3 text-lg text-lime transition-colors group-hover:text-verdigris-bright">
                        {tour.title}
                      </h3>
                      <p className="readout mt-1">
                        {formatCount(locale, 'scenes', tour.sceneCount)}
                        {tour.estimatedMinutes
                          ? ` · ${formatCount(locale, 'minutes', tour.estimatedMinutes)}`
                          : ''}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* ---- 3D model --------------------------------------------------- */}
          {page.sketchfabModelId && (
            <Model3DEmbed modelId={page.sketchfabModelId} title={page.name} t={t} />
          )}
        </div>

        {/* ---- Aside: POIs and events ------------------------------------ */}
        <aside className="grid gap-12 lg:sticky lg:top-24 lg:self-start">
          {page.pois.length > 0 && (
            <section>
              <h2 className="eyebrow mb-4">{t('destination.poisTitle')}</h2>
              <ul className="grid gap-3">
                {page.pois.map((poi) => (
                  <li key={poi.id} className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-2 w-2 shrink-0 rotate-45"
                      style={{ background: poi.category?.color ?? 'var(--color-verdigris)' }}
                    />
                    <div className="min-w-0">
                      <p className="text-sm text-lime">{poi.title}</p>
                      {poi.shortDescription && (
                        <p className="text-sm text-lime-faint">{poi.shortDescription}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {page.events.length > 0 && (
            <section>
              <h2 className="eyebrow mb-4">{t('destination.eventsTitle')}</h2>
              <ul className="grid gap-3">
                {page.events.map((event) => (
                  <li key={event.id}>
                    <EventCard event={event} locale={locale} t={t} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {mapsHref && (
            <section>
              <h2 className="eyebrow mb-2">{t('destination.locationTitle')}</h2>
              {page.latitude !== null && page.longitude !== null && (
                <p className="readout mb-4">
                  {page.latitude.toFixed(5)}, {page.longitude.toFixed(5)}
                </p>
              )}
              <a
                href={mapsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-quiet w-full"
              >
                <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path
                    d="M10 18s6-5.686 6-10a6 6 0 1 0-12 0c0 4.314 6 10 6 10Z"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  />
                  <circle cx="10" cy="8" r="2" stroke="currentColor" strokeWidth="1.5" />
                </svg>
                {t('destination.openInMaps')}
              </a>
            </section>
          )}
        </aside>
      </div>
    </article>
  );
}
