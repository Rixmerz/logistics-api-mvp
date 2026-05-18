import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { loadConfig } from './config.js';
import authPlugin from './plugins/auth.js';
import wsPlugin from './plugins/websocket.js';
import authRoutes from './routes/auth.js';
import locationRoutes from './routes/locations.js';
import deliveryRoutes from './routes/deliveries.js';
import healthRoutes from './routes/health.js';
import { AppError, errCodes } from './errors.js';

export async function buildApp(): Promise<FastifyInstance> {
  const cfg = loadConfig();

  const app = Fastify({
    logger: {
      level: cfg.LOG_LEVEL,
      redact: ['req.headers.authorization', '*.password', '*.token']
    },
    bodyLimit: 4 * 1024
  });

  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(cors, { origin: cfg.CORS_ORIGIN.split(',').map((s) => s.trim()) });
  await app.register(rateLimit, { global: false, max: 1000, timeWindow: '1 minute' });

  if (cfg.SWAGGER_ENABLED) {
    const { default: swagger } = await import('@fastify/swagger');
    const { default: swaggerUi } = await import('@fastify/swagger-ui');
    await app.register(swagger, {
      openapi: {
        info: {
          title: 'Logistics API',
          version: '0.1.0',
          description: 'Real-time GPS tracking API (MVP single-user).'
        },
        components: {
          securitySchemes: {
            bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }
          }
        },
        tags: [
          { name: 'auth', description: 'Authentication' },
          { name: 'locations', description: 'GPS tracking ingest + queries' },
          { name: 'deliveries', description: 'Delivery lifecycle (optional MVP)' },
          { name: 'health', description: 'Liveness/readiness' }
        ]
      }
    });
    await app.register(swaggerUi, { routePrefix: '/docs' });
  }

  await app.register(authPlugin, { secret: cfg.JWT_SECRET, expiresIn: cfg.JWT_EXPIRES_IN });
  await app.register(wsPlugin);

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof AppError) {
      reply.code(err.httpStatus).send({
        error: { code: err.code, message: err.message, details: err.details }
      });
      return;
    }
    if (err.statusCode === 429) {
      reply.code(429).send({
        error: { code: 'RATE_LIMITED', message: 'too many requests' }
      });
      return;
    }
    if (err.validation) {
      reply.code(400).send({
        error: {
          code: errCodes.VALIDATION,
          message: err.message,
          details: err.validation
        }
      });
      return;
    }
    app.log.error({ err }, 'unhandled error');
    reply.code(500).send({
      error: { code: errCodes.INTERNAL, message: 'internal server error' }
    });
  });

  await app.register(
    async (api) => {
      await api.register(authRoutes, { expiresIn: cfg.JWT_EXPIRES_IN });
      await api.register(locationRoutes);
      await api.register(deliveryRoutes);
      await api.register(healthRoutes);
    },
    { prefix: '/api/v1' }
  );

  return app;
}
