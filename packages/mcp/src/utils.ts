import { z } from 'zod';

type Literal = string | number | bigint | boolean | null | undefined;

type JsonSchema = {
  $ref?: unknown;
  type?: unknown;
  enum?: unknown;
  const?: unknown;
  default?: unknown;
  anyOf?: unknown;
  oneOf?: unknown;
  allOf?: unknown;
  properties?: unknown;
  required?: unknown;
  additionalProperties?: unknown;
  items?: unknown;
  minItems?: unknown;
  maxItems?: unknown;
  minLength?: unknown;
  maxLength?: unknown;
  pattern?: unknown;
  format?: unknown;
  minimum?: unknown;
  maximum?: unknown;
  [key: string]: unknown;
};

function isJsonSchema(value: unknown): value is JsonSchema {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isLiteral(value: unknown): value is Literal {
  return (
    value === null ||
    value === undefined ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'bigint' ||
    typeof value === 'boolean'
  );
}

/**
 * Converts a JSON Schema object to a Zod schema.
 *
 * Supported: primitives (string/number/integer/boolean/null), `enum`, `const`,
 * objects (with `required`, `additionalProperties`), arrays and tuples,
 * `anyOf`/`oneOf` (union), `allOf` (intersection), `$ref`/`$defs`/`definitions`
 * (including recursive refs), nullable `type` arrays (e.g. `["string","null"]`),
 * string `format` (email/uri/url/uuid/date-time), and `default` values.
 */
export function jsonSchemaToZod(schema: unknown): z.ZodType {
  return convert(schema, isJsonSchema(schema) ? schema : {}, new Map());
}

function convert(schema: unknown, root: JsonSchema, cache: Map<string, z.ZodType>): z.ZodType {
  const base = convertInner(schema, root, cache);
  // Apply a JSON Schema `default` to any node that declares one.
  if (isJsonSchema(schema) && 'default' in schema) {
    try {
      return base.default(schema.default);
    } catch {
      return base;
    }
  }
  return base;
}

function convertInner(schema: unknown, root: JsonSchema, cache: Map<string, z.ZodType>): z.ZodType {
  if (!isJsonSchema(schema)) {
    return z.unknown();
  }

  const { type, enum: enumValues, const: constValue } = schema;

  // $ref — resolve against the document root, supporting recursion via z.lazy.
  if (typeof schema.$ref === 'string') {
    const ref = schema.$ref;
    const cached = cache.get(ref);
    if (cached) return cached;
    const target = resolveRef(ref, root);
    if (!target) return z.unknown();
    const lazy = z.lazy(() => convert(target, root, cache));
    cache.set(ref, lazy);
    return lazy;
  }

  // const — a single allowed value.
  if ('const' in schema) {
    return isLiteral(constValue) ? z.literal(constValue) : z.never();
  }

  // enum
  if (enumValues && Array.isArray(enumValues) && enumValues.length > 0) {
    const stringEnums = enumValues.filter((v): v is string => typeof v === 'string');
    if (stringEnums.length === enumValues.length) {
      return z.enum(stringEnums as [string, ...string[]]);
    }
    const literals = enumValues.filter(isLiteral).map((value) => z.literal(value));
    const [first, second, ...rest] = literals;
    if (!first) return z.never();
    if (!second) return first;
    return z.union([first, second, ...rest]);
  }

  // anyOf / oneOf — union of subschemas.
  const unionOf = schema.anyOf ?? schema.oneOf;
  if (Array.isArray(unionOf) && unionOf.length > 0) {
    const options = unionOf.map((s) => convert(s, root, cache));
    if (options.length === 1) return options[0];
    return z.union(options as [z.ZodType, z.ZodType, ...z.ZodType[]]);
  }

  // allOf — intersection of subschemas.
  const allOf = schema.allOf;
  if (Array.isArray(allOf) && allOf.length > 0) {
    const parts = allOf.map((s) => convert(s, root, cache));
    return parts.reduce((acc, cur) => z.intersection(acc, cur));
  }

  // type as an array, e.g. ["string", "null"] — union of each variant.
  if (Array.isArray(type)) {
    const variants = type.map((t) => convert({ ...schema, type: t }, root, cache));
    if (variants.length === 1) return variants[0];
    return z.union(variants as [z.ZodType, z.ZodType, ...z.ZodType[]]);
  }

  // Objects (explicit `type: "object"` or implicit via `properties`).
  if (type === 'object' || (schema.properties && type === undefined)) {
    return convertObject(schema, root, cache);
  }

  // Arrays and tuples.
  if (type === 'array') {
    return convertArray(schema, root, cache);
  }

  switch (type) {
    case 'string':
      return convertString(schema);
    case 'number':
      return applyNumberConstraints(z.number(), schema);
    case 'integer':
      return applyNumberConstraints(z.number().int(), schema);
    case 'boolean':
      return z.boolean();
    case 'null':
      return z.null();
    default:
      return z.unknown();
  }
}

function convertObject(
  schema: JsonSchema,
  root: JsonSchema,
  cache: Map<string, z.ZodType>,
): z.ZodType {
  const properties = isJsonSchema(schema.properties) ? schema.properties : undefined;
  const required = Array.isArray(schema.required)
    ? schema.required.filter((value): value is string => typeof value === 'string')
    : undefined;
  const additional = schema.additionalProperties;

  if (!properties) {
    // No declared properties — model as a record or empty object.
    if (additional && typeof additional === 'object') {
      return z.record(z.string(), convert(additional, root, cache));
    }
    if (additional === false) return z.object({}).strict();
    return z.record(z.string(), z.unknown());
  }

  const shape: Record<string, z.ZodType> = {};
  for (const [key, value] of Object.entries(properties)) {
    const isRequired = required?.includes(key) ?? false;
    // A field with a `default` already tolerates absence — wrapping it in
    // `.optional()` would short-circuit the default, so leave it unwrapped.
    const hasDefault = value && typeof value === 'object' && 'default' in value;
    const fieldSchema = convert(value, root, cache);
    shape[key] = isRequired || hasDefault ? fieldSchema : fieldSchema.optional();
  }

  const obj = z.object(shape);
  if (additional === false) {
    return obj.strict();
  }
  if (additional === true) {
    return obj.passthrough();
  }
  if (additional && typeof additional === 'object') {
    return obj.catchall(convert(additional, root, cache));
  }
  return obj;
}

function convertArray(
  schema: JsonSchema,
  root: JsonSchema,
  cache: Map<string, z.ZodType>,
): z.ZodType {
  const items = schema.items;
  const minItems = typeof schema.minItems === 'number' ? schema.minItems : undefined;
  const maxItems = typeof schema.maxItems === 'number' ? schema.maxItems : undefined;

  // Tuple form: `items` is an array of positional schemas.
  if (Array.isArray(items)) {
    const tupleItems = items.map((item) => convert(item, root, cache));
    return z.tuple(tupleItems as [z.ZodType, ...z.ZodType[]]);
  }

  const element = items ? convert(items, root, cache) : z.unknown();
  let arr = z.array(element);
  if (minItems !== undefined) arr = arr.min(minItems);
  if (maxItems !== undefined) arr = arr.max(maxItems);
  return arr;
}

function convertString(schema: JsonSchema): z.ZodType {
  let s = z.string();
  if (typeof schema.minLength === 'number') s = s.min(schema.minLength);
  if (typeof schema.maxLength === 'number') s = s.max(schema.maxLength);
  if (typeof schema.pattern === 'string') {
    try {
      s = s.regex(new RegExp(schema.pattern));
    } catch {
      // Ignore invalid/unsupported regex patterns rather than throwing.
    }
  }

  switch (schema.format) {
    case 'email':
      return s.email();
    case 'uri':
    case 'url':
      return s.url();
    case 'uuid':
      return s.uuid();
    case 'date-time':
      return s.datetime({ offset: true });
    default:
      return s;
  }
}

function applyNumberConstraints(base: z.ZodNumber, schema: JsonSchema): z.ZodNumber {
  let n = base;
  if (typeof schema.minimum === 'number') n = n.min(schema.minimum);
  if (typeof schema.maximum === 'number') n = n.max(schema.maximum);
  return n;
}

/** Resolves a local JSON Pointer ref (`#/$defs/Name`) against the root document. */
function resolveRef(ref: string, root: JsonSchema): JsonSchema | null {
  if (!ref.startsWith('#/')) return null;
  const segments = ref
    .slice(2)
    .split('/')
    .map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~'));
  let current: unknown = root;
  for (const segment of segments) {
    if (!isJsonSchema(current) || !(segment in current)) return null;
    current = current[segment];
  }
  return isJsonSchema(current) ? current : null;
}
