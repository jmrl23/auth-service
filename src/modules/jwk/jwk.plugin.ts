import { REDIS_URL } from '@/common/env';
import { JWKService } from '@/modules/jwk/jwk.service';
import { createKMSService } from '@/modules/kms/kms.factory';
import KeyvRedis from '@keyv/redis';
import { createCache } from 'cache-manager';
import fastifyPlugin from 'fastify-plugin';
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
    const kmsService = await createKMSService('gcp');
    const jwkService = new JWKService(cache, kmsService);

    app.decorate('jwk', jwkService);
  },
  {
    name: 'jwk',
  },
);
