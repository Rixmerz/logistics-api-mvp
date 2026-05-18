import { describe, it, expect } from 'vitest';
import { AppError, errCodes } from '../src/errors.js';

describe('AppError', () => {
  it('carries status, code, message, details', () => {
    const err = new AppError(400, errCodes.VALIDATION, 'bad', { field: 'x' });
    expect(err.httpStatus).toBe(400);
    expect(err.code).toBe('VALIDATION_ERROR');
    expect(err.message).toBe('bad');
    expect(err.details).toEqual({ field: 'x' });
    expect(err instanceof Error).toBe(true);
  });
});
