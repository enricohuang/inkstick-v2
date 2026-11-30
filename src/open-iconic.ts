import { readFileSync } from 'node:fs';
import { colorHex } from './colors.js';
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

export interface IconReference {
  name: string;
  scale: number;
  color?: string;
}

const iconName = /^[\p{L}\p{N}_-]+/u;
const scaleNumber = /^(?:\d+(?:\.\d*)?|\.\d+)$/;

function colorOption(option: string | undefined): string | undefined {
  if (!option?.startsWith('color=')) return;
  const color = option.slice(6);
  return color && !color.includes('}') ? color : undefined;
}

function modifiers(tail: string): { scale: number; color?: string } | undefined {
  if (!tail) return { scale: 1 };
  const marker = tail[0];
  const fields = marker === '*' ? 'scale=' + tail.slice(1)
    : marker === ',' ? tail.slice(1)
    : marker === '{' && tail.endsWith('}') ? tail.slice(1, -1) : undefined;
  if (fields === undefined) return;
  const [first, second, extra] = fields.split(',');
  if (extra !== undefined || second !== undefined && colorOption(second) === undefined) return;
  if (first!.startsWith('scale=')) {
    const value = first!.slice(6);
    if (scaleNumber.test(value)) return { scale: Number(value), color: colorOption(second) };
  } else if (second === undefined) {
    const color = colorOption(first);
    if (color !== undefined) return { scale: 1, color };
  }
}

/** PlantUML Creole, “OpenIconic”, documents the `<&name>` body.
 * Normalize the optional scale and color before caption layout. A
 * recognized modifier value can fail separately from an unknown tail.
 * https://plantuml.com/creole */
export function iconReference(body: string): IconReference | undefined {
  const ampersand = body.indexOf('&');
  if (ampersand < 0 || ampersand > 0 && (body[0] !== '#' || ampersand === 1)) return;
  const prefix = ampersand > 0 ? body.slice(1, ampersand) : undefined;
  const reference = body.slice(ampersand + 1);
  const name = iconName.exec(reference)?.[0];
  if (!name) return;
  const parsed = modifiers(reference.slice(name.length));
  if (!parsed) return;
  const { scale } = parsed;
  if (!Number.isFinite(scale) || scale < 0) throw new RangeError('Icon scale must be finite and nonnegative.');
  const paint = parsed.color ?? prefix;
  const color = paint === undefined ? undefined : colorHex(paint) ?? (paint.startsWith('#') ? undefined : colorHex('#' + paint));
  if (paint !== undefined && color === undefined) throw new RangeError(`Invalid icon color "${paint}".`);
  return { name, scale, ...(color && { color }) };
}

/** The source art uses an 8 by 8 viewport at the reference size of 12.
 * Two logical pixels of clearance belong to the measured caption run.
 * https://www.w3.org/TR/SVG2/coords.html#ViewBoxAttribute */
export function iconFootprint({ scale }: IconReference, size: number): { width: number; height: number } {
  if (!Number.isFinite(size) || size < 0 || !Number.isFinite(scale) || scale < 0)
    throw new RangeError('Icon text size and scale must be finite and nonnegative.');
  const side = 8 * scale * size / 12 + 2;
  if (!Number.isFinite(side) || side > 8192)
    throw new RangeError('Inline icon footprint exceeds 8192 logical pixels. Reduce its scale or text size.');
  return { width: side, height: side };
}
