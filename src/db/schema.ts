import {
  boolean,
  json,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
  foreignKey,
} from 'drizzle-orm/pg-core';

export const userTable = pgTable('user', {
  id: uuid('id').defaultRandom().primaryKey().notNull(),
  createdAt: timestamp('created_at', {
    mode: 'string',
    withTimezone: true,
    precision: 3,
  })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp('updated_at', {
    mode: 'string',
    withTimezone: true,
    precision: 3,
  })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date().toISOString()),
  username: varchar('username', {
    length: 32,
  })
    .unique()
    .notNull(),
  password: varchar('password', {
    length: 255,
  }).notNull(),
});

export const refreshTokenTable = pgTable(
  'refresh_token',
  {
    id: uuid('id').defaultRandom().primaryKey().notNull(),
    createdAt: timestamp('created_at', {
      mode: 'string',
      withTimezone: true,
      precision: 3,
    })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', {
      mode: 'string',
      withTimezone: true,
      precision: 3,
    })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date().toISOString()),
    userId: uuid('user_id')
      .notNull()
      .references(() => userTable.id),
    token: text('token').unique().notNull(),
    revoked: boolean('revoked').default(false).notNull(),
    expiresAt: timestamp('expires_at', {
      mode: 'string',
      withTimezone: true,
      precision: 3,
    }).notNull(),
    parentRefreshTokenId: uuid('parent_refresh_token_id').unique(),
  },
  (table) => [
    foreignKey({
      columns: [table.parentRefreshTokenId],
      foreignColumns: [table.id],
    }).onDelete('cascade'),
  ],
);

export const logTable = pgTable('log', {
  id: uuid('id').defaultRandom().primaryKey().notNull(),
  createdAt: timestamp('created_at', {
    mode: 'string',
    withTimezone: true,
    precision: 3,
  })
    .defaultNow()
    .notNull(),
  userId: uuid('user_id').references(() => userTable.id),
  event: text('event').notNull(),
  data: json('data').notNull(),
});
