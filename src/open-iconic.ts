import { readFileSync } from 'node:fs';
import type { SvgSprite } from './svg-sprites.js';

const catalog: Readonly<Record<string, string>> = JSON.parse(
  readFileSync(new URL('../assets/open-iconic.json', import.meta.url), 'utf8'),
);

export const openIconicNames: readonly string[] = Object.freeze(Object.keys(catalog).sort());
const snapshots = new Map<string, Readonly<SvgSprite>>();

/** Each original Open Iconic drawing has an 8 by 8 viewBox. Preserve
 * its raw geometry for reuse without a font or renderer dependency.
 * https://github.com/iconic/open-iconic
 * https://www.w3.org/TR/SVG2/coords.html#ViewBoxAttribute */
export function getOpenIconic(name: string): Readonly<SvgSprite> | undefined {
  if (!Object.hasOwn(catalog, name)) return;
  const existing = snapshots.get(name);
  if (existing) return existing;
  const snapshot = Object.freeze({ kind: 'svg' as const, width: 8, height: 8, svg: catalog[name]! });
  snapshots.set(name, snapshot);
  return snapshot;
}
