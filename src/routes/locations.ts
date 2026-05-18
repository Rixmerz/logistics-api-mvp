import type { FastifyInstance } from 'fastify';
import { ObjectId } from 'mongodb';
import {
  locationPostSchema,
  locationPostResponseSchema,
  locationCurrentResponseSchema,
  locationHistoryQuerySchema,
  locationHistoryResponseSchema,
  locationTrackQuerySchema,
  locationTrackResponseSchema,
  errorResponseSchema
} from '../schemas/index.js';
import {
  insertLocation,
  getCurrent,
  getHistory,
  getTrack
} from '../services/location.service.js';
import { AppError, errCodes } from '../errors.js';
import { broadcastLocation } from '../ws/broadcaster.js';
import { locationsIngestedTotal, locationsIngestDurationMs } from '../metrics.js';
import { zodToJsonSchema } from '../util/zod-to-json.js';

const security = [{ bearerAuth: [] }];

export default async function locationRoutes(app: FastifyInstance) {
  app.post(
    '/locations',
    {
      onRequest: [app.authenticate],
      config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
      schema: {
        tags: ['locations'],
        summary: 'Ingest a GPS location ping',
        security,
        body: zodToJsonSchema(locationPostSchema),
        response: {
          201: zodToJsonSchema(locationPostResponseSchema),
          400: zodToJsonSchema(errorResponseSchema),
          401: zodToJsonSchema(errorResponseSchema)
        }
      }
    },
    async (req, reply) => {
      const start = process.hrtime.bigint();
      const parsed = locationPostSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, errCodes.VALIDATION, 'invalid body', parsed.error.issues);
      }
      const userId = new ObjectId(req.userId);
      const { id, receivedAt } = await insertLocation(userId, parsed.data);
      const elapsedMs = Number(process.hrtime.bigint() - start) / 1_000_000;
      locationsIngestedTotal.add(1);
      locationsIngestDurationMs.record(elapsedMs);
      broadcastLocation(req.userId, {
        lat: parsed.data.lat,
        lng: parsed.data.lng,
        recordedAt: parsed.data.recordedAt
      });
      reply.code(201);
      return { id, receivedAt: receivedAt.toISOString() };
    }
  );

  app.get(
    '/locations/current',
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ['locations'],
        summary: 'Latest known location for the authenticated user',
        security,
        response: {
          200: zodToJsonSchema(locationCurrentResponseSchema),
          404: zodToJsonSchema(errorResponseSchema)
        }
      }
    },
    async (req) => {
      const userId = new ObjectId(req.userId);
      const current = await getCurrent(userId);
      if (!current) throw new AppError(404, errCodes.NOT_FOUND, 'no locations yet');
      return current;
    }
  );

  app.get(
    '/locations/history',
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ['locations'],
        summary: 'History of locations within a time range',
        security,
        querystring: zodToJsonSchema(locationHistoryQuerySchema),
        response: { 200: zodToJsonSchema(locationHistoryResponseSchema) }
      }
    },
    async (req) => {
      const parsed = locationHistoryQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        throw new AppError(400, errCodes.VALIDATION, 'invalid query', parsed.error.issues);
      }
      const userId = new ObjectId(req.userId);
      const items = await getHistory(
        userId,
        new Date(parsed.data.from),
        new Date(parsed.data.to),
        parsed.data.limit
      );
      return { count: items.length, items };
    }
  );

  app.get(
    '/locations/track',
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ['locations'],
        summary: 'GeoJSON LineString of the user track for a time range',
        security,
        querystring: zodToJsonSchema(locationTrackQuerySchema),
        response: { 200: zodToJsonSchema(locationTrackResponseSchema) }
      }
    },
    async (req) => {
      const parsed = locationTrackQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        throw new AppError(400, errCodes.VALIDATION, 'invalid query', parsed.error.issues);
      }
      const userId = new ObjectId(req.userId);
      const track = await getTrack(
        userId,
        new Date(parsed.data.from),
        new Date(parsed.data.to)
      );
      return {
        type: 'Feature' as const,
        geometry: { type: 'LineString' as const, coordinates: track.coordinates },
        properties: {
          distanceMeters: track.distanceMeters,
          durationSec: track.durationSec
        }
      };
    }
  );
}
