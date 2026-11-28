import { JsonReadError, readJsonWith } from '../json-reader.js';

/** RFC 8259 §6 allows decimals and integers beyond JavaScript's exact range.
 * Source display preserves their original spelling and keeps these tokens
 * distinct from signed preprocessing arithmetic. */
export class JsonNumber {
  constructor(readonly spelling: string) {
    Object.freeze(this);
  }
}

export type SourceValue = string | number | boolean | null | JsonNumber | SourceValue[] | JsonObject;
type JsonObject = { [name: string]: SourceValue };
type JsonEntry = readonly [name: string, value: SourceValue];

const ordered = new WeakMap<JsonObject, readonly JsonEntry[]>();

function jsonObject(entries: JsonEntry[]): JsonObject {
  const result: JsonObject = Object.create(null);
  for (const [key, value] of entries) result[key] = value;
  ordered.set(result, entries);
  return result;
}

export function readSourceJson(source: string, start = 0): { value: SourceValue; end: number } {
  return readJsonWith<SourceValue>(source, start, {
    string: value => value, literal: value => value, array: values => values,
    number: spelling => new JsonNumber(spelling),
    object: entries => jsonObject(entries.map(({ key, value }) => [key, value])),
  });
}

export function parseSourceJson(source: string): SourceValue {
  const parsed = readSourceJson(source);
  if (!/^[ \t\r\n]*$/.test(source.slice(parsed.end))) throw new JsonReadError('Unexpected text after JSON data.', parsed.end);
  return parsed.value;
}

function jsonText(value: SourceValue): string {
  if (value instanceof JsonNumber) return value.spelling;
  if (Array.isArray(value)) return '[' + value.map(jsonText).join(',') + ']';
  if (value !== null && typeof value === 'object') {
    // Property lookup sees the latest value. Written source preserves the
    // original entry order, even when a JSON producer repeats a key.
    const fields = ordered.get(value) ?? Object.entries(value);
    return '{' + fields.map(([key, child]) => JSON.stringify(key) + ':' + jsonText(child)).join(',') + '}';
  }
  return JSON.stringify(value);
}

export function displayValue(value: SourceValue): string {
  return typeof value === 'string' ? value : jsonText(value);
}
