import { posix } from 'node:path';
import type { IncludeResolver, IncludeSource } from './types.js';

export const maxMemoryModules = 1000;
export const maxMemoryModuleCharacters = 4_000_000;

const http = /^https?:\/\//i;

function moduleUrl(target: string, from?: string): string {
  const url = new URL(target, from);
  if (!http.test(url.href)) throw new Error('Web resources require HTTP or HTTPS.');
  if (url.username || url.password) throw new Error('Use resolver headers for URL authentication.');
  url.hash = '';
  return url.href;
}

function moduleName(name: string): string {
  if (!name || name.length > 8000 || name.includes('\0'))
    throw new TypeError('Module names must contain 1–8000 characters without NUL.');
  return http.test(name) ? moduleUrl(name) : posix.normalize(name);
}

/** Snapshot explicit module data. POSIX IDs resolve the same on every host. */
export function createMemoryIncludeResolver(sources: Readonly<Record<string, string>>): IncludeResolver {
  const modules = new Map<string, IncludeSource>();
  let characters = 0;
  for (const [name, source] of Object.entries(sources)) {
    const id = moduleName(name);
    if (typeof source !== 'string' || source.length > 200_000)
      throw new TypeError('Each in-memory module must be a string of at most 200000 characters.');
    characters += name.length + source.length;
    if (modules.size >= maxMemoryModules || characters > maxMemoryModuleCharacters)
      throw new RangeError('In-memory modules exceed the 1000-module/4000000-character bundle limit.');
    if (modules.has(id)) throw new TypeError(`Duplicate normalized module name ${id}.`);
    modules.set(id, { id, source });
  }
  return ({ target, from }) => {
    const name = moduleName(target);
    const relative = http.test(target) ? name
      : from && http.test(from) ? moduleUrl(target, from)
      : posix.isAbsolute(name) ? name : posix.join(from ? posix.dirname(from) : '.', name);
    const module = modules.get(relative) ?? modules.get(name);
    return module && { ...module };
  };
}
