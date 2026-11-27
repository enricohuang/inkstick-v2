import { SemanticDataError, type SemanticDiagnostic } from './resources.js';

function reject(code: string, message: string, path: string, category: SemanticDiagnostic['category'] = 'malformed-transport'): never {
  throw new SemanticDataError([{
    severity: 'error', category, code, message, path,
    hint: 'Use explicit native diagram/profile identities and passive canonical JSON;helpers resolve unambiguous metamodel field names.',
  }]);
}

/** Admit plain values and aliases with bounded depth and descriptor inspection. */
export function assertPassiveDiagramData(value: unknown, maxDepth = 128): void {
  const active = new Set<object>();
  const stack: { value: unknown; path: string; depth: number; exit?: boolean }[] = [{ value, path: '', depth: 0 }];
  while (stack.length) {
    const entry = stack.pop()!;
    const { value, path, depth } = entry;
    if (!value || typeof value !== 'object') {
      if (typeof value === 'function' || typeof value === 'symbol' || typeof value === 'bigint') {
        reject('diagram-non-json-data', 'Diagram data must be passive JSON.', path);
      }
      continue;
    }
    if (entry.exit) {
      active.delete(value);
      continue;
    }
    if (depth > maxDepth) {
      reject('diagram-data-depth-exhausted', `Diagram JSON exceeds the ${maxDepth}-level data limit.`, path, 'inconclusive');
    }
    if (active.has(value)) reject('diagram-data-cycle', 'JSON data cannot contain object cycles.', path);
    const prototype = Object.getPrototypeOf(value);
    if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) {
      reject('diagram-non-json-data', 'Use plain JSON objects.', path);
    }
    // An ancestor check preserves legal reuse of the same record across siblings.
    active.add(value);
    stack.push({ ...entry, exit: true });
    // RFC 6901 §3 encodes each exact property name for physical diagnostics.
    for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(value))) {
      if (!descriptor.enumerable) continue;
      const childPath = path + '/' + key.replaceAll('~', '~0').replaceAll('/', '~1');
      if (!('value' in descriptor)) reject('diagram-executable-descriptor', 'Getters and setters are not diagram data.', childPath);
      stack.push({ value: descriptor.value, path: childPath, depth: depth + 1 });
    }
  }
}
