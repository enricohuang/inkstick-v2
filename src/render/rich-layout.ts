import { hasRichBlock, parseRichDocument } from '../rich-blocks.js';
import { placeRichBlocks } from './rich-block-layout.js';
import type { TextFormat } from '../model.js';
import { createRichTextContext, fontFamily, isGraphicRun, parseRichText, serializeRichRuns, type RichRun, type RichStyle } from '../rich-text.js';
import { fontStrokeWidth, requestedFontWeight, withTextAppearance } from '../text-appearance.js';
import { cjkTextMetrics, FONT_SIZE, LINE_HEIGHT, monoTextMetrics, wrapMeasured, type TextMetrics } from './text.js';
import { positionTabRuns } from './text-tabs.js';
import type { WidthCell } from '../text-widths.js';
import { cjkFontForGrapheme } from './cjk-fonts.js';
import { spriteFootprint, type Sprite } from '../sprites.js';
import { imageFootprint, type InlineImage } from '../images.js';
import { getOpenIconic, iconFootprint } from '../open-iconic.js';
import type { SvgSprite } from '../svg-sprites.js';
import { emojiCode, emojiFootprint, getEmoji, type EmojiReference } from '../emoji.js';
import { compileQrCode, qrCodeFootprint } from '../qrcode.js';
import { compileMath, mathFootprint, type MathReference, type MathVector } from '../math.js';
import type { PreparedSubdiagram } from './subdiagrams.js';

type GraphicBox = { height: number } & (
  { kind: 'sprite' | 'icon'; asset: Sprite; name: string; tint?: string } |
  { kind: 'emoji'; asset: Readonly<SvgSprite>; reference: EmojiReference; code: string } |
  { kind: 'qrcode'; asset: Readonly<SvgSprite>; source: string } |
  { kind: 'math'; asset: Readonly<MathVector>; reference: MathReference; baseline: number } |
  { kind: 'diagram'; asset: Readonly<PreparedSubdiagram>; id: string } |
  { kind: 'image'; asset: InlineImage; source: string }
);

interface PlacedRun extends RichRun {
  x: number;
  width: number;
  size: number;
  baseline: number;
  face: TextMetrics;
  stroke: number;
  glyphScale?: number;
  contrastSurface?: string;
  graphic?: GraphicBox;
}

export type RichPrimitive =
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; stroke?: string; strokeWidth?: number; dash?: string }
  | { kind: 'rect'; x: number; y: number; width: number; height: number; fill: string }
  | { kind: 'circle'; x: number; y: number; radius: number };

export interface RichLine {
  width: number;
  height: number;
  runs: PlacedRun[];
  kind?: 'heading' | 'list' | 'rule' | 'tree' | 'code' | 'table';
  primitives?: RichPrimitive[];
}

export interface RichLayout {
  width: number;
  marked: boolean;
  widthOnly?: boolean;
  lines: RichLine[];
}

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const styledMetrics = new WeakMap<TextMetrics, Record<TextFormat, TextMetrics>>();
const ascii = /^[\x00-\x7f]*$/;

/** Unicode 16.0.0 UAX #29 §3. Keep base glyphs and combining marks in
 * the same face. Join adjacent graphemes in the same face for shaping.
 * https://www.unicode.org/reports/tr29/tr29-45.html#Grapheme_Cluster_Boundaries */
function fontSpans(text: string, preferred: TextMetrics, base: TextMetrics): {text:string;face:TextMetrics}[] {
  if (!base.cjkFallback || ascii.test(text) || preferred.hasGlyphs?.(text) !== false) return [{text,face:preferred}];
  const spans: {text:string;face:TextMetrics}[] = [];
  for (const {segment} of graphemes.segment(text)) {
    let face = preferred;
    if (!preferred.hasGlyphs!(segment)) {
      if (preferred !== base && base.hasGlyphs?.(segment)) face = base;
      else {
        const fallback = cjkFontForGrapheme(segment);
        if (fallback) face = cjkTextMetrics(fallback);
      }
    }
    const previous = spans.at(-1);
    if (previous?.face === face) previous.text += segment;
    else spans.push({text:segment,face});
  }
  return spans;
}

