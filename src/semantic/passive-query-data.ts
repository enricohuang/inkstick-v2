/** Admit JSON-compatible query data and let each caller supply its diagnostics. */
export function assertPassiveQueryData(
  input: unknown,
  label: string,
  fail: (kind: 'budget' | 'passive', message: string) => Error,
  limits: { readonly maxDepth?: number } = {},
): void {
  const stack: { value: unknown; depth: number; leave?: boolean }[] = [{ value: input, depth: 0 }],
    active = new Set<object>();
  let steps = 0;
  while (stack.length) {
    const { value, depth, leave } = stack.pop()!;
    if (leave) {
      active.delete(value as object);
      continue;
    }
    if (++steps > 10000 || depth > (limits.maxDepth ?? 8))
      throw fail('budget', label + ' data exceeds its finite transport budget.');
    if (value === null || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value)))
      continue;
    if (typeof value === 'string') {
      if (value.length > 65536) throw fail('budget', 'A query string exceeds the transport limit.');
      continue;
    }
    if (
      !value ||
      typeof value !== 'object' ||
      (!Array.isArray(value) && ![Object.prototype, null].includes(Object.getPrototypeOf(value)))
    )
      throw fail('passive', 'Use plain passive JSON query data.');
    if (active.has(value)) throw fail('passive', 'Query records cannot be cyclic.');
    active.add(value);
    stack.push({ value, depth, leave: true });
    if (Object.getOwnPropertySymbols(value).length)
      throw fail('passive', 'Query records cannot contain symbol fields.');
    // Inspect descriptors before schema parsing so getters stay unevaluated.
    for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(value))) {
      if (Array.isArray(value) && k === 'length') continue;
      if (
        !d.enumerable ||
        !('value' in d) ||
        (Array.isArray(value) && (!/^(0|[1-9]\d*)$/.test(k) || Number(k) >= value.length))
      )
        throw fail('passive', 'Query data cannot contain accessors,hidden fields or non-JSON array fields.');
      stack.push({ value: d.value, depth: depth + 1 });
    }
  }
}
