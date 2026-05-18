import type { ZodTypeAny, ZodObject, ZodEffects } from 'zod';

type JsonSchema = Record<string, unknown>;

export function zodToJsonSchema(schema: ZodTypeAny): JsonSchema {
  return convert(unwrap(schema));
}

function unwrap(schema: ZodTypeAny): ZodTypeAny {
  let s: ZodTypeAny = schema;
  while ((s as { _def?: { typeName?: string } })._def?.typeName === 'ZodEffects') {
    s = (s as ZodEffects<ZodTypeAny>)._def.schema;
  }
  return s;
}

function convert(schema: ZodTypeAny): JsonSchema {
  const def = (schema as { _def: { typeName: string } })._def;
  switch (def.typeName) {
    case 'ZodString':
      return { type: 'string' };
    case 'ZodNumber':
      return { type: 'number' };
    case 'ZodBoolean':
      return { type: 'boolean' };
    case 'ZodLiteral':
      return { const: (def as unknown as { value: unknown }).value };
    case 'ZodEnum':
      return { type: 'string', enum: (def as unknown as { values: string[] }).values };
    case 'ZodNullable':
      return {
        oneOf: [
          convert((def as unknown as { innerType: ZodTypeAny }).innerType),
          { type: 'null' }
        ]
      };
    case 'ZodOptional':
      return convert((def as unknown as { innerType: ZodTypeAny }).innerType);
    case 'ZodDefault':
      return convert((def as unknown as { innerType: ZodTypeAny }).innerType);
    case 'ZodArray':
      return {
        type: 'array',
        items: convert((def as unknown as { type: ZodTypeAny }).type)
      };
    case 'ZodTuple': {
      const items = (def as unknown as { items: ZodTypeAny[] }).items.map(convert);
      return { type: 'array', items, minItems: items.length, maxItems: items.length };
    }
    case 'ZodObject': {
      const shape = (schema as ZodObject<Record<string, ZodTypeAny>>).shape;
      const properties: JsonSchema = {};
      const required: string[] = [];
      for (const [k, v] of Object.entries(shape)) {
        properties[k] = convert(v as ZodTypeAny);
        const inner = (v as { _def: { typeName: string } })._def.typeName;
        if (inner !== 'ZodOptional' && inner !== 'ZodDefault') required.push(k);
      }
      const out: JsonSchema = { type: 'object', properties };
      if (required.length) out.required = required;
      return out;
    }
    case 'ZodUnion': {
      const opts = (def as unknown as { options: ZodTypeAny[] }).options.map(convert);
      return { oneOf: opts };
    }
    case 'ZodUnknown':
    case 'ZodAny':
      return {};
    default:
      return {};
  }
}
