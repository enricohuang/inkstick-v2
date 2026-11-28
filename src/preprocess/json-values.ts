import { JsonReadError, readJsonWith } from '../json-reader.js';
import { ExpressionFailure } from './expression-failure.js';

/** RFC 8259 §6 allows decimals and integers beyond JavaScript's exact range.
 * Source display preserves their original spelling and keeps these tokens
 * distinct from signed preprocessing arithmetic. */
export class JsonNumber {
  constructor(readonly spelling: string) {
    Object.freeze(this);
  }
}

/** PlantUML Preprocessing JSON, “%size”. JSON strings retain their data
 * provenance during iteration and explicit conversion. A member lookup
 * exposes plain source text, which reports its UTF-16 length instead.
 * https://plantuml.com/preprocessing-json */
export class JsonString {
  constructor(readonly text: string) {
    Object.freeze(this);
  }

  toString(): string {
    return this.text;
  }
}

/** PlantUML Preprocessing JSON, “%json_add”. An evaluated integer
 * inserted into a container retains its arithmetic value. Its JSON
 * origin still prevents it from satisfying an integer-only builtin.
 * https://plantuml.com/preprocessing-json */
export class JsonInteger {
  constructor(readonly value: number) {
    Object.freeze(this);
  }

  toString(): string {
    return String(this.value);
  }
}

export type SourceValue = string | number | boolean | null | JsonNumber | JsonString | JsonInteger | SourceValue[] | JsonObject;
export type JsonObject = { [name: string]: SourceValue };
export type JsonEntry = readonly [name: string, value: SourceValue];

const ordered = new WeakMap<object, readonly JsonEntry[]>();

export function isJsonObject(value: SourceValue): value is JsonObject {
  return value !== null && typeof value === 'object' && ordered.has(value);
}

export function jsonEntries(value: JsonObject): readonly JsonEntry[] {
  return ordered.get(value)!;
}

export function jsonObject(entries: JsonEntry[]): JsonObject {
  const result: JsonObject = Object.create(null);
  for (const [key, value] of entries) result[key] = value;
  ordered.set(result, entries);
  return result;
}

export function readSourceJson(source: string, start = 0): { value: SourceValue; end: number } {
  return readJsonWith<SourceValue>(source, start, {
    string: value => new JsonString(value), literal: value => value, array: values => values,
    number: spelling => new JsonNumber(spelling),
    object: entries => jsonObject(entries.map(({ key, value }) => [key, value])),
  });
}

export function parseSourceJson(source: string): SourceValue {
  const parsed = readSourceJson(source);
  if (!/^[ \t\r\n]*$/.test(source.slice(parsed.end))) throw new JsonReadError('Unexpected text after JSON data.', parsed.end);
  return parsed.value;
}

// Apply the reader's depth bound to derived and externally loaded trees.
// A shared subtree consumes the data budget for each occurrence.
export function boundedSourceJson(value: SourceValue, offset: number): SourceValue {
  let size = 0;
  const visit = (child: SourceValue, depth: number): void => {
    if (depth > 40) throw new ExpressionFailure('JSON nesting exceeds 40 levels.', offset, true);
    size += child instanceof JsonString ? child.text.length : child instanceof JsonNumber ? child.spelling.length : 8;
    if (size > 200_000) throw new ExpressionFailure('JSON data exceeds 200000 characters.', offset, true);
    if (Array.isArray(child)) {
      if (child.length > 25_000) throw new ExpressionFailure('JSON array exceeds 25000 entries.', offset, true);
      for (const item of child) visit(item, depth + 1);
    } else if (isJsonObject(child)) {
      for (const [key, item] of jsonEntries(child)) {
        size += key.length;
        visit(item, depth + 1);
      }
    }
  };
  visit(value, 0);
  return value;
}

function jsonText(value: SourceValue): string {
  if (value instanceof JsonNumber) return value.spelling;
  if (value instanceof JsonInteger) return value.toString();
  if (value instanceof JsonString) return JSON.stringify(value.text);
  if (Array.isArray(value)) return '[' + value.map(jsonText).join(',') + ']';
  if (value !== null && typeof value === 'object') {
    // Property lookup sees the latest value. Written source preserves the
    // original entry order, even when a JSON producer repeats a key.
    return '{' + jsonEntries(value).map(([key, child]) => JSON.stringify(key) + ':' + jsonText(child)).join(',') + '}';
  }
  return JSON.stringify(value);
}

export function displayValue(value: SourceValue): string {
  if (typeof value === 'string') return value;
  return value instanceof JsonString ? value.text : jsonText(value);
}
