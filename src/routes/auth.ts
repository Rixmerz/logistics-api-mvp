import type { FastifyInstance } from 'fastify';
import { loginRequestSchema, loginResponseSchema, errorResponseSchema } from '../schemas/index.js';
import { verifyCredentials } from '../services/auth.service.js';
import { AppError, errCodes } from '../errors.js';
import { zodToJsonSchema } from '../util/zod-to-json.js';

export default async function authRoutes(app: FastifyInstance, opts: { expiresIn: number }) {
  app.post(
    '/auth/login',
    {
      schema: {
        tags: ['auth'],
        summary: 'Login (single-user MVP)',
        description: 'Exchange username/password for JWT (24h default).',
        body: zodToJsonSchema(loginRequestSchema),
        response: {
          200: zodToJsonSchema(loginResponseSchema),
          401: zodToJsonSchema(errorResponseSchema)
        }
      }
    },
    async (req) => {
      const parsed = loginRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, errCodes.VALIDATION, 'invalid body', parsed.error.issues);
      }
      const userId = await verifyCredentials(parsed.data.username, parsed.data.password);
      if (!userId) throw new AppError(401, errCodes.AUTH_INVALID, 'invalid credentials');
      const token = await app.jwt.sign({ sub: userId.toHexString() });
      return { token, expiresIn: opts.expiresIn };
    }
  );
}
