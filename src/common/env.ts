import { get } from 'env-var';

export const NODE_ENV = get('NODE_ENV')
  .default('development')
  .asEnum(['development', 'test', 'production']);

export const PORT = get('PORT').default(3001).asPortNumber();

export const TRUST_PROXY = get('TRUST_PROXY').default('loopback').asArray(',');

export const SWAGGER_SERVERS = get('SWAGGER_SERVERS').asArray(',');

export const DATABASE_URL = get('DATABASE_URL').required().asString();

export const COOKIE_SECRET = get('COOKIE_SECRET').required().asString();

export const REDIS_URL = get('REDIS_URL').required().asString();

export const CRYPTO_KEY_PATH = get('CRYPTO_KEY_PATH').required().asString();
