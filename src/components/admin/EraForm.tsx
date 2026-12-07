'use client';

import { saveEraAction } from '@/server/actions/content';
import type { AppLocale } from '@/lib/i18n/config';
import { AdminForm, Field, Fieldset, Select, TextInput } from './AdminForm';
import { TranslationFields, type TranslationValues } from './TranslationFields';

export type EraFormValues = {
  id?: string;
  destinationId: string;
  slug: string;
  startYear: number | null;
  endYear: number | null;
  position: number;
  translations: TranslationValues;
};

export function EraForm({
  locale,
  values,
  destinationOptions,
}: {
  locale: AppLocale;
  values: EraFormValues;
  destinationOptions: { value: string; label: string }[];
}) {
  return (
    <AdminForm action={saveEraAction} submitLabel={values.id ? 'Save changes' : 'Create'}>
      {(state) => {
        const fieldError = (name: string) => (state && !state.ok ? state.fields?.[name] : undefined);

        return (
          <>
            {values.id && <input type="hidden" name="id" value={values.id} />}
            <input type="hidden" name="locale" value={locale} />

            <Fieldset legend="Identity">
              <Field label="Destination" name="destinationId" error={fieldError('destinationId')}>
                <Select name="destinationId" defaultValue={values.destinationId} options={destinationOptions} />
              </Field>
              <Field label="URL slug" name="slug" error={fieldError('slug')}>
                <TextInput name="slug" defaultValue={values.slug} latin required />
              </Field>
            </Fieldset>

            <TranslationFields
              legend="Content"
              values={values.translations}
              fields={[
                { name: 'name', label: 'Era name' },
                { name: 'dateLabel', label: 'Dates as shown to visitors (e.g. c. 330 BC – AD 395)' },
                { name: 'description', label: 'Description', kind: 'textarea', rows: 6 },
              ]}
            />

            <Fieldset legend="Order" description="Years sort the timeline; use negative numbers for BC. Leave the end empty for an era that continues today.">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Start year" name="startYear" error={fieldError('startYear')}>
                  <TextInput name="startYear" defaultValue={values.startYear} latin inputMode="numeric" />
                </Field>
                <Field label="End year" name="endYear" error={fieldError('endYear')}>
                  <TextInput name="endYear" defaultValue={values.endYear} latin inputMode="numeric" />
                </Field>
                <Field label="Position" name="position" error={fieldError('position')}>
                  <TextInput name="position" defaultValue={values.position} latin inputMode="numeric" />
                </Field>
              </div>
            </Fieldset>
          </>
        );
      }}
    </AdminForm>
  );
}
