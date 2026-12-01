import { z } from 'zod';
import type { Diagnostic } from './diagnostics.js';
import { jsonNumberPattern } from './json-reader.js';

/** RFC 8259 §§4–7. An ordered display tree keeps repeated names and
 * exact number spellings, including values outside machine arithmetic.
 * https://www.rfc-editor.org/rfc/rfc8259.html#section-4 */
export type JsonData =
  | { type: 'object'; entries: { key: string; value: JsonData }[] }
  | { type: 'array'; items: JsonData[] }
  | { type: 'string'; value: string }
  | { type: 'number'; value: string }
  | { type: 'boolean'; value: boolean }
  | { type: 'null' };

export const jsonDataLimits = { nesting: 40, values: 25_000, stringUnits: 8000 } as const;
const { nesting: maxDepth, values: maxValues, stringUnits } = jsonDataLimits;
const dataString = z.string().max(stringUnits);

export const JsonDataSchema: z.ZodType<JsonData, JsonData> = z.lazy(() => z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('object'), entries: z.array(z.strictObject({ key: dataString, value: JsonDataSchema })).max(maxValues) }),
  z.strictObject({ type: z.literal('array'), items: z.array(JsonDataSchema).max(maxValues) }),
  z.strictObject({ type: z.literal('string'), value: dataString }),
  z.strictObject({ type: z.literal('number'), value: dataString.regex(jsonNumberPattern, 'Use a JSON number spelling.') }),
  z.strictObject({ type: z.literal('boolean'), value: z.boolean() }),
  z.strictObject({ type: z.literal('null') }),
])).meta({ id: 'JsonData' });

/** Guard recursive schema traversal for JavaScript callers. A repeated
 * subtree counts each time it is shown, while a cycle has no finite view. */
export function jsonDataDiagnostic(input: unknown): Diagnostic | undefined {
  if (!input || typeof input !== 'object' || !('nodes' in input) || !Array.isArray(input.nodes)) return;
  for (const [index, node] of input.nodes.entries()) {
    if (!node || typeof node !== 'object' || !('jsonData' in node)) continue;
    const active = new Set<object>();
    let count = 0;
    const visit = (value: unknown, depth: number, path: string): Diagnostic | undefined => {
      const failure = (message: string): Diagnostic => ({
        severity: 'error', code: 'json-data-limit', path, message,
        hint: 'Use an acyclic JSON tree with at most 40 nested levels and 25000 values.',
      });
      if (depth > maxDepth) return failure('JSON data nesting exceeds 40 levels.');
      if (++count > maxValues) return failure('JSON data exceeds 25000 values.');
      if (!value || typeof value !== 'object' || !('type' in value)) return;
      if (active.has(value)) return failure('JSON display data must not contain a cycle.');
      active.add(value);
      if (value.type === 'array' && 'items' in value && Array.isArray(value.items)) {
        for (const [row, child] of value.items.entries()) {
          const issue = visit(child, depth + 1, `${path}.items.${row}`);
          if (issue) return issue;
        }
      } else if (value.type === 'object' && 'entries' in value && Array.isArray(value.entries)) {
        for (const [row, child] of value.entries.entries()) {
          if (!child || typeof child !== 'object' || !('value' in child)) continue;
          const issue = visit(child.value, depth + 1, `${path}.entries.${row}.value`);
          if (issue) return issue;
        }
      }
      active.delete(value);
    };
    const issue = visit(node.jsonData, 0, `nodes.${index}.jsonData`);
    if (issue) return issue;
  }
}

/** Convert ordinary JavaScript JSON data into the canonical display tree. */
export function jsonData(value: unknown): JsonData {
  const active = new Set<object>();
  let count = 0;
  const convert = (value: unknown, depth: number): JsonData => {
    if (depth > maxDepth || ++count > maxValues) throw new TypeError('JSON data exceeds 40 nested levels or 25000 values.');
    if (value === null) return { type: 'null' };
    if (typeof value === 'string') return { type: 'string', value };
    if (typeof value === 'boolean') return { type: 'boolean', value };
    if (typeof value === 'number' && Number.isFinite(value))
      return { type: 'number', value: Object.is(value, -0) ? '-0' : String(value) };
    if (typeof value !== 'object' || active.has(value) ||
        (!Array.isArray(value) && ![null, Object.prototype].includes(Object.getPrototypeOf(value))))
      throw new TypeError('Use an acyclic JSON value: objects, arrays, strings, finite numbers, booleans or null.');
    active.add(value);
    const result: JsonData = Array.isArray(value)
      ? { type: 'array', items: Array.from(value, child => convert(child, depth + 1)) }
      : { type: 'object', entries: Object.entries(value).map(([key, child]) => ({ key, value: convert(child, depth + 1) })) };
    active.delete(value);
    return result;
  };
  return convert(value, 0);
}

export function jsonDataText(data: JsonData): string {
  switch (data.type) {
    case 'object': return '{' + data.entries.map(({ key, value }) => `${JSON.stringify(key)}: ${jsonDataText(value)}`).join(', ') + '}';
    case 'array': return '[' + data.items.map(jsonDataText).join(', ') + ']';
    case 'string': return JSON.stringify(data.value);
    case 'number': return data.value;
    case 'boolean': return String(data.value);
    case 'null': return 'null';
  }
}
