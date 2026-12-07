'use client';

import { saveHeritageSiteAction } from '@/server/actions/content';
import type { AppLocale } from '@/lib/i18n/config';
import { AdminForm, Field, Fieldset, Select, TextArea, TextInput } from './AdminForm';
import { GalleryPicker } from './GalleryPicker';
import { TranslationFields, type TranslationValues } from './TranslationFields';

export type HeritageSiteFormValues = {
  id?: string;
  destinationId: string;
  slug: string;
  status: string;
  coverMediaId: string | null;
  latitude: number | null;
  longitude: number | null;
  galleryMediaIds: string[];
  eraId: string | null;
  reviewStatus: string;
  sources: { citation: string; url?: string }[];
  translations: TranslationValues;
};

export function HeritageSiteForm({
  locale,
  values,
  destinationOptions,
  mediaOptions,
  eraOptions,
  canReview,
}: {
  locale: AppLocale;
  values: HeritageSiteFormValues;
  destinationOptions: { value: string; label: string }[];
  mediaOptions: { value: string; label: string; thumbUrl?: string }[];
  eraOptions: { value: string; label: string }[];
  /** Only publishers may sign off facts; for others the status is shown, not submitted. */
  canReview: boolean;
}) {
  return (
    <AdminForm action={saveHeritageSiteAction} submitLabel={values.id ? 'Save changes' : 'Create'}>
      {(state) => {
        const fieldError = (name: string) => (state && !state.ok ? state.fields?.[name] : undefined);

        return (
          <>
            {values.id && <input type="hidden" name="id" value={values.id} />}
            <input type="hidden" name="locale" value={locale} />

            <Fieldset legend="Identity">
              <Field label="Destination" name="destinationId" error={fieldError('destinationId')}>
                <Select
                  name="destinationId"
                  defaultValue={values.destinationId}
                  options={destinationOptions}
                />
              </Field>

              <Field label="URL slug" name="slug" error={fieldError('slug')}>
                <TextInput name="slug" defaultValue={values.slug} latin required />
              </Field>

              <Field label="Status" name="status" error={fieldError('status')}>
                <Select
                  name="status"
                  defaultValue={values.status}
                  options={[
                    { value: 'draft', label: 'Draft' },
                    { value: 'published', label: 'Published' },
                    { value: 'archived', label: 'Archived' },
                  ]}
                />
              </Field>
              <Field
                label="Era (timeline)"
                name="eraId"
                hint="Eras of the selected destination; manage them under Eras."
                error={fieldError('eraId')}
              >
                <Select name="eraId" defaultValue={values.eraId} options={[{ value: '', label: '— none —' }, ...eraOptions]} />
              </Field>
            </Fieldset>

            <TranslationFields
              legend="Content"
              values={values.translations}
              fields={[
                { name: 'title', label: 'Name' },
                { name: 'shortDescription', label: 'Short description', kind: 'textarea', rows: 2 },
                {
                  name: 'description',
                  label: 'Full description / historical content',
                  kind: 'textarea',
                  rows: 8,
                },
              ]}
            />

            <Fieldset
              legend="Sources & fact-check"
              description="Visitors see the sources, and an 'awaiting review' notice until the facts are verified."
            >
              <Field
                label="Sources"
                name="sources"
                hint="One per line: author, title, year, page. Add a link after ' | ' if there is one."
                error={fieldError('sources')}
              >
                <TextArea
                  name="sources"
                  rows={5}
                  dir="ltr"
                  defaultValue={values.sources.map((s) => (s.url ? `${s.citation} | ${s.url}` : s.citation)).join('\n')}
                />
              </Field>
              <Field label="Fact-check status" name="reviewStatus" error={fieldError('reviewStatus')}>
                {canReview ? (
                  <Select
                    name="reviewStatus"
                    defaultValue={values.reviewStatus}
                    options={[
                      { value: 'needs_review', label: 'Awaiting expert review' },
                      { value: 'verified', label: 'Verified against the sources above' },
                    ]}
                  />
                ) : (
                  <p className="text-sm text-lime-dim">
                    {values.reviewStatus === 'verified' ? 'Verified' : 'Awaiting expert review'} — an administrator signs this off.
                  </p>
                )}
              </Field>
            </Fieldset>

            <Fieldset legend="Presentation">
              <Field label="Cover image" name="coverMediaId">
                <Select
                  name="coverMediaId"
                  defaultValue={values.coverMediaId}
                  options={[{ value: '', label: '— none —' }, ...mediaOptions]}
                />
              </Field>

              <Field
                label="Gallery"
                name="galleryMediaIds"
                hint="Additional photos shown on the site's public page."
                error={fieldError('galleryMediaIds')}
              >
                <GalleryPicker
                  name="galleryMediaIds"
                  options={mediaOptions}
                  selected={values.galleryMediaIds}
                />
              </Field>
            </Fieldset>

            <Fieldset legend="Location" description="Optional.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Latitude" name="latitude" error={fieldError('latitude')}>
                  <TextInput name="latitude" defaultValue={values.latitude} latin inputMode="decimal" />
                </Field>
                <Field label="Longitude" name="longitude" error={fieldError('longitude')}>
                  <TextInput
                    name="longitude"
                    defaultValue={values.longitude}
                    latin
                    inputMode="decimal"
                  />
                </Field>
              </div>
            </Fieldset>
          </>
        );
      }}
    </AdminForm>
  );
}
