import { REDIS_URL } from '@/common/env';
import { gcloudKmsClient } from '@/common/gcloud-kms-client';
import { JwkService } from '@/modules/jwk/jwk.service';
import { KmsService } from '@/modules/kms/kms.service';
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
          namespace: 'JWK',
          ttl: ms('7d'),
        }),
      ],
    });

    const kmsService = new KmsService(gcloudKmsClient);
    const jwkService = new JwkService(cache, kmsService);

    app.decorate('jwk', jwkService);
  },
  {
    name: 'jwk',
  },
);
