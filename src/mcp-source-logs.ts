import type { SourceLog } from './diagnostics.js';

export function sourceLogContent(logs: SourceLog[]) {
  return logs.length ? [{ type: 'text' as const, text: JSON.stringify({ logs }) }] : [];
}
