import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import { decodeSpriteData, maxSpriteDimension, maxSpritePixels, maxSprites, type BitmapSprite, type Sprite, type Sprites } from './sprites.js';
import { maxSvgSpriteTotalCharacters, SvgSpriteError, svgSprite } from './svg-sprites.js';
import { outsideDocumentAnnotations } from './text-document-annotations.js';
import { createSkinBlockMask } from './text-page-style.js';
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

/** XML 1.0 Fifth Edition §§2.5, 2.7 and 3.1 distinguish comments,
 * CDATA and markup boundaries. Find the end of the outer SVG without
 * interpreting its content as surrounding diagram statements.
 * https://www.w3.org/TR/xml/#sec-comments
 * https://www.w3.org/TR/xml/#sec-cdata-sect */
function svgBoundary(source: string): number | undefined {
  let depth = 0;
  for (let cursor = 0; cursor < source.length;) {
    const opening = source.indexOf('<', cursor);
    if (opening < 0) return;
    const terminator = source.startsWith('<!--', opening) ? '-->' : source.startsWith('<![CDATA[', opening) ? ']]>'
      : source.startsWith('<?', opening) ? '?>' : undefined;
    if (terminator) {
      const close = source.indexOf(terminator, opening + 2);
      if (close < 0) return;
      cursor = close + terminator.length;
      continue;
    }
    let close = opening + 1;
    for (; close < source.length && source[close] !== '>'; close++) {
      const character = source[close]!;
      if (character !== '"' && character !== "'") continue;
      close = source.indexOf(character, close + 1);
      if (close < 0) return;
    }
    if (close === source.length) return;
    const name = source.slice(opening + 1, close).trim();
    if (/^\/?(?:[\w.-]+:)?svg(?:\s|\/|$)/.test(name)) {
      if (name.startsWith('/')) depth--;
      else if (!name.endsWith('/')) depth++;
      if (depth === 0) return close + 1;
    }
    cursor = close + 1;
  }
}

/** PlantUML Sprites, “Inline SVG sprite”. Transport the entire XML
 * resource through the shared static snapshot validator. Its diagnostic
 * coordinates are relative to the <svg opener, including indentation.
 * https://plantuml.com/sprite */
function readSvgDeclaration(lines: readonly string[], index: number, header: RegExpExecArray): DeclaredSprite | SpriteIssue {
  const [, name, nominalWidth, , , , tail] = header;
  const location = locationAt(lines, index);
  if (nominalWidth !== undefined) return spriteIssue(location, 'An SVG sprite uses its SVG dimensions, without a bitmap format header.',
    'Use sprite $name <svg width="24" height="24">…</svg>.');
  const available = [tail!];
  for (let row = index + 1; row < lines.length && !lines[row]!.trimStart().startsWith('@end'); row++) available.push(lines[row]!);
  const source = available.join('\n');
  const close = svgBoundary(source);
  if (close === undefined) return spriteIssue(location, 'Unclosed SVG sprite.',
    'Close the root with </svg> before the next diagram statement or @enduml.');

  const svg = source.slice(0, close);
  const rows = svg.split('\n');
  const end = index + rows.length - 1;
  const opener = lines[index]!.indexOf(tail!);
  const lineEnd = source.indexOf('\n', close);
  const trailing = source.slice(close, lineEnd < 0 ? undefined : lineEnd);
  if (trailing.trim()) {
    return spriteIssue({ line: end + 1, column: rows.at(-1)!.length + trailing.length - trailing.trimStart().length + 1 +
      (end === index ? opener : 0) }, 'Unexpected text after the SVG sprite.',
    'End the declaration after </svg> or a self-closing <svg …/>.');
  }
  try {
    const sprite = svgSprite(svg);
    const path = 'sprites.' + name;
    return { name: name!, sprite, end, sourceMap: { [path]: location, [path + '.kind']: location,
      [path + '.width']: location, [path + '.height']: location, [path + '.svg']: { line: location.line, column: opener + 1 } } };
  } catch (error) {
    if (!(error instanceof SvgSpriteError)) throw error;
    return spriteIssue({ line: index + error.line, column: error.column + (error.line === 1 ? opener : 0) },
      error.message, error.hint, error.unsupported ? 'text-unsupported' : 'text-syntax');
  }
}

/** Blank resource rows before family inference. Source mapping retains
 * physical indices in expanded source and in transported documents. */
export function readSourceSprites(lines: string[]):
  { lines: string[]; sprites: Sprites; sourceMap: SourceMap; diagnostics: Diagnostic[] } | SpriteIssue | undefined {
  if (!lines.some(row => spriteKeyword.test(row.trimStart()))) return;
  const rest = [...lines];
  const catalog = new Map<string, Sprite>();
  const sourceMap: SourceMap = {};
  const diagnostics: Diagnostic[] = [];
  const inSkin = createSkinBlockMask(false);
  let pixels = 0;
  let svgCharacters = 0;
  let closed = false;
  let failure: SpriteIssue | undefined;
  const capture = (text: string, index: number): number | undefined => {
    if (failure || inSkin(text)) return index;
    if (/^@enduml\b/i.test(text)) closed = true;
    if (!spriteKeyword.test(text) || isSequenceConversationLine(text)) return;
    const at = locationAt(lines, index);
    const header = spriteHeader.exec(text);
    let declaration: DeclaredSprite | SpriteIssue;
    if (closed) declaration = spriteIssue(at, 'Only comments and blank lines may follow @enduml.');
    else if (!header) declaration = spriteIssue(at, 'Malformed sprite declaration.');
    else if (header[1]!.includes('/')) declaration = spriteIssue(at, 'Sprite names cannot contain a slash.');
    else if (/^<svg(?:\s|>|\/)/.test(header[6]!)) declaration = readSvgDeclaration(lines, index, header);
    else declaration = readBitmapDeclaration(lines, index, header);
    if ('diagnostic' in declaration) {
      failure = declaration;
      return index;
    }
    const { name, sprite, end, warning } = declaration;
    const old = catalog.get(name);
    pixels += sprite.width * sprite.height - (old ? old.width * old.height : 0);
    svgCharacters += (sprite.kind === 'svg' ? sprite.svg.length : 0) - (old?.kind === 'svg' ? old.svg.length : 0);
    catalog.set(name, sprite);
    if (catalog.size > maxSprites || pixels > maxSpritePixels) failure = spriteIssue(at, 'Diagram sprites exceed their resource budget.',
      `Use at most ${maxSprites} sprites and ${maxSpritePixels} total pixels.`, 'text-unsupported');
    else if (svgCharacters > maxSvgSpriteTotalCharacters) failure = spriteIssue(at, 'Diagram SVG sprites exceed their character budget.',
      `Use at most ${maxSvgSpriteTotalCharacters} total SVG characters.`, 'text-unsupported');
    Object.assign(sourceMap, declaration.sourceMap);
    if (warning) diagnostics.push(withSourceContext(warning, lines));
    rest.fill('', index, end + 1);
    return end;
  };
  outsideDocumentAnnotations(lines, false, capture);
  if (failure) return failure;
  if (catalog.size) return { lines: rest, sprites: Object.fromEntries(catalog), sourceMap, diagnostics };
}
