import { db } from '@/common/db';
import { logger } from '@/common/logger';
import { logTable } from '@/db/schema';

interface Payload {
  userId?: string;
  event: string;
  data: Record<string, unknown>;
}

export async function logAction(payload: Payload): Promise<void> {
  await db.insert(logTable).values(payload);
  logger.debug(payload);
}
