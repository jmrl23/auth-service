import {
  CRYPTO_KEY_PATH,
  GOOGLE_APPLICATION_CREDENTIALS,
  REDIS_URL,
} from '@/common/env';
import { JwkService } from '@/modules/jwk/jwk.service';
import { KeyManagementServiceClient } from '@google-cloud/kms';
import KeyvRedis from '@keyv/redis';
import { createCache } from 'cache-manager';
import fastifyPlugin from 'fastify-plugin';
import Keyv from 'keyv';
import ms from 'ms';

declare module 'fastify' {
  interface FastifyInstance {
    jwk: JwkService;
  }
}

export const jwk = fastifyPlugin(
  async function (app) {
    const cache = createCache({
      stores: [
        new Keyv({
          store: new KeyvRedis(REDIS_URL),
          namespace: 'AuthService',
          ttl: ms('30d'),
        }),
      ],
    });

    const client = new KeyManagementServiceClient({
      keyFilename: GOOGLE_APPLICATION_CREDENTIALS,
    });

    const jwkService = new JwkService(cache, client, CRYPTO_KEY_PATH);

    app.decorate('jwk', jwkService);
  },
  {
    name: 'jwk',
  },
);
