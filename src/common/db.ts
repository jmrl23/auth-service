import { DATABASE_URL } from '@/common/env';
import * as schema from '@/db/schema';
import { drizzle } from 'drizzle-orm/node-postgres';

export const db = drizzle(DATABASE_URL, {
  schema,
});
