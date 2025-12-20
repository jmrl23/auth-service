import { get } from 'env-var';
import fs from 'node:fs';
import path from 'node:path';

export const NODE_ENV = get('NODE_ENV')
  .default('development')
  .asEnum(['development', 'test', 'production']);

export const PORT = get('PORT').default(3001).asPortNumber();

export const TRUST_PROXY = get('TRUST_PROXY').default('loopback').asString();

export const CORS_ORIGIN = get('CORS_ORIGIN').asArray(',');

export const SWAGGER_SERVERS = get('SWAGGER_SERVERS').asArray(',');

export const DATABASE_URL = get('DATABASE_URL').required().asString();

const GOOGLE_APPLICATION_CREDENTIALS_PATH = path.resolve(
  __dirname,
  '../../',
  'google-application-credentials.json',
);
export const GOOGLE_APPLICATION_CREDENTIALS = fs.existsSync(
  GOOGLE_APPLICATION_CREDENTIALS_PATH,
)
  ? GOOGLE_APPLICATION_CREDENTIALS_PATH
  : get('GOOGLE_APPLICATION_CREDENTIALS').asString();

export const COOKIE_SECRET = get('COOKIE_SECRET').required().asString();

export const REDIS_URL = get('REDIS_URL').required().asString();

export const CRYPTO_KEY_PATH = get('CRYPTO_KEY_PATH').required().asString();
