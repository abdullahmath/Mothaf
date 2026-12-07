import { index, pgTable, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { contributionStatusEnum } from './enums';
import { users } from './auth';
import { destinations } from './content';

/**
 * Memories, stories and local facts sent in by visitors. Nothing is public
 * until a moderator approves it; the sender's address is kept only as a hash,
 * for spotting abuse.
 */
export const contributions = pgTable(
  'contributions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    destinationId: uuid('destination_id')
      .notNull()
      .references(() => destinations.id, { onDelete: 'cascade' }),
    status: contributionStatusEnum('status').notNull().default('pending'),
    name: text('name').notNull(),
    topic: text('topic'),
    note: text('note').notNull(),
    locale: varchar('locale', { length: 10 }).notNull(),
    ipHash: text('ip_hash'),
    reviewedBy: uuid('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('contributions_destination_status_idx').on(t.destinationId, t.status)],
);

export type Contribution = typeof contributions.$inferSelect;
