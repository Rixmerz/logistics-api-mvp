import { describe, it, expect } from 'vitest';
import {
  locationPostSchema,
  loginRequestSchema,
  locationHistoryQuerySchema,
  deliveryCreateSchema,
  deliveryStatusPatchSchema
} from '../src/schemas/index.js';

describe('locationPostSchema', () => {
  const base = {
    lat: -34.6,
    lng: -58.38,
    accuracy: 5,
    recordedAt: new Date(Date.now() - 1000).toISOString()
  };

  it('accepts valid input', () => {
    expect(locationPostSchema.safeParse(base).success).toBe(true);
  });

  it('rejects lat out of range', () => {
    expect(locationPostSchema.safeParse({ ...base, lat: 91 }).success).toBe(false);
    expect(locationPostSchema.safeParse({ ...base, lat: -91 }).success).toBe(false);
  });

  it('rejects lng out of range', () => {
    expect(locationPostSchema.safeParse({ ...base, lng: 181 }).success).toBe(false);
    expect(locationPostSchema.safeParse({ ...base, lng: -181 }).success).toBe(false);
  });

  it('rejects accuracy <= 0', () => {
    expect(locationPostSchema.safeParse({ ...base, accuracy: 0 }).success).toBe(false);
  });

  it('rejects future recordedAt', () => {
    const fut = new Date(Date.now() + 60_000).toISOString();
    expect(locationPostSchema.safeParse({ ...base, recordedAt: fut }).success).toBe(false);
  });

  it('rejects invalid date string', () => {
    expect(
      locationPostSchema.safeParse({ ...base, recordedAt: 'not-a-date' }).success
    ).toBe(false);
  });

  it('rejects heading out of range', () => {
    expect(locationPostSchema.safeParse({ ...base, heading: 400 }).success).toBe(false);
  });

  it('rejects battery > 100', () => {
    expect(locationPostSchema.safeParse({ ...base, battery: 150 }).success).toBe(false);
  });
});

describe('loginRequestSchema', () => {
  it('requires non-empty username + password', () => {
    expect(loginRequestSchema.safeParse({ username: '', password: 'x' }).success).toBe(false);
    expect(loginRequestSchema.safeParse({ username: 'x', password: '' }).success).toBe(false);
    expect(loginRequestSchema.safeParse({ username: 'a', password: 'b' }).success).toBe(true);
  });
});

describe('locationHistoryQuerySchema', () => {
  it('defaults limit to 100', () => {
    const r = locationHistoryQuerySchema.safeParse({
      from: new Date().toISOString(),
      to: new Date().toISOString()
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.limit).toBe(100);
  });
  it('caps limit at 1000', () => {
    const r = locationHistoryQuerySchema.safeParse({
      from: new Date().toISOString(),
      to: new Date().toISOString(),
      limit: 9999
    });
    expect(r.success).toBe(false);
  });
});

describe('deliveryCreateSchema', () => {
  it('accepts valid origin+destination', () => {
    const r = deliveryCreateSchema.safeParse({
      origin: { lat: 0, lng: 0 },
      destination: { lat: 1, lng: 1 }
    });
    expect(r.success).toBe(true);
  });
  it('rejects bad coords', () => {
    const r = deliveryCreateSchema.safeParse({
      origin: { lat: 99, lng: 0 },
      destination: { lat: 0, lng: 0 }
    });
    expect(r.success).toBe(false);
  });
});

describe('deliveryStatusPatchSchema', () => {
  it('accepts known statuses', () => {
    for (const s of ['pending', 'in_progress', 'delivered', 'cancelled']) {
      expect(deliveryStatusPatchSchema.safeParse({ status: s }).success).toBe(true);
    }
  });
  it('rejects unknown status', () => {
    expect(deliveryStatusPatchSchema.safeParse({ status: 'wat' }).success).toBe(false);
  });
});
