import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { zodToJsonSchema } from '../src/util/zod-to-json.js';

describe('zodToJsonSchema', () => {
  it('converts primitives', () => {
    expect(zodToJsonSchema(z.string())).toEqual({ type: 'string' });
    expect(zodToJsonSchema(z.number())).toEqual({ type: 'number' });
    expect(zodToJsonSchema(z.boolean())).toEqual({ type: 'boolean' });
  });

  it('converts enum + literal', () => {
    expect(zodToJsonSchema(z.enum(['a', 'b']))).toEqual({ type: 'string', enum: ['a', 'b'] });
    expect(zodToJsonSchema(z.literal('x'))).toEqual({ const: 'x' });
  });

  it('converts object with required + optional', () => {
    const s = z.object({ a: z.string(), b: z.number().optional() });
    const out = zodToJsonSchema(s);
    expect(out.type).toBe('object');
    expect((out.properties as Record<string, unknown>).a).toEqual({ type: 'string' });
    expect((out.properties as Record<string, unknown>).b).toEqual({ type: 'number' });
    expect(out.required).toEqual(['a']);
  });

  it('converts arrays + tuples', () => {
    expect(zodToJsonSchema(z.array(z.number()))).toEqual({
      type: 'array',
      items: { type: 'number' }
    });
    const tup = zodToJsonSchema(z.tuple([z.number(), z.number()]));
    expect(tup.type).toBe('array');
    expect(tup.minItems).toBe(2);
    expect(tup.maxItems).toBe(2);
  });

  it('unwraps ZodEffects (refine)', () => {
    const s = z.object({ x: z.string() }).refine(() => true);
    const out = zodToJsonSchema(s);
    expect(out.type).toBe('object');
  });

  it('handles nullable', () => {
    const out = zodToJsonSchema(z.string().nullable());
    expect(out.oneOf).toBeDefined();
  });
});
