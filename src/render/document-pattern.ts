import { createHash } from 'node:crypto';
import type { DocumentFramePattern } from './document-frame.js';

const tile = 24;
const rounded = (value: number) => Math.round(value * 100) / 100;

function seededNumbers(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function dots(ink: string, next: () => number): string {
  return Array.from({ length: 9 }, (_, index) => {
    const x = rounded(4 + 8 * (index % 3) + next() * 2 - 1);
    const y = rounded(4 + 8 * Math.floor(index / 3) + next() * 2 - 1);
    return `<circle cx="${x}" cy="${y}" r="0.85" fill="${ink}"/>`;
  }).join('');
}

function lines(kind: Exclude<DocumentFramePattern, 'dots'>, ink: string, width: number, next: () => number, dash?: readonly number[]): string {
  const paths: string[] = [];
  const directions = kind === 'cross-hatch' ? [1, -1] : [1];
  const wave = kind === 'zigzag' ? 1.5 : kind === 'zigzag-line' ? 3 : 0;
  const gaps = dash?.length ? ` stroke-dasharray="${dash.join(' ')}"`
    : kind === 'dashed' ? ` stroke-dasharray="3 3" stroke-dashoffset="${rounded(next() * 6)}"` : '';
  for (const direction of directions) {
    const phase = rounded(next() * 3);
    for (let offset = -tile; offset <= tile; offset += 8) {
      const y = (x: number) => rounded(direction * x + offset + phase + (direction === -1 ? tile : 0));
      const from = -8, to = tile + 8;
      let path = `M ${from} ${y(from)}`;
      if (wave) {
        for (let index = from + 4; index < to; index += 4)
          path += ` L ${index} ${rounded(y(index) + (index % 8 === 0 ? wave : -wave))}`;
      }
      path += ` L ${to} ${y(to)}`;
      paths.push(`<path d="${path}"/>`);
    }
  }
  return `<g fill="none" stroke="${ink}" stroke-width="${width}"${gaps}>${paths.join('')}</g>`;
}

/** SVG 2 §14.3 defines user-space pattern tiles. Anchor the tile to the
 * box and derive its phase from the role seed. Dot positions use the
 * same seed even when the outline has zero roughness.
 * https://www.w3.org/TR/SVG2/pservers.html#Patterns */
export function documentPattern(
  kind: DocumentFramePattern, seed: number, ink: string, width: number, x: number, y: number, dash?: readonly number[],
) {
  const next = seededNumbers(seed);
  const content = kind === 'dots' ? dots(ink, next) : lines(kind, ink, width, next, dash);
  const key = JSON.stringify([kind, seed, ink, width, x, y, dash]);
  const id = 'inkstick-frame-pattern-' + createHash('sha256').update(key).digest('hex');
  const definition = `<pattern id="${id}" data-frame-pattern="${kind}" patternUnits="userSpaceOnUse" x="${x}" y="${y}" width="${tile}" height="${tile}">${content}</pattern>`;
  return { fill: `url(#${id})`, definition };
}