function newLines(runs: RichRun[]): RichRun[][] {
  const lines: RichRun[][] = [[]];
  for (const run of runs) {
    if (isGraphicRun(run)) {
      lines.at(-1)!.push(run);
      continue;
    }
    const parts = run.text.split(/\r\n|\r|\n/);
    for (const [index, text] of parts.entries()) {
      if (index) lines.push([]);
      if (text) lines.at(-1)!.push({ text, style: run.style });
    }
  }
  return lines;
}

function placeLine(runs: RichRun[], base: TextMetrics, size: number, defaults: RichStyle = {}): RichLine {
  let x = 0;
  let baseline = base.baseline(size);
  const placed: PlacedRun[] = [];
  for (const raw of runs) {
    const captured = raw.image && base.images && Object.hasOwn(base.images, raw.image.source)
      ? base.images[raw.image.source] : undefined;
    const emoji = raw.emoji && getEmoji(raw.emoji.name);
    let run = raw;
    if (raw.emoji && !emoji) {
      const { emoji: _missing, ...fallback } = raw;
      run = fallback;
    } else if (raw.image && !captured) {
      const { image, ...fallback } = raw;
      const label = /^https?:\/\//i.test(image.source) ? `(Cannot decode: ${image.source})` : '(Cannot decode)';
      const { href, tooltip } = raw.style;
      run = { ...fallback, text: label, style: { font: 'mono', size: 14, color: '#000000', href, tooltip } };
    }
    const style = withTextAppearance(defaults, run.style);
    // The surrounding document color follows text runs. An inline
    // hyperlink keeps its own default ink unless the span colors it.
    if (run.style.href && run.style.color === undefined) delete style.color;
    const preferred = base.resolveFont?.(style) ?? (style.font && fontFamily(style.font, 0) === 'mono' ? monoTextMetrics() : base);
    const fontSize = (style.size ?? size) * (style.script ? .8 : 1);
    const shift = style.script === 'sup' ? -size * .4 : style.script === 'sub' ? size * .2 : 0;
    if (isGraphicRun(run)) {
      let graphic: GraphicBox | undefined;
      let width = 0;
      if (run.diagram) {
        const child = base.subdiagrams?.[run.diagram.id];
        if (child) {
          width = child.width;
          graphic = { kind: 'diagram', asset: child, id: run.diagram.id, height: child.height };
        }
      } else if (run.math) {
        const box = mathFootprint(run.math, fontSize);
        width = box.width;
        graphic = { kind: 'math', asset: compileMath(run.math), reference: run.math, height: box.height, baseline: box.baseline };
      } else if (run.qrcode) {
        const box = qrCodeFootprint(run.qrcode);
        width = box.width;
        graphic = { kind: 'qrcode', asset: compileQrCode(run.qrcode.source), source: run.qrcode.source, height: box.height };
      } else if (run.emoji && emoji) {
        const box = emojiFootprint(style.size ?? size);
        width = box.width;
        graphic = { kind: 'emoji', asset: emoji, reference: run.emoji, code: emojiCode(run.emoji.name)!, height: box.height };
      } else if (run.icon) {
        const asset = getOpenIconic(run.icon.name);
        if (asset) {
          const box = iconFootprint(run.icon, style.size ?? size);
          width = box.width;
          graphic = { kind: 'icon', asset, name: run.icon.name, tint: run.icon.color, height: box.height };
        }
      } else if (run.image && captured) {
        const box = imageFootprint(captured, run.image);
        width = box.width;
        graphic = { kind: 'image', asset: captured, source: run.image.source, height: box.height };
      } else if (run.sprite) {
        const asset = base.sprites && Object.hasOwn(base.sprites, run.sprite.name) ? base.sprites[run.sprite.name] : undefined;
        if (asset) {
          const box = spriteFootprint(asset, run.sprite, fontSize);
          width = box.width;
          graphic = { kind: 'sprite', asset, name: run.sprite.name, tint: run.sprite.color, height: box.height };
        }
      }
      if (graphic) {
        // The graphic's bottom descends by a fifth of the row's size.
        // Resolve its top against the same baseline as the text runs.
        // A formula supplies its own rise from its outline origin.
        // Align that baseline to the surrounding measured text.
        const top = graphic.kind === 'math' ? shift - graphic.baseline
          : (graphic.kind === 'sprite' ? shift : 0) - (graphic.height - size * .2);
        baseline = Math.max(baseline, -top);
        placed.push({ ...run, style, x, width, size: fontSize, baseline: top, face: preferred, stroke: 0, graphic });
        x += width;
      }
      continue;
    }
    // A captured face contributes its own ink before synthetic emphasis.
    const registered = preferred.registered;
    const paint = registered?.italic ? { ...style, italic: false } : style;
    const remaining = registered ? { weight: 400 + Math.max(0, requestedFontWeight(style) - registered.weight) } : style;
    const stroke = fontStrokeWidth(remaining, fontSize);
    const inkPad = stroke + (paint.italic ? .22 * fontSize : 0);
    const measure = (text: string) => {
      const parts = fontSpans(text,preferred,base);
      return parts.reduce((sum,part)=>sum + part.face.measure(part.text,fontSize),text ? inkPad : 0);
    };
    const match = base.widthSamples;
    const advance = match ? (text: string) => match(text).reduce((total, cell) => total + measure(cell.sample ?? cell.text), 0) : measure;
    const append = (text: string, left: number) => {
      for (const cell of match?.(text) ?? [{text}]) {
        const parts = fontSpans(cell.text,preferred,base).map(part=>({...part,width:part.face.measure(part.text,fontSize)}));
        if (parts.length && cell.text) parts.at(-1)!.width += inkPad;
        const natural = parts.reduce((sum,part)=>sum+part.width,0);
        const reserved = cell.sample === undefined ? natural : measure(cell.sample);
        const glyphScale = cell.sample === undefined ? undefined : natural > 0 ? reserved / natural : 1;
        let x = left;
        for (const part of parts) {
          const width = part.width * (glyphScale ?? 1);
          placed.push({ ...run, ...part, style:paint, width, x, size:fontSize, baseline:shift, stroke, glyphScale });
          baseline = Math.max(baseline, part.face.baseline(fontSize) - shift);
          x += width;
        }
        left += reserved;
      }
    };
    if (run.text.includes('\t')) {
      const space = base.widthSamples?.(' ')[0]?.sample ?? ' ';
      const spaceWidth = fontSpans(space,preferred,base).reduce((sum,part)=>sum+part.face.measure(part.text,fontSize),0);
      const positioned = positionTabRuns(run.text, advance, spaceWidth, x, style.tabSize);
      for (const segment of positioned.runs) append(segment.text, segment.left);
      x = positioned.end;
    } else {
      const width = advance(run.text);
      append(run.text, x);
      x += width;
    }
  }
  let height = Math.max(LINE_HEIGHT, size * 1.45);
  for (const run of placed) {
    run.baseline += baseline;
    if (run.graphic) {
      height = Math.max(height, run.baseline + run.graphic.height);
      continue;
    }
    // The font baseline anchors ink within a row. Its offset does not
    // replace line clearance, which follows the largest positioned face.
    const top = run.baseline - run.face.baseline(run.size);
    // A bundled fallback still owns a full caption row before its
    // baseline is aligned with the main face. Account for that offset
    // after measuring the fallback's ascent, descent and line gap.
    const minimum = run.face.family.startsWith('Inkstick CJK ') ? LINE_HEIGHT : run.size * 1.45;
    height = Math.max(height, top + Math.max(minimum, run.face.lineHeight?.(run.size) ?? 0));
  }
  return { width: x, height: Math.ceil(height), runs: placed };
}

