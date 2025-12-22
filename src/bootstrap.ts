import {
  COOKIE_SECRET,
  NODE_ENV,
  REDIS_URL,
  SWAGGER_SERVERS,
} from '@/common/env';
import { auth } from '@/modules/auth/auth.plugin';
import { jwk } from '@/modules/jwk/jwk.plugin';
import { csrfProtection } from '@/plugins/csrf-protection';
import { docs } from '@/plugins/docs';
import { routes } from '@/plugins/routes';
import fastifyCookie from '@fastify/cookie';
import fastifyCors from '@fastify/cors';
import fastifyEtag from '@fastify/etag';
import fastifyRateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { fastifyPlugin } from 'fastify-plugin';
import Redis from 'ioredis';
import ms from 'ms';
import path from 'node:path';

interface Options {}

export const bootstrap = fastifyPlugin<Options>(async function bootstrap(app) {
  await app.register(fastifyRateLimit, {
    redis: new Redis(REDIS_URL),
    nameSpace: 'RateLimit:',
    max: 120,
    timeWindow: ms('5m'),
    allowList() {
      return NODE_ENV === 'development';
    },
  });

  await app.register(fastifyEtag);

  await app.register(fastifyCors, {
    origin(_, callback) {
      callback(null, true);
      return true;
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    credentials: true,
  });

  await app.register(fastifyCookie, {
    secret: COOKIE_SECRET,
    hook: 'onRequest',
    parseOptions: {
      sameSite: 'lax',
      secure: 'auto',
      httpOnly: true,
      path: '/',
    },
  });

  await app.register(jwk);

  await app.register(auth);

  await app.register(docs, {
    servers: SWAGGER_SERVERS?.map((url) => ({ url })),
  });

  await app.register(csrfProtection, {
    path: '/csrf-token',
    protectedRoutes: ['/auth'],
    headerName: 'x-csrf-token',
  });

  await app.register(routes, {
    location: path.resolve(__dirname, './modules'),
    onRegister(routes) {
      for (const route of routes) {
        app.log.info(`Loaded route (${route})`);
      }
    },
  });

  await app.register(fastifyStatic, {
    root: path.resolve(__dirname, '../public'),
    logLevel: 'silent',
  });
});
