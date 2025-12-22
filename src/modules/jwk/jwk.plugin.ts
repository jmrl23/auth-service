import { REDIS_URL } from '@/common/env';
import { JWKService } from '@/modules/jwk/jwk.service';
import { KMSService } from '@/modules/kms/kms.service';
import { KeyManagementServiceClient } from '@google-cloud/kms';
import KeyvRedis from '@keyv/redis';
import { createCache } from 'cache-manager';
import fastifyPlugin from 'fastify-plugin';
import { GoogleAuth } from 'google-auth-library';
import Keyv from 'keyv';
import ms from 'ms';

declare module 'fastify' {
  interface FastifyInstance {
    jwk: JWKService;
  }
}

export const jwk = fastifyPlugin(
  async function (app) {
    const cache = createCache({
      stores: [
        new Keyv({
          store: new KeyvRedis(REDIS_URL),
          namespace: 'JWK',
          ttl: ms('7d'),
        }),
      ],
    });
    const kmsClient = new KeyManagementServiceClient({
      auth: new GoogleAuth({
        scopes: ['https://www.googleapis.com/auth/cloudkms'],
      }),
    });

    const kmsService = new KMSService(kmsClient);
    const jwkService = new JWKService(cache, kmsService);

    app.decorate('jwk', jwkService);
  },
  {
    name: 'jwk',
  },
);
