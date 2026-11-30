import { createHash } from 'node:crypto';
import { spritePixelPaint, type BitmapSprite } from '../sprites.js';
import { escapeXml } from './text.js';

/** SVG 2 §§9.3 and 13.10.1 use path commands and shape rendering to
 * retain pixel boundaries. Combine equal shades into reusable paths.
 * https://www.w3.org/TR/SVG2/paths.html#PathData
 * https://www.w3.org/TR/SVG2/painting.html#ShapeRendering */
export function bitmapSpriteDefinition(name: string, sprite: BitmapSprite, ink: string) {
  const identity = createHash('sha256').update(JSON.stringify([name, sprite, ink])).digest('hex');
  const id = 'inkstick-sprite-' + identity;
  const shades = new Map<number, string[]>();
  for (const [y, row] of sprite.pixels.entries()) {
    for (let start = 0; start < row.length;) {
      let end = start + 1;
      while (end < row.length && row[start] === row[end]) end++;
      const level = Number.parseInt(row[start]!, 16);
      if (level) {
        let paths = shades.get(level);
        if (!paths) shades.set(level, paths = []);
        const width = end - start;
        paths.push(`M${start} ${y}h${width}v1h-${width}z`);
      }
      start = end;
    }
  }
  const paths = [...shades].map(([level, commands]) => {
    const { fill, opacity } = spritePixelPaint(level, sprite.levels, ink);
    return `<path d="${commands.join('')}" fill="${fill}" fill-opacity="${opacity}" data-sprite-level="${level}"/>`;
  }).join('');
  return { id, svg: `<g id="${id}" data-sprite-definition="${escapeXml(name)}" shape-rendering="crispEdges">${paths}</g>` };
}
