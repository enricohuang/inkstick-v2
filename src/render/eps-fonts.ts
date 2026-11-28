import type { Font, Glyph } from 'fontkit';
import { postscriptOperands as operands, postscriptPath } from './postscript.js';
import type { Segment } from './svg-path.js';
import type { Matrix } from './svg-scene.js';

interface Character {
  name: string;
  slot: number;
  advance: number;
  bounds: number[];
  path: string;
}
interface Subset {
  name: string;
  font: Font;
  characters: Character[];
}
interface Face {
  table: Map<string, { subset: Subset; character: Character }>;
  subset: Subset;
}

function characterName(glyph: Glyph): string {
  const codes = glyph.codePoints;
  if (codes.length && codes.every(point => point <= 0xffff))
    return 'uni' + codes.map(point => point.toString(16).toUpperCase().padStart(4, '0')).join('');
  if (codes.length === 1) return 'u' + codes[0]!.toString(16).toUpperCase();
  return 'glyph' + glyph.id;
}

/** Adobe PostScript Language Reference, 3rd ed. §§5.3 and 5.7. Type 3
 * Encoding positions are single bytes. Allocate bounded subsets so every
 * label can retain its shaped glyphs, advance and portable program.
 * https://www.adobe.com/jp/print/postscript/pdfs/PLRM.pdf */
export class EpsFonts {
  private readonly faces = new Map<string, Face>();
  private readonly subsets: Subset[] = [];

  show(family: string, font: Font, glyph: Glyph, path: Segment[], matrix: Matrix, x: number, y: number): string {
    let face = this.faces.get(family);
    if (!face) {
      face = { table: new Map(), subset: this.allocate(font) };
      this.faces.set(family, face);
    }
    const key = JSON.stringify([glyph.id, glyph.codePoints]);
    let entry = face.table.get(key);
    if (!entry) {
      if (face.subset.characters.length === 255) face.subset = this.allocate(font);
      const { subset } = face;
      const ratio = 1000 / font.unitsPerEm;
      const name = characterName(glyph);
      const slot = subset.characters.length + 1;
      const { minX, minY, maxX, maxY } = glyph.bbox;
      const character: Character = {
        name: subset.characters.some(prior => prior.name === name) ? `${name}_${slot}` : name,
        slot,
        advance: glyph.advanceWidth * ratio,
        bounds: path.length ? [minX, minY, maxX, maxY].map(value => value * ratio) : [0, 0, 0, 0],
        path: path.length ? postscriptPath(path, [ratio, 0, 0, ratio, 0, 0]) + '\nfill' : '',
      };
      subset.characters.push(character);
      entry = { subset, character };
      face.table.set(key, entry);
    }
    const slot = entry.character.slot.toString(16).padStart(2, '0');
    return `/${entry.subset.name} findfont [${operands(matrix)}] makefont setfont ${operands([x, y])} moveto <${slot}> show`;
  }

  private allocate(font: Font): Subset {
    const subset = { font, name: 'InkstickEPS' + (this.subsets.length + 1), characters: [] };
    this.subsets.push(subset);
    return subset;
  }

  definitions(): string[] {
    return this.subsets.map(({ name, font, characters }) => {
      const scale = 1000 / font.unitsPerEm;
      const { minX, minY, maxX, maxY } = font.bbox;
      const encoding = characters.map(character => `Encoding ${character.slot} /${character.name} put`);
      const glyphs = characters.map(({ name: character, advance, bounds, path }) =>
        `/${character} {\n${operands([advance, 0, ...bounds])} setcachedevice\n${path}\n} bind def`);
      return [
        `/${name} 12 dict dup begin`, `/FontName /${name} def`, '/FontType 3 def',
        '/FontMatrix [0.001 0 0 0.001 0 0] def', `/FontBBox [${operands([minX, minY, maxX, maxY].map(value => value * scale))}] def`,
        '/Encoding 256 array def', '0 1 255 { Encoding exch /.notdef put } for', ...encoding,
        `/CharProcs ${characters.length + 1} dict dup begin`, '/.notdef { 0 0 0 0 0 0 setcachedevice } bind def', ...glyphs, 'end def',
        '/BuildGlyph { exch begin CharProcs exch 2 copy known not { pop /.notdef } if get exec end } bind def',
        '/BuildChar { 1 index /Encoding get exch get 1 index /BuildGlyph get exec } bind def',
        'end definefont pop',
      ].join('\n');
    });
  }
}
