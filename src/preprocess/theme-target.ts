import { posix } from 'node:path';
import { CatalogError, catalogLimits } from './catalog.js';

function splitLocation(argument: string): [name: string, base?: string] {
  let quote: string | undefined;
  for (let index = 0; index < argument.length; index++) {
    const char = argument[index]!;
    if (quote) {
      if (char === quote) quote = undefined;
      continue;
    }
    if (char === '"' || char === "'") quote = char;
    else if (/\s/.test(char)) {
      const separator = /^\s+from(?:\s+|$)/i.exec(argument.slice(index));
      if (separator) return [argument.slice(0, index).trim(), argument.slice(index + separator[0].length).trim()];
    }
  }
  return [argument.trim()];
}

function unquote(value: string): string {
  if (!/^["']/.test(value)) return value;
  if (value.at(-1) !== value[0]) throw new CatalogError('Unclosed quoted theme name or location.');
  return value.slice(1, -1);
}

/** PlantUML Themes, “Local themes” and “Themes from the Internet”.
 * Resolve the expected source filename after one argument expansion.
 * `_none_` leaves prior style statements in their original order.
 * https://plantuml.com/theme */
export function themeTarget(argument: string, pinned: boolean): string | undefined {
  let [name, base] = splitLocation(argument);
  if (!pinned) {
    name = unquote(name);
    if (base !== undefined) base = unquote(base);
  }
  if (!name) throw new CatalogError('Missing theme name after !theme.');
  if (name.includes('/') || name.includes('\0') || name.length > catalogLimits.nameCharacters)
    throw new CatalogError('Theme names require 1–8000 characters without slash separators or NUL.');
  const filename = `puml-theme-${name}.puml`;
  if (base === undefined) return name === '_none_' ? undefined : `theme:///${encodeURIComponent(name)}/${encodeURIComponent(filename)}`;
  if (!base) throw new CatalogError('Missing theme location after from.');
  if (base.startsWith('<')) {
    if (!base.endsWith('>')) throw new CatalogError('Unclosed standard-library theme location.');
    return `<${posix.join(base.slice(1, -1), filename)}>`;
  }
  if (/^https?:\/\//i.test(base)) {
    try {
      const url = new URL(base);
      url.pathname = url.pathname.replace(/\/?$/, '/') + filename;
      return url.href;
    } catch {
      throw new CatalogError('Invalid HTTP(S) theme location.');
    }
  }
  return posix.join(base, filename);
}
