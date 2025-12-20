import dotenvx from '@dotenvx/dotenvx';
import env from 'env-var';
import * as glob from 'glob';
import cp from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import util from 'node:util';
import pg from 'pg';

export async function init() {
  await loadEnv();
  await setupDb();
}

async function loadEnv() {
  if (process.env.NODE_ENV === undefined) {
    process.env.NODE_ENV = 'development';
  }

  const NODE_ENV = process.env.NODE_ENV;

  const entries = await glob
    .glob(
      [`.env.${NODE_ENV}.local`, `.env.${NODE_ENV}`, '.env.local', '.env'].map(
        (file) => path.resolve(__dirname, '../', file),
      ),
      { absolute: true },
    )
    .then((entries) => entries.filter((entry) => fs.existsSync(entry)));

  if (entries.length > 0) {
    dotenvx.config({
      path: entries,
      encoding: 'utf8',
      quiet: NODE_ENV !== 'development',
    });
  }
}

async function setupDb() {
  try {
    let DATABASE_URL: string | string[] = env
      .get('DATABASE_URL')
      .required()
      .asString();
    const DATABASE_NAME = DATABASE_URL.split('/').pop()!;

    DATABASE_URL = DATABASE_URL.split('/');
    DATABASE_URL.pop();
    DATABASE_URL.push('postgres');
    DATABASE_URL = DATABASE_URL.join('/');

    const client = new pg.Client({ connectionString: DATABASE_URL });
    await client.connect();

    const { rowCount } = await client.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [DATABASE_NAME],
    );
    const exists = rowCount !== null && rowCount > 0;

    if (!exists) {
      await client.query(`CREATE DATABASE "${DATABASE_NAME}"`);
      const execAsync = util.promisify(cp.exec);
      await execAsync(`npx drizzle-kit push`);
    }

    await client.end();
  } catch {
    process.exit(1);
  }
}
