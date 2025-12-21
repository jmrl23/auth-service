import fastifyCsrfProtection from '@fastify/csrf-protection';
import fastifyPlugin from 'fastify-plugin';

interface Options {
  path: string;
  protectedRoutes: string[] | Set<string>;
  headerName: string;
}

export const csrfProtection = fastifyPlugin<Options>(
  async function (app, options) {
    await app.register(fastifyCsrfProtection, {
      getToken(request) {
        const token = request.headers[options.headerName];
        if (typeof token === 'string') return token;
        return '';
      },
      cookieOpts: {
        signed: true,
        httpOnly: true,
        sameSite: 'lax',
      },
    });

    app.route({
      method: 'GET',
      url: options.path,
      schema: {
        description: 'Get CSRF token',
        tags: ['Security'],
        response: {
          200: {
            description: 'Get CSRF token',
            type: 'object',
            additionalProperties: false,
            required: ['data'],
            properties: {
              data: {
                type: 'object',
                additionalProperties: false,
                required: ['token'],
                properties: {
                  token: {
                    type: 'string',
                  },
                },
              },
            },
          },
        },
      },
      async handler(_, reply) {
        const token = await Promise.resolve(reply.generateCsrf());
        return {
          data: {
            token,
          },
        };
      },
    });

    app.addHook('onRequest', (request, reply, next) => {
      if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
        return next();
      }

      const protectedRoutes = new Set(options.protectedRoutes);
      for (const route of protectedRoutes) {
        if (request.url.startsWith(route)) {
          return app.csrfProtection(request, reply, next);
        }
      }

      next();
    });
  },
  {
    name: 'csrf-protection',
    dependencies: ['@fastify/cookie'],
  },
);
