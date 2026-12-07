'use client';

import { useActionState } from 'react';
import { submitContributionAction } from '@/server/actions/contributions';
import type { ActionResult } from '@/server/domain/admin/shared';

export type ContributionFormLabels = {
  name: string;
  namePlaceholder: string;
  topic: string;
  note: string;
  notePlaceholder: string;
  submit: string;
  topics: string[];
};

export function ContributionForm({
  locale,
  destination,
  labels,
}: {
  locale: string;
  destination: string;
  labels: ContributionFormLabels;
}) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(submitContributionAction, null);
  const error = (name: string) => (state && !state.ok ? state.fields?.[name] : undefined);

  if (state?.ok) {
    return (
      <p role="status" className="rounded-md border border-verdigris px-4 py-3 text-sm text-verdigris">
        {state.message}
      </p>
    );
  }

  return (
    <form action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="destination" value={destination} />
      {/* Honeypot: off-screen and skipped by keyboard and screen readers. */}
      <div aria-hidden className="absolute -start-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="contrib-website">Website</label>
        <input id="contrib-website" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      {state && !state.ok && (
        <p role="alert" className="text-sm text-[var(--color-danger)]">
          {state.message}
        </p>
      )}
      <div className="grid gap-1.5">
        <label htmlFor="contrib-name" className="text-sm text-lime-dim">{labels.name}</label>
        <input id="contrib-name" name="name" required maxLength={120} autoComplete="name" placeholder={labels.namePlaceholder}
          aria-invalid={error('name') ? 'true' : undefined} className="admin-input" />
      </div>
      <div className="grid gap-1.5">
        <label htmlFor="contrib-topic" className="text-sm text-lime-dim">{labels.topic}</label>
        <select id="contrib-topic" name="topic" className="admin-select">
          {labels.topics.map((topic) => (
            <option key={topic} value={topic}>{topic}</option>
          ))}
        </select>
      </div>
      <div className="grid gap-1.5">
        <label htmlFor="contrib-note" className="text-sm text-lime-dim">{labels.note}</label>
        <textarea id="contrib-note" name="note" required maxLength={2000} rows={5} placeholder={labels.notePlaceholder}
          aria-invalid={error('note') ? 'true' : undefined} className="admin-textarea" />
      </div>
      <div>
        <button type="submit" className="btn btn-primary" disabled={pending}>{labels.submit}</button>
      </div>
    </form>
  );
}
