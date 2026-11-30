import type { GraphvizProcessOptions } from './render/graphviz-process.js';

export function graphvizHostOptions(path?: string, timeout?: string, strict = false): {
  selection: boolean; bundled: boolean; timeoutMs: number; graphviz?: GraphvizProcessOptions;
} {
  if (path !== undefined && (!path.trim() || path.includes('\0')))
    throw new Error('--dot-path/GRAPHVIZ_DOT needs a nonempty executable path or vizjs.');
  const timeoutMs = Number(timeout ?? 30) * 1000;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2_147_483_647)
    throw new Error('--graphviz-timeout needs positive seconds with whole-millisecond precision (at most 2147483.647).');
  const selection = path !== undefined;
  const bundled = path?.toLowerCase() === 'vizjs';
  return { selection,bundled,timeoutMs,
    graphviz: selection && !bundled ? { executable:path, timeoutMs, fallback:strict ? 'error' : 'available' } : undefined,
  };
}
