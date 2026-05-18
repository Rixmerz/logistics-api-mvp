import { describe, it, expect, beforeEach } from 'vitest';
import { loadConfig, resetConfigForTests } from '../src/config.js';

describe('loadConfig', () => {
  beforeEach(() => {
    resetConfigForTests();
  });

  it('throws when JWT_SECRET too short', () => {
    process.env.JWT_SECRET = 'short';
    process.env.MONGO_URI = 'mongodb://localhost:27017';
    expect(() => loadConfig()).toThrow(/JWT_SECRET/);
  });

  it('parses and defaults correctly', () => {
    process.env.JWT_SECRET = 'a'.repeat(40);
    process.env.MONGO_URI = 'mongodb://localhost:27017';
    process.env.SWAGGER_ENABLED = 'true';
    delete process.env.PORT;
    const c = loadConfig();
    expect(c.PORT).toBe(3000);
    expect(c.JWT_EXPIRES_IN).toBe(86400);
    expect(c.SWAGGER_ENABLED).toBe(true);
  });

  it('coerces booleans from string', () => {
    process.env.JWT_SECRET = 'a'.repeat(40);
    process.env.MONGO_URI = 'mongodb://localhost:27017';
    process.env.SWAGGER_ENABLED = 'false';
    process.env.OTEL_ENABLED = 'false';
    const c = loadConfig();
    expect(c.SWAGGER_ENABLED).toBe(false);
    expect(c.OTEL_ENABLED).toBe(false);
  });
});
