import { readFileSync } from 'node:fs';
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