function compose(value: string, face: TextMetrics, size: number, defaults?: RichStyle): RichLayout {
  const parsed = parseRichText(value, createRichTextContext(face.knownFont, undefined, defaults?.monospacedFont));
  const lines = newLines(parsed.runs).map(line => placeLine(line, face, size, defaults));
  return describeLines(lines, parsed.marked || value.includes('\t'));
}

function describeLines(lines: RichLine[], styleMarked: boolean): RichLayout {
  const marked = styleMarked || lines.some(line=>line.runs.some(run=>run.face.registered || run.face.family.startsWith('Inkstick CJK ')));
  const widthOnly = !marked && lines.some(line => line.runs.some(run => run.glyphScale !== undefined));
  return { marked:marked || widthOnly, ...(widthOnly && {widthOnly}), width:Math.max(0,...lines.map(row=>row.width)), lines };
}

/** A typography default can style literal text without changing its
 * display language. Use the same positioned runs for box measurement
 * and painting, including the bundled face chosen by an inline span. */
export function styledCaption(value: string, face: TextMetrics, size: number, defaults: RichStyle, structured = false, wrapWidth?: number): RichLayout {
  const block = structured ? face.richBlock?.(value, size, defaults, wrapWidth) : undefined;
  if (block) return { ...block, marked: true };
  const formatted = face.richLine?.(value, size, defaults);
  if (formatted) return { ...formatted, marked: true };
  const lines = newLines([{ text: value, style: {} }]).map(row => placeLine(row, face, size, defaults));
  return { marked: true, width: Math.max(0, ...lines.map(row => row.width)), lines };
}

