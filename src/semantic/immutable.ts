/** Freeze independently parsed JSON data, without exposing mutable shared maps. */
export function immutableData<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) immutableData(child);
    Object.freeze(value);
  }
  return value;
}
