import { ExpressionFailure } from './expression-failure.js';
import {
  boundedSourceJson, displayValue, isJsonObject, jsonEntries, jsonObject, JsonInteger, JsonString,
  type JsonEntry, type JsonObject, type SourceValue,
} from './json-values.js';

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

function sourceIndex(selector: SourceValue | undefined, length: number): selector is number {
  return typeof selector === 'number' && selector >= 0 && selector < length;
}

/** PlantUML Preprocessing JSON, “%json_add”. Append dictionary entries
 * even when the name is already present. Lookup resolves the latest entry
 * and each edit constructs a new container, preserving borrowed values.
 * https://plantuml.com/preprocessing-json */
export function appendJson(args: readonly SourceValue[], offset: number): SourceValue {
  const [target, keyOrItem, value] = args;
  const data = requireJson(target!, offset);
  if (Array.isArray(data)) return boundedSourceJson([...data, dataValue(keyOrItem!)], offset);
  if (!isJsonObject(data)) return boundedSourceJson(data, offset);
  if (value === undefined) throw new ExpressionFailure('JSON object add requires a property name and value.', offset, false,
    'Use %json_add(object,key,value), or %json_add(array,value).');
  return boundedSourceJson(jsonObject([...jsonEntries(data), [displayValue(keyOrItem!), dataValue(value)]]), offset);
}

/** PlantUML Preprocessing JSON, “%json_remove”. Remove the last matching
 * entry, exposing any earlier value with the same name. Array indexes
 * require a signed source integer, even when a JSON number spells one.
 * https://plantuml.com/preprocessing-json */
export function removeJson([target, selector]: readonly SourceValue[], offset: number): SourceValue {
  const data = requireJson(target!, offset);
  if (Array.isArray(data)) return boundedSourceJson(sourceIndex(selector, data.length)
    ? data.filter((_, index) => index !== selector) : data, offset);
  if (!isJsonObject(data)) return boundedSourceJson(data, offset);
  const key = displayValue(selector!);
  const entries = jsonEntries(data);
  for (let index = entries.length - 1; index >= 0; index--) {
    if (entries[index]![0] === key)
      return boundedSourceJson(jsonObject([...entries.slice(0, index), ...entries.slice(index + 1)]), offset);
  }
  return boundedSourceJson(data, offset);
}

// Index the last authored occurrence, so a replacement keeps its position
// and earlier duplicates. Updates advance this index as new keys arrive.
function updateObject(object: JsonObject, updates: readonly JsonEntry[], recursive: boolean): JsonObject {
  if (!updates.length) return object;
  const rows = [...jsonEntries(object)];
  const latest = new Map<string, number>();
  for (const [index, [key]] of rows.entries()) latest.set(key, index);
  for (const [key, value] of updates) {
    const index = latest.get(key);
    if (index === undefined) {
      latest.set(key, rows.length);
      rows.push([key, value]);
    } else {
      const previous = rows[index]![1];
      const next = recursive && isJsonObject(previous) && isJsonObject(value)
        ? updateObject(previous, jsonEntries(value), true) : value;
      rows[index] = [key, next];
    }
  }
  return jsonObject(rows);
}

/** PlantUML Preprocessing JSON, “%json_set”. The two-argument form
 * preserves untouched fields by descending only into pairs of objects.
 * The three-argument form replaces the selected field as a whole.
 * https://plantuml.com/preprocessing-json */
export function setJson([target, selector, value]: readonly SourceValue[], offset: number): SourceValue {
  const data = requireJson(target!, offset);
  if (value === undefined) return boundedSourceJson(isJsonObject(data) && isJsonObject(selector!)
    ? updateObject(data, jsonEntries(selector), true) : data, offset);
  if (Array.isArray(data)) return boundedSourceJson(sourceIndex(selector, data.length)
    ? data.map((item, index) => index === selector ? dataValue(value) : item) : data, offset);
  if (!isJsonObject(data)) return boundedSourceJson(data, offset);
  return boundedSourceJson(updateObject(data, [[displayValue(selector!), dataValue(value)]], false), offset);
}

/** PlantUML Preprocessing JSON, “%json_merge”. Arrays concatenate in
 * source order. On objects the right-hand entry replaces the whole field.
 * https://plantuml.com/preprocessing-json */
export function mergeJson([first, second]: readonly SourceValue[], offset: number): SourceValue {
  const left = requireJson(first!, offset), right = requireJson(second!, offset);
  if (Array.isArray(left) && Array.isArray(right)) return boundedSourceJson([...left, ...right], offset);
  const leftObject = isJsonObject(left), rightObject = isJsonObject(right);
  if (leftObject && rightObject) return boundedSourceJson(updateObject(left, jsonEntries(right), false), offset);
  if ((leftObject || Array.isArray(left)) !== (rightObject || Array.isArray(right)))
    throw new ExpressionFailure('Cannot merge a JSON container with a scalar.', offset, false,
      'Merge two objects or two arrays; unlike container types preserve the first argument.');
  return boundedSourceJson(left, offset);
}
