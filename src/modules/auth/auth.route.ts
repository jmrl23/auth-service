import { logAction } from '@/common/log-action';
import { authenticated } from '@/modules/auth/handlers/authenticated';
import { Login, loginSchema } from '@/modules/auth/schemas/login.schema';
import {
  Register,
  registerSchema,
} from '@/modules/auth/schemas/register.schema';
import { sessionSchema } from '@/modules/auth/schemas/session.schema';
import { tokensSchema } from '@/modules/auth/schemas/tokens.schema';
import { asRouteFunction } from '@/plugins/routes';
import { FastifyRequest } from 'fastify';
import ms from 'ms';

export default asRouteFunction(async function (app) {
  app

    .route({
      method: 'POST',
      url: '/register',
      config: {
        rateLimit: {
          max: 5,
          timeWindow: ms('5m'),
        },
      },
      schema: {
        description: 'Register a user',
        tags: ['Auth'],
        security: [{ csrfTokenAuth: [] }],
        body: registerSchema,
        response: {
          201: {
            description: 'Access and refresh tokens',
            type: 'object',
            additionalProperties: false,
            required: ['data'],
            properties: {
              data: tokensSchema,
            },
          },
        },
      },
      async handler(request: FastifyRequest<{ Body: Register }>, reply) {
        const { username, password } = request.body;
        const tokens = await this.auth.registerUser(username, password);
        const cookieExpiration = new Date(Date.now() + ms('90d'));
        reply.setCookie('refresh-token', tokens.refreshToken, {
          expires: cookieExpiration,
        });
        reply.status(201);
        logAction({
          event: 'auth.register',
          data: {
            ip: request.ip,
            username,
            tokens,
          },
        });
        return {
          data: tokens,
        };
      },
    })

    .route({
      method: 'POST',
      url: '/login',
      config: {
        rateLimit: {
          max: 10,
          timeWindow: ms('5m'),
        },
      },
      schema: {
        description: 'Login a user',
        tags: ['Auth'],
        security: [{ csrfTokenAuth: [] }],
        body: loginSchema,
        response: {
          200: {
            description: 'Access and refresh tokens',
            type: 'object',
            additionalProperties: false,
            required: ['data'],
            properties: {
              data: tokensSchema,
            },
          },
        },
      },
      async handler(request: FastifyRequest<{ Body: Login }>, reply) {
        const { username, password } = request.body;
        const tokens = await this.auth.loginUser(username, password);
        const cookieExpiration = new Date(Date.now() + ms('90d'));
        reply.setCookie('refresh-token', tokens.refreshToken, {
          expires: cookieExpiration,
        });
        reply.status(200);
        logAction({
          event: 'auth.login',
          data: {
            ip: request.ip,
            username,
            tokens,
          },
        });
        return {
          data: tokens,
        };
      },
    })

    .route({
      method: 'POST',
      url: '/refresh',
      config: {
        rateLimit: {
          max: 5,
          timeWindow: ms('5m'),
        },
      },
      onRequest: [authenticated({ refreshToken: true })],
      schema: {
        description: 'Rotate tokens',
        tags: ['Auth'],
        security: [{ csrfTokenAuth: [] }],
        response: {
          200: {
            description: 'Access and refresh tokens',
            type: 'object',
            additionalProperties: false,
            required: ['data'],
            properties: {
              data: tokensSchema,
            },
          },
        },
      },
      async handler(request, reply) {
        const refreshToken = request.cookies['refresh-token'];
        const tokens = await this.auth.rotateTokens(refreshToken!);
        const cookieExpiration = new Date(Date.now() + ms('90d'));
        reply.setCookie('refresh-token', tokens.refreshToken, {
          expires: cookieExpiration,
        });
        reply.status(200);
        logAction({
          event: 'auth.refresh',
          userId: request.session?.user?.id,
          data: {
            ip: request.ip,
            refreshToken,
            tokens,
          },
        });
        return {
          data: tokens,
        };
      },
    })

    .route({
      method: 'GET',
      url: '/session',
      config: {
        rateLimit: {
          max: 120,
          timeWindow: ms('1m'),
        },
      },
      onRequest: [authenticated({ accessToken: true })],
      schema: {
        description: 'Get current session',
        tags: ['Auth'],
        security: [{ bearerAuth: [] }],
        response: {
          200: {
            description: 'Get session',
            type: 'object',
            additionalProperties: false,
            required: ['data'],
            properties: {
              data: sessionSchema,
            },
          },
        },
      },
      handler(request) {
        const data = request.session;
        return { data };
      },
    })

    .route({
      method: 'DELETE',
      url: '/logout',
      config: {
        rateLimit: {
          max: 5,
          timeWindow: ms('5m'),
        },
      },
      onRequest: [authenticated({ refreshToken: true })],
      schema: {
        description: 'Logout user',
        tags: ['Auth'],
        security: [{ csrfTokenAuth: [] }],
      },
      async handler(request, reply) {
        const refreshToken = request.cookies['refresh-token'];
        await this.auth.logout(refreshToken!);
        reply.status(200);
        reply.clearCookie('refresh-token');
        logAction({
          event: 'auth.logout',
          userId: request.session?.user?.id,
          data: {
            ip: request.ip,
            refreshToken,
          },
        });
      },
    });
});
