import { Session } from '@/modules/auth/schemas/session.schema';
import { FastifyRequest } from 'fastify';
import z from 'zod';

declare module 'fastify' {
  interface FastifyRequest {
    session: Session;
  }
}

export async function requestUser(request: FastifyRequest) {
  request.session = {};

  const [scheme, token] = request.headers.authorization?.split(' ') ?? [];
  if (scheme !== 'Bearer') return;

  try {
    const payload = (await request.server.jwk.verify(
      z.jwt().parse(token),
    )) as Session;
    request.session.user = payload.user;
  } catch {}
}
