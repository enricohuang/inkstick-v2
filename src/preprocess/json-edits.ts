import { ExpressionFailure } from './expression-failure.js';
import { displayValue, isJsonObject, jsonEntries, jsonObject, JsonInteger, JsonNumber, JsonString, type SourceValue } from './json-values.js';

function requireJson(value: SourceValue, offset: number): SourceValue {
  if (typeof value === 'string' || typeof value === 'number')
    throw new ExpressionFailure('JSON editing requires JSON data.', offset, false,
      'Use a JSON object/array or %str2json to create a JSON scalar before editing.');
  return value;
}

function dataValue(value: SourceValue): SourceValue {
  if (typeof value === 'number') return new JsonInteger(value);
  return typeof value === 'string' ? new JsonString(value) : value;
}

// Apply the JSON reader's depth bound to derived trees too. Edits can share
// a subtree in memory, but each occurrence consumes the output data budget.
function boundedResult(value: SourceValue, offset: number): SourceValue {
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

/** PlantUML Preprocessing JSON, “%json_add”. Append dictionary entries
 * even when the name is already present. Lookup resolves the latest entry
 * and each edit constructs a new container, preserving borrowed values.
 * https://plantuml.com/preprocessing-json */
export function appendJson(args: readonly SourceValue[], offset: number): SourceValue {
  const [target, keyOrItem, value] = args;
  const data = requireJson(target!, offset);
  if (Array.isArray(data)) return boundedResult([...data, dataValue(keyOrItem!)], offset);
  if (!isJsonObject(data)) return boundedResult(data, offset);
  if (value === undefined) throw new ExpressionFailure('JSON object add requires a property name and value.', offset, false,
    'Use %json_add(object,key,value), or %json_add(array,value).');
  return boundedResult(jsonObject([...jsonEntries(data), [displayValue(keyOrItem!), dataValue(value)]]), offset);
}

/** PlantUML Preprocessing JSON, “%json_remove”. Remove the last matching
 * entry, exposing any earlier value with the same name. Array indexes
 * require a signed source integer, even when a JSON number spells one.
 * https://plantuml.com/preprocessing-json */
export function removeJson([target, selector]: readonly SourceValue[], offset: number): SourceValue {
  const data = requireJson(target!, offset);
  if (Array.isArray(data)) return boundedResult(typeof selector === 'number' && selector >= 0 && selector < data.length
    ? data.filter((_, index) => index !== selector) : data, offset);
  if (!isJsonObject(data)) return boundedResult(data, offset);
  const key = displayValue(selector!);
  const entries = jsonEntries(data);
  for (let index = entries.length - 1; index >= 0; index--) {
    if (entries[index]![0] === key)
      return boundedResult(jsonObject([...entries.slice(0, index), ...entries.slice(index + 1)]), offset);
  }
  return boundedResult(data, offset);
}
