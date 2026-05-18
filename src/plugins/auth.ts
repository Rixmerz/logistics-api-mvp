import fp from 'fastify-plugin';
import fastifyJwt from '@fastify/jwt';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { AppError, errCodes } from '../errors.js';

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (req: FastifyRequest) => Promise<void>;
  }
  interface FastifyRequest {
    userId: string;
  }
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string };
    user: { sub: string };
  }
}

export default fp(async function authPlugin(
  app: FastifyInstance,
  opts: { secret: string; expiresIn: number }
) {
  await app.register(fastifyJwt, {
    secret: opts.secret,
    sign: { expiresIn: opts.expiresIn }
  });

  app.decorate('authenticate', async (req: FastifyRequest) => {
    try {
      await req.jwtVerify();
      const payload = req.user as { sub?: string };
      if (!payload?.sub) {
        throw new AppError(401, errCodes.AUTH_INVALID, 'invalid token payload');
      }
      req.userId = payload.sub;
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(401, errCodes.AUTH_INVALID, 'invalid or missing token');
    }
  });
});
