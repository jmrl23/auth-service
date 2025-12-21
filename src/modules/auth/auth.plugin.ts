import { AuthService } from '@/modules/auth/auth.service';
import { requestSession } from '@/modules/auth/handlers/request-session';
import fastifyPlugin from 'fastify-plugin';

declare module 'fastify' {
  interface FastifyInstance {
    auth: AuthService;
  }
}

export const auth = fastifyPlugin(
  async function (app) {
    const authService = new AuthService(app.jwk);
    const jwks = await app.jwk.getKeys();

    app.addHook('onRequest', requestSession);

    app.decorate('auth', authService);

    app.get('/.well-known/jwks.json', () => ({
      keys: jwks,
    }));
  },
  {
    name: 'auth',
    dependencies: ['jwk'],
  },
);
