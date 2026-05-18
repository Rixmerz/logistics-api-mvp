import type { FastifyInstance } from 'fastify';
import { ObjectId } from 'mongodb';
import {
  deliveryCreateSchema,
  deliveryItemSchema,
  deliveryListResponseSchema,
  deliveryStatusPatchSchema,
  errorResponseSchema
} from '../schemas/index.js';
import {
  createDelivery,
  listDeliveries,
  patchStatus
} from '../services/delivery.service.js';
import { AppError, errCodes } from '../errors.js';
import { zodToJsonSchema } from '../util/zod-to-json.js';

const security = [{ bearerAuth: [] }];

export default async function deliveryRoutes(app: FastifyInstance) {
  app.post(
    '/deliveries',
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ['deliveries'],
        summary: 'Create a delivery',
        security,
        body: zodToJsonSchema(deliveryCreateSchema),
        response: {
          201: zodToJsonSchema(deliveryItemSchema),
          400: zodToJsonSchema(errorResponseSchema)
        }
      }
    },
    async (req, reply) => {
      const parsed = deliveryCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, errCodes.VALIDATION, 'invalid body', parsed.error.issues);
      }
      const userId = new ObjectId(req.userId);
      const out = await createDelivery(userId, parsed.data);
      reply.code(201);
      return out;
    }
  );

  app.get(
    '/deliveries',
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ['deliveries'],
        summary: 'List deliveries',
        security,
        response: { 200: zodToJsonSchema(deliveryListResponseSchema) }
      }
    },
    async (req) => {
      const userId = new ObjectId(req.userId);
      const items = await listDeliveries(userId);
      return { count: items.length, items };
    }
  );

  app.patch<{ Params: { id: string } }>(
    '/deliveries/:id/status',
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ['deliveries'],
        summary: 'Update delivery status',
        security,
        params: {
          type: 'object',
          properties: { id: { type: 'string' } },
          required: ['id']
        },
        body: zodToJsonSchema(deliveryStatusPatchSchema),
        response: {
          200: zodToJsonSchema(deliveryItemSchema),
          404: zodToJsonSchema(errorResponseSchema)
        }
      }
    },
    async (req) => {
      const parsed = deliveryStatusPatchSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, errCodes.VALIDATION, 'invalid body', parsed.error.issues);
      }
      const userId = new ObjectId(req.userId);
      return patchStatus(userId, req.params.id, parsed.data.status);
    }
  );
}
