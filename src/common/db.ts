import { DATABASE_URL, REDIS_URL } from '@/common/env';
import * as schema from '@/db/schema';
import { upstashCache } from 'drizzle-orm/cache/upstash';
import { drizzle } from 'drizzle-orm/node-postgres';

const url = new URL(REDIS_URL);
const UPSTASH_URL = `https://${url.hostname}`;
const UPSTASH_TOKEN = url.password;

export const db = drizzle(DATABASE_URL, {
  schema,
  cache: upstashCache({
    url: UPSTASH_URL,
    token: UPSTASH_TOKEN,
    global: true,
    config: { ex: 60 },
  }),
});

export async function dbLog(
  event: string,
  data: Record<string, unknown>,
): Promise<void> {
  await db.insert(schema.logTable).values({ event, data });
}
