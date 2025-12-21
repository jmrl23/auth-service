import { FastifyRequest } from 'fastify';
import { Unauthorized } from 'http-errors';
import z from 'zod';

interface Options {
  accessToken?: true;
  refreshToken?: true;
}

export function authenticated(options: Options) {
  return async function (request: FastifyRequest) {
    if (options.refreshToken) {
      const valid = await request.server.auth.isRefreshTokenValid(
        request.cookies['refresh-token'] ?? '',
      );
      if (!valid) throw new Unauthorized('Unauthorized');
    }
    if (options.accessToken) {
      if (Object.keys(request.session).length > 0) return;
      const [scheme, token] = request.headers.authorization?.split(' ') ?? [];
      if (scheme !== 'Bearer') throw new Unauthorized('Unauthorized');
      try {
        await request.server.jwk.verify(z.jwt().parse(token));
      } catch {
        throw new Unauthorized('Unauthorized');
      }
    }
  };
}
