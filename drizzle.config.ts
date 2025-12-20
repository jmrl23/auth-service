import { config } from '@dotenvx/dotenvx';
import { defineConfig } from 'drizzle-kit';
import { get } from 'env-var';

config({
  ignore: ['MISSING_ENV_FILE'],
  path: ['.env.local', '.env'],
  debug: false,
  quiet: true,
});

const DATABASE_URL = get('DATABASE_URL').required().asString();

export default defineConfig({
  schema: './src/db/schema.ts',
  dialect: 'postgresql',
  out: './drizzle',
  dbCredentials: {
    url: DATABASE_URL,
  },
});
