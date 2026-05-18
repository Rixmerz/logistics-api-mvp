import { describe, it, expect } from 'vitest';
import { haversineMeters } from '../src/services/location.service.js';

describe('haversineMeters', () => {
  it('returns 0 for identical points', () => {
    expect(haversineMeters([-58.3816, -34.6037], [-58.3816, -34.6037])).toBeCloseTo(0, 5);
  });

  it('approximates known BA→Montevideo great-circle distance', () => {
    // Buenos Aires obelisk → Montevideo center ≈ 207 km
    const d = haversineMeters([-58.3816, -34.6037], [-56.1645, -34.9011]);
    expect(d).toBeGreaterThan(190_000);
    expect(d).toBeLessThan(220_000);
  });

  it('is symmetric', () => {
    const a: [number, number] = [-58.3816, -34.6037];
    const b: [number, number] = [-56.1645, -34.9011];
    expect(haversineMeters(a, b)).toBeCloseTo(haversineMeters(b, a), 3);
  });
});
