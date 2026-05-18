import type { FastifyInstance } from 'fastify';
import { pingMongo } from '../db.js';
import { healthResponseSchema } from '../schemas/index.js';
import { zodToJsonSchema } from '../util/zod-to-json.js';

const startedAt = Date.now();

export default async function healthRoutes(app: FastifyInstance) {
  app.get(
    '/health',
    {
      schema: {
        tags: ['health'],
        summary: 'Liveness/readiness probe',
        response: { 200: zodToJsonSchema(healthResponseSchema) }
      }
    },
    async () => {
      const mongoOk = await pingMongo().catch(() => false);
      return {
        status: 'ok' as const,
        mongo: mongoOk ? ('connected' as const) : ('disconnected' as const),
        uptime: Math.round((Date.now() - startedAt) / 1000)
      };
    }
  );
}