/** PlantUML “Style (or CSS like style)”, MaximumWidth. Explicit zero
 * preserves authored rows and spacing. Positive limits compare advances
 * in the selected face, including synthetic emphasis and inline sizes.
 * https://plantuml.com/style-evolution */
export function wrapStyledCaption(value: string, width: number, face: TextMetrics, size: number, defaults: RichStyle): string[] {
  if (face.authoredLines) return face.authoredLines(value, width, size, defaults);
  if (width === 0) return value.split(/\r\n|\r|\n/);
  return wrapMeasured(value, width, {
    ...face, measure: text => placeLine([{ text, style: {} }], face, size, defaults).width,
  }, size);
}
function grouped(units: RichRun[]): RichRun[] {
  const runs: RichRun[] = [];
  for (const part of units) {
    const last = runs.at(-1);
    if (last?.style === part.style && !isGraphicRun(last) && !isGraphicRun(part)) last.text += part.text;
    else runs.push({ ...part });
  }
  return runs;
}

function* wrapUnits(value: string, face: TextMetrics): Generator<WidthCell> {
  for (const part of face.widthSamples?.(value) ?? [{text:value}]) {
    if (part.sample !== undefined) yield part;
    else for (const {segment} of graphemes.segment(part.text)) yield {text:segment};
  }
}

