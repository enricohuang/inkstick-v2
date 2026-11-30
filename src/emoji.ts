import { readFileSync } from 'node:fs';
import { colorHex } from './colors.js';
import type { SvgSprite } from './svg-sprites.js';

interface EmojiCatalogue {
  svg: Record<string, string>;
  aliases: Record<string, string>;
  catalog: Record<string, string | null>;
}

// The bundled SVG files come from the pinned Twemoji release. The
// Unicode and alias association is documented in the catalog provenance.
// https://github.com/jdecked/twemoji
// https://github.com/github/gemoji
const assets: EmojiCatalogue = JSON.parse(readFileSync(new URL('../assets/emoji.json', import.meta.url), 'utf8'));

export const emojiAttribution = 'Twemoji · Twitter, Inc. and contributors · CC-BY 4.0';
export const emojiCodes: readonly string[] = Object.freeze(Object.keys(assets.svg).sort());
export const emojiNames: readonly string[] = Object.freeze(Object.keys(assets.aliases).sort());
const preferred = new Map(Object.entries(assets.catalog).map(([key, name]) => [assets.aliases[key]!, name]));
export const emojiCatalog: Readonly<Record<string, string | null>> = Object.freeze(
  Object.fromEntries(emojiNames.map(name => [name, preferred.get(assets.aliases[name]!) ?? null])),
);

export function emojiCode(name: string): string | undefined {
  const normalized = name.toLowerCase();
  return Object.hasOwn(assets.aliases, normalized) ? assets.aliases[normalized] : undefined;
}

const snapshots = new Map<string, Readonly<SvgSprite>>();

/** The original SVG has its own viewBox. A stable square slot gives
 * aliases the same footprint, including the non-square watermelon art.
 * SVG 2 §8.7 specifies aspect-ratio preservation inside that slot.
 * https://www.w3.org/TR/SVG2/coords.html#PreserveAspectRatioAttribute */
export function getEmoji(name: string): Readonly<SvgSprite> | undefined {
  const code = emojiCode(name);
  if (!code) return;
  const existing = snapshots.get(code);
  if (existing) return existing;
  const snapshot = Object.freeze({ kind: 'svg' as const, width: 36, height: 36, svg: assets.svg[code]! });
  snapshots.set(code, snapshot);
  return snapshot;
}

export interface EmojiReference {
  name: string;
  color?: string;
  grayscale?: boolean;
  invalidColor?: string;
}

const emojiToken = /^\w+$/;

/** PlantUML Creole, “Emoji”, documents named and numeric references
 * and the optional #0 or color prefix. A tint without chroma selects
 * grayscale. Ignore tint alpha and retain unknown tint text for a
 * located warning during diagram validation.
 * https://plantuml.com/creole */
export function emojiReference(body: string): EmojiReference | undefined {
  const opening = body.indexOf(':');
  if (opening < 0 || !body.endsWith(':')) return;
  const name = body.slice(opening + 1, -1);
  if (!emojiToken.test(name)) return;
  if (opening === 0) return { name };
  const tint = body.slice(1, opening);
  if (body[0] !== '#' || !emojiToken.test(tint)) return;
  if (tint === '0') return { name, grayscale: true };
  const paint = colorHex(tint) ?? colorHex('#' + tint);
  if (!paint) return { name, invalidColor: tint };
  const rgb = paint.slice(1, 7);
  const red = rgb.slice(0, 2);
  return rgb === red.repeat(3) ? { name, grayscale: true } : { name, color: '#' + rgb };
}

/** All emoji reserve a square glyph slot relative to their caption size. */
export function emojiFootprint(size: number): { width: number; height: number } {
  const side = size * 1.5;
  if (!Number.isFinite(size) || size < 0 || side > 8192)
    throw new RangeError('Inline emoji footprint must be between 0 and 8192 logical pixels. Reduce its text size.');
  return { width: side, height: side };
}
