import { z } from 'zod';

export const loginRequestSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1)
});

export const loginResponseSchema = z.object({
  token: z.string(),
  expiresIn: z.number().int().positive()
});

const isoDateString = z
  .string()
  .refine((v) => !Number.isNaN(Date.parse(v)), { message: 'invalid ISO date' });

export const locationPostSchema = z
  .object({
    lat: z.number().gte(-90).lte(90),
    lng: z.number().gte(-180).lte(180),
    accuracy: z.number().positive(),
    speed: z.number().nonnegative().optional(),
    heading: z.number().gte(0).lte(360).optional(),
    battery: z.number().gte(0).lte(100).optional(),
    recordedAt: isoDateString
  })
  .refine((v) => Date.parse(v.recordedAt) <= Date.now() + 5_000, {
    message: 'recordedAt cannot be in the future',
    path: ['recordedAt']
  });

export const locationPostResponseSchema = z.object({
  id: z.string(),
  receivedAt: z.string()
});

export const locationCurrentResponseSchema = z.object({
  lat: z.number(),
  lng: z.number(),
  accuracy: z.number(),
  speed: z.number().optional(),
  heading: z.number().optional(),
  battery: z.number().optional(),
  recordedAt: z.string(),
  receivedAt: z.string()
});

export const locationHistoryQuerySchema = z.object({
  from: isoDateString,
  to: isoDateString,
  limit: z.coerce.number().int().positive().max(1000).default(100)
});

export const locationHistoryItemSchema = z.object({
  lat: z.number(),
  lng: z.number(),
  accuracy: z.number(),
  speed: z.number().optional(),
  heading: z.number().optional(),
  recordedAt: z.string()
});

export const locationHistoryResponseSchema = z.object({
  count: z.number().int().nonnegative(),
  items: z.array(locationHistoryItemSchema)
});

export const locationTrackQuerySchema = z.object({
  from: isoDateString,
  to: isoDateString
});

export const locationTrackResponseSchema = z.object({
  type: z.literal('Feature'),
  geometry: z.object({
    type: z.literal('LineString'),
    coordinates: z.array(z.tuple([z.number(), z.number()]))
  }),
  properties: z.object({
    distanceMeters: z.number().nonnegative(),
    durationSec: z.number().nonnegative()
  })
});

export const deliveryCreateSchema = z.object({
  origin: z.object({
    lat: z.number().gte(-90).lte(90),
    lng: z.number().gte(-180).lte(180)
  }),
  destination: z.object({
    lat: z.number().gte(-90).lte(90),
    lng: z.number().gte(-180).lte(180)
  })
});

export const deliveryStatusSchema = z.enum(['pending', 'in_progress', 'delivered', 'cancelled']);

export const deliveryStatusPatchSchema = z.object({
  status: deliveryStatusSchema
});

export const deliveryItemSchema = z.object({
  id: z.string(),
  origin: z.object({ lat: z.number(), lng: z.number() }),
  destination: z.object({ lat: z.number(), lng: z.number() }),
  status: deliveryStatusSchema,
  createdAt: z.string(),
  completedAt: z.string().nullable()
});

export const deliveryListResponseSchema = z.object({
  count: z.number().int().nonnegative(),
  items: z.array(deliveryItemSchema)
});

export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  mongo: z.enum(['connected', 'disconnected']),
  uptime: z.number().nonnegative()
});

export const errorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional()
  })
});

export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type LocationPost = z.infer<typeof locationPostSchema>;
export type LocationHistoryQuery = z.infer<typeof locationHistoryQuerySchema>;
export type LocationTrackQuery = z.infer<typeof locationTrackQuerySchema>;
export type DeliveryCreate = z.infer<typeof deliveryCreateSchema>;