function wrapLine(source: RichRun[], width: number, font: TextMetrics, size: number, defaults?: RichStyle): RichRun[][] {
  let line: RichRun[] = [];
  let word: RichRun[] = [];
  let separator: RichRun | undefined;
  const results: RichRun[][] = [];
  const flush = () => {
    results.push(grouped(line));
    line = [];
  };
  // Subtracting column padding can lose a fraction at an exact measured
  // boundary. Keep a word that fits to within font-advance precision.
  const fit = (groups: RichRun[]) => placeLine(grouped(groups), font, size, defaults).width <= width + 1e-6;
  const emitWord = () => {
    if (!word.length) return;
    const join = line.length && separator ? [separator] : [];
    const combined = [...line, ...join, ...word];
    if (fit(combined)) line = combined;
    else {
      if (line.length) flush();
      if (fit(word)) line = word;
      else for (const unit of word) {
        const extended = [...line, unit];
        if (line.length && !fit(extended)) {
          flush();
          line.push(unit);
        } else line = extended;
      }
    }
    word = [];
    separator = undefined;
  };
  for (const run of source) {
    if (isGraphicRun(run)) {
      word.push(run);
      continue;
    }
    for (const { text:segment, sample } of wrapUnits(run.text,font)) {
      if (sample !== undefined) word.push({text:segment,style:run.style});
      else if (segment === '\t') {
        emitWord();
        const tab = { text: segment, style: run.style };
        if (line.length && !fit([...line, tab])) flush();
        line.push(tab);
        separator = undefined;
      } else if (/^\s+$/.test(segment) && (run.style.font ?? defaults?.font) !== 'mono') {
        emitWord();
        separator ??= { text: ' ', style: run.style };
      } else word.push({ text: segment, style: run.style });
    }
  }
  emitWord();
  flush();
  return results;
}

export function formattedTextMetrics(base: TextMetrics, format: TextFormat): TextMetrics {
  const cached = styledMetrics.get(base);
  if (cached) return cached[format];
  const plain: TextMetrics = { ...base, forFormat: target => formattedTextMetrics(base, target) };
  if (base.widthSamples || base.cjkFallback || base.resolveFont) {
    plain.richLine = (value, size = FONT_SIZE, defaults) => {
      if (!base.widthSamples && !defaults?.font && (ascii.test(value) || base.hasGlyphs?.(value))) return;
      const lines = newLines([{text:value,style:{}}]).map(line => placeLine(line,base,size,defaults));
      const layout = describeLines(lines,value.includes('\t'));
      return base.widthSamples || layout.marked ? layout : undefined;
    };
    plain.measure = (value,size = FONT_SIZE) => plain.richLine!(value,size)?.width ?? base.measure(value,size);
  }
  if (base.widthSamples || base.resolveFont) {
    plain.authoredLines = (value,width,size,defaults) => {
      const paragraphs = value.split(/\r\n|\r|\n/);
      if (width === 0) return paragraphs;
      return paragraphs.flatMap(text => wrapLine([{text,style:{}}],width,base,size,defaults)
        .map(line => line.map(run => run.text).join('')));
    };
  }
  const richLine = (value: string, size = FONT_SIZE, defaults?: RichStyle) => compose(value, base, size, defaults);
  const richBlock = (value: string, size = FONT_SIZE, defaults?: RichStyle, wrapWidth = 0): RichLayout | undefined => {
    if (!hasRichBlock(value)) return;
    const document = parseRichDocument(value, base.knownFont, undefined, defaults?.monospacedFont);
    const shape = (runs: RichRun[], rowSize = size, rowDefaults = defaults) => placeLine(runs, base, rowSize, rowDefaults);
    const lines = placeRichBlocks(document, size, shape, (runs, rowSize = size, width = wrapWidth) => {
      const rows = newLines(runs);
      return (width ? rows.flatMap(row => wrapLine(row, width, base, rowSize, defaults)) : rows)
        .map(row => shape(row, rowSize));
    }, wrapWidth);
    const width = lines.reduce((max, row) => Math.max(max, row.width), 0);
    return { marked: document.marked, lines, width };
  };
  const creole: TextMetrics = {
    ...plain, richLine, richBlock,
    measure(value, size) { return richLine(value, size).width; },
    authoredLines(value, width, size, defaults) {
      const parsed = parseRichText(value, createRichTextContext(base.knownFont, undefined, defaults?.monospacedFont));
      if (!defaults && !parsed.marked) return wrapMeasured(value, width, plain, size);
      const lines = newLines(parsed.runs);
      if (width === 0) return lines.map(serializeRichRuns);
      return lines.flatMap(line => wrapLine(line, width, base, size, defaults)).map(serializeRichRuns);
    },
  };
  const variants = { plain, creole };
  styledMetrics.set(base, variants);
  return variants[format];
}
