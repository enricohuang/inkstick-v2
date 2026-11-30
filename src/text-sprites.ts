import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import { decodeSpriteData, maxSpriteDimension, maxSpritePixels, maxSprites, type BitmapSprite, type Sprite, type Sprites } from './sprites.js';
import { outsideDocumentAnnotations } from './text-document-annotations.js';
import { outsidePageStyleBlocks } from './text-page-style.js';
import { isSequenceConversationLine } from './text-sequence.js';
import type { SourceMap } from './text-source.js';

const spriteKeyword = /^sprite(?:\s|$)/i;
const spriteHeader = /^sprite\s+\$?([^\s[{}]+)\s*(?:\[(\d+)x(\d+)\/(\d+)(z?)\]\s*)?(.*)$/i;
const declarationHint = 'Use sprite $name { followed by pixel rows and a separate }, or sprite $name [WIDTHxHEIGHT/4z|8z|16z] TOKEN.';

type DeclaredSprite = { name: string; sprite: Sprite; end: number; sourceMap: SourceMap; warning?: Diagnostic };
type SpriteIssue = { diagnostic: Diagnostic };

function locationAt(lines: readonly string[], index: number): SourceLocation {
  const row = lines[index]!;
  return { line: index + 1, column: row.length - row.trimStart().length + 1 };
}

function spriteIssue(location: SourceLocation, message: string, hint = declarationHint, code = 'text-syntax'): SpriteIssue {
  return { diagnostic: { severity: 'error', code, path: '$', location, message, hint } };
}

/** PlantUML Sprites, “Defining and using sprites” and “Encoding Sprite”.
 * Native sixteen-level text infers dimensions from its rows. Packed or
 * compressed data needs dimensions before the pixels can be decoded.
 * https://plantuml.com/sprite */
function readBitmapDeclaration(lines: readonly string[], index: number, header: RegExpExecArray): DeclaredSprite | SpriteIssue {
  const [, name, nominalWidth, nominalHeight, depth, zip, tail] = header;
  const location = locationAt(lines, index);
  const levels = Number(depth ?? 16);
  if (levels !== 4 && levels !== 8 && levels !== 16) return spriteIssue(location, 'Sprites support 4, 8 or 16 gray levels.');
  const compressed = zip === 'z';
  const rows: { value: string; position: number }[] = [];
  let end = index;
  if (tail === '{') {
    for (end = index + 1; end < lines.length; end++) {
      const value = lines[end]!.trim();
      if (value === '}' || value.startsWith('@end')) break;
      if (value && !value.startsWith("'")) rows.push({ value, position: end });
    }
    if (lines[end]?.trim() !== '}') return spriteIssue(location, 'Unclosed sprite pixel block.', 'Add a closing } on its own line before @enduml.');
  } else if (tail && compressed) rows.push({ value: tail, position: index });
  else return spriteIssue(location, 'A sprite needs a multiline pixel block or compressed data.');

  if (!rows.length) return spriteIssue(location, 'A sprite needs nonempty pixel rows.');
  if (rows.length > maxSpriteDimension) return spriteIssue(location, 'Sprite row count exceeds the bitmap resource budget.',
    `Use at most ${maxSpriteDimension} encoded rows.`, 'text-unsupported');
  const inferred = !compressed && levels === 16;
  const width = inferred ? rows[0]!.value.length : Number(nominalWidth);
  const height = inferred ? rows.length : Number(nominalHeight);
  if (width > maxSpriteDimension || height > maxSpriteDimension || width * height > maxSpritePixels) {
    return spriteIssue(location, 'Sprite dimensions exceed the bitmap resource budget.',
      `Use dimensions through ${maxSpriteDimension} and at most ${maxSpritePixels} pixels.`, 'text-unsupported');
  }
  if (!compressed) {
    const invalidDigit = levels === 16 ? /[^0-9a-f]/i : /[^0-9A-Za-z_-]/;
    for (const row of rows) {
      const column = row.value.search(invalidDigit);
      if (column >= 0) {
        const at = locationAt(lines, row.position);
        return spriteIssue({ ...at, column: at.column + column }, 'Invalid sprite pixel character.', levels === 16
          ? 'Use one hexadecimal digit 0–F per pixel.' : 'Use the documented six-bit sprite alphabet for packed 4/8-level rows.');
      }
    }
  }
  let sprite: BitmapSprite;
  try {
    sprite = decodeSpriteData(width, height, levels, rows.map(row => row.value), compressed);
  } catch (error) {
    return spriteIssue(location, error instanceof Error ? error.message : String(error));
  }
  const path = 'sprites.' + name;
  const sourceMap: SourceMap = { [path]: location, [path + '.kind']: location,
    [path + '.levels']: location, [path + '.width']: location, [path + '.height']: location };
  const groupHeight = levels === 4 ? 3 : levels === 8 ? 2 : 1;
  // Several canonical rows may share one packed row. A Deflate token
  // owns the whole bitmap, so generated rows share its header origin.
  for (const [row] of sprite.pixels.entries()) {
    const encoded = rows[Math.floor(row / groupHeight)]?.position ?? index;
    sourceMap[`${path}.pixels.${row}`] = locationAt(lines, compressed ? index : encoded);
  }
  const warning: Diagnostic | undefined = inferred && nominalWidth !== undefined &&
    (Number(nominalWidth) !== width || Number(nominalHeight) !== height) ? {
      severity: 'warning', code: 'text-sprite-size-noop', path, location,
      message: 'Native 16-level text sprites infer dimensions from the first nonempty row and row count.',
      hint: 'Use dimensions matching the pixel rows; packed 4/8-level and compressed dimensions are exact.',
    } : undefined;
  return { name: name!, sprite, end, sourceMap, warning };
}

/** Blank resource rows before family inference. Source mapping retains
 * physical indices in expanded source and in transported documents. */
export function readSourceSprites(lines: string[]):
  { lines: string[]; sprites: Sprites; sourceMap: SourceMap; diagnostics: Diagnostic[] } | SpriteIssue | undefined {
  if (!lines.some(row => spriteKeyword.test(row.trimStart()))) return;
  const visible = outsidePageStyleBlocks(outsideDocumentAnnotations(lines, false));
  const rest = [...lines];
  const catalog = new Map<string, Sprite>();
  const sourceMap: SourceMap = {};
  const diagnostics: Diagnostic[] = [];
  let pixels = 0;
  let closed = false;
  for (let index = 0; index < visible.length; index++) {
    const text = visible[index]!.trim();
    if (/^@enduml\b/i.test(text)) closed = true;
    if (!spriteKeyword.test(text) || isSequenceConversationLine(text)) continue;
    const at = locationAt(lines, index);
    const header = spriteHeader.exec(text);
    if (closed) return spriteIssue(at, 'Only comments and blank lines may follow @enduml.');
    if (!header) return spriteIssue(at, 'Malformed sprite declaration.');
    if (header[1]!.includes('/')) return spriteIssue(at, 'Sprite names cannot contain a slash.');
    const declaration = readBitmapDeclaration(lines, index, header);
    if ('diagnostic' in declaration) return declaration;
    const { name, sprite, end, warning } = declaration;
    const old = catalog.get(name);
    pixels += sprite.width * sprite.height - (old ? old.width * old.height : 0);
    catalog.set(name, sprite);
    if (catalog.size > maxSprites || pixels > maxSpritePixels) return spriteIssue(at, 'Diagram sprites exceed their resource budget.',
      `Use at most ${maxSprites} sprites and ${maxSpritePixels} total pixels.`, 'text-unsupported');
    Object.assign(sourceMap, declaration.sourceMap);
    if (warning) diagnostics.push(withSourceContext(warning, lines));
    rest.fill('', index, end + 1);
    index = end;
  }
  if (catalog.size) return { lines: rest, sprites: Object.fromEntries(catalog), sourceMap, diagnostics };
}
