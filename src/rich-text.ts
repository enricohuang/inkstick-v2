import { colorHex } from './colors.js';
import { HyperlinkError, parseInlineLink } from './hyperlinks.js';
import { spriteReference, type SpriteReference } from './sprites.js';
import { imageReference, InlineImageError, type ImageReference } from './images.js';
import { iconReference, type IconReference } from './open-iconic.js';
import { emojiCode, emojiReference, type EmojiReference } from './emoji.js';
import { qrCodeFootprint, QrCodeError, qrCodeReference, type QrCodeReference } from './qrcode.js';
import { compileMath, MathError, mathSpan, type MathReference } from './math.js';
import type { SubdiagramReference } from './subdiagrams.js';

export interface RichStyle {
  weight?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  wave?: boolean;
  underlineColor?: string;
  strikeColor?: string;
  waveColor?: string;
  color?: string;
  background?: string;
  font?: string;
  monospacedFont?: string;
  tabSize?: number;
  size?: number;
  script?: 'sub' | 'sup';
  href?: string;
  tooltip?: string;
}

export interface RichRun {
  text: string;
  style: RichStyle;
  sprite?: SpriteReference;
  image?: ImageReference;
  icon?: IconReference;
  emoji?: EmojiReference;
  qrcode?: QrCodeReference;
  math?: MathReference;
  diagram?: SubdiagramReference;
  offset?: number;
}
export interface RichText { runs: RichRun[]; marked: boolean }
export const isGraphicRun = (run: RichRun): boolean =>
  run.sprite !== undefined || run.image !== undefined || run.icon !== undefined ||
  run.emoji !== undefined || run.qrcode !== undefined || run.math !== undefined || run.diagram !== undefined;

export class RichTextError extends Error {
  constructor(message: string, readonly offset: number, readonly hint: string, readonly unsupported = true) {
    super(message);
  }
}

type Decoration = 'bold' | 'italic' | 'underline' | 'strike' | 'wave';
const maximumSize = 2_147_483_647;
const emphasis: Readonly<Record<string, Decoration | 'font'>> = {
  '**': 'bold', '//': 'italic', '__': 'underline', '--': 'strike', '~~': 'wave', '""': 'font',
};
const decorationTags: Readonly<Record<string, Decoration>> = {
  b: 'bold', i: 'italic', u: 'underline', s: 'strike', w: 'wave',
};
const namedTags = new Set([...Object.keys(decorationTags), 'plain', 'color', 'back', 'font', 'size', 'sub', 'sup']);
const markers = Object.keys(emphasis);
const quoteEscape = /^[~*_/"<\[\]-]$/;
const tagName = (name: string) => {
  const normalized = name.toLowerCase();
  return normalized === 'strike' || normalized === 'del' ? 's' : normalized;
};

type NamedFont = (name: string) => boolean;

export function fontFamily(value: string, offset: number, knownFont?: NamedFont): string {
  const name = value.replace(/^"(.*)"$/, '$1');
  // An explicit resource takes precedence over legacy display aliases
  // such as Monospaced. The public parser still recognizes those aliases.
  if (knownFont?.(name.trim())) return name.trim();
  if (/^(?:mono|monospaced|monospace|courier(?: new)?|inkstick mono)$/i.test(name)) return 'mono';
  if (/^(?:kalam|inkstick excalifont|excalifont|inkstick diagram|diagram)$/i.test(name)) return 'diagram';
  if (name.length > 200)
    throw new RichTextError('Font family names longer than 200 characters exceed the portable resource limit.', offset,
      'Use a shorter font alias or family name.');
  if (!name.trim() || /[\u0000-\u001f\u007f<>]/.test(name))
    throw new RichTextError('Invalid registered font name.', offset, 'Use a nonblank font name up to 200 characters.', false);
  return name.trim();
}

function isXmlCharacter(code: number): boolean {
  // XML 1.0 (Fifth Edition) §2.2 defines the characters portable in SVG.
  return code === 9 || code === 10 || code === 13 ||
    (code >= 0x20 && code <= 0xd7ff) || (code >= 0xe000 && code <= 0xfffd) ||
    (code >= 0x10000 && code <= 0x10ffff);
}

function fontAttributes(source: string, offset: number, knownFont?: NamedFont): RichStyle | undefined {
  const style: RichStyle = {};
  let remaining = source.trim();
  while (remaining) {
    const attribute = /^([a-zA-Z][\w]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+))/.exec(remaining);
    if (!attribute) throw new RichTextError('Malformed font attributes.', offset,
      'Use <font color="blue" size="22">text</font>.', false);
    const name = attribute[1]!.toLowerCase();
    const value = attribute[2] ?? attribute[3] ?? attribute[4]!;
    switch (name) {
      case 'color': {
        const paint = colorHex(value);
        if (!paint) return;
        style.color = paint;
        break;
      }
      case 'size':
        if (/^\d+$/.test(value)) style.size = Number(value);
        break;
      case 'face':
      case 'name': {
        const family = value.replace(/&#(\d+);/g, (_, digits: string) => {
          const code = Number(digits);
          if (!isXmlCharacter(code)) throw new RichTextError('Invalid font-name character reference.', offset,
            'Use a valid Unicode character reference.', false);
          return String.fromCodePoint(code);
        });
        style.font = fontFamily(family, offset, knownFont);
        break;
      }
      default:
        throw new RichTextError(`Font attribute "${name}" is not supported.`, offset,
          'Use color, size and a bundled or registered font name.');
    }
    remaining = remaining.slice(attribute[0].length).trimStart();
  }
  return style;
}

function legacyStyle(body: string, offset: number, knownFont?: NamedFont): { name: string; style: RichStyle } | undefined {
  const head = /^[a-z]+/i.exec(body)?.[0];
  if (!head) return;
  const name = tagName(head);
  if (!namedTags.has(name)) return;
  const tail = body.slice(head.length);
  const colon = tail.startsWith(':');
  if (tail && !colon && !/^\s/.test(tail)) return;
  if (tail && !colon && name !== 'font' && name !== 'color') return;
  const argument = colon ? tail.slice(1) : tail.trimStart();
  let style: RichStyle = {};

  if (name === 'plain') {
    style = { bold: false, italic: false, underline: false, strike: false, wave: false, font: 'diagram' };
  } else if (name === 'color' || name === 'back') {
    const paint = colorHex(argument);
    if (!paint) return;
    style[name === 'color' ? 'color' : 'background'] = paint;
  } else if (name === 'size') {
    if (!/^\d+$/.test(argument)) return;
    style.size = Number(argument);
  } else if (name === 'sub' || name === 'sup') {
    style.script = name;
  } else if (name === 'font') {
    if (argument && colon) style.font = fontFamily(argument, offset, knownFont);
    else if (argument) {
      const attributes = fontAttributes(argument, offset, knownFont);
      if (!attributes) return;
      style = attributes;
    }
  } else {
    const key = decorationTags[name]!;
    style[key] = true;
    if (colon) {
      const paint = colorHex(argument);
      if (!paint) return;
      if (key === 'underline' || key === 'strike' || key === 'wave') style[`${key}Color`] = paint;
    }
  }
  if (style.size !== undefined && style.size > maximumSize)
    throw new RichTextError('Rich-text font size exceeds the native integer range.', offset,
      'Use an integer font size from 0 through 2147483647; export pixel and vector budgets still apply.');
  return { name, style };
}

function hasClosingPair(source: string, marker: string, index: number): boolean {
  for (let cursor = index; cursor < source.length && source[cursor] !== '\n'; cursor++) {
    if (source[cursor] === '~' && source[cursor + 1] !== '~') cursor++;
    else if (source.startsWith(marker, cursor)) return true;
  }
  return false;
}

function sameStyle(left: RichStyle, right: RichStyle): boolean {
  const keys = Object.keys(left) as (keyof RichStyle)[];
  return keys.length === Object.keys(right).length && keys.every(key => left[key] === right[key]);
}

export interface RichTextContext {
  style: RichStyle;
  stack: { name: string; previous: RichStyle }[];
  knownFont?: NamedFont;
  monospacedFont?: string;
  fontReference?: (name: string, offset: number) => void;
}

export function createRichTextContext(knownFont?: NamedFont, fontReference?: RichTextContext['fontReference'], monospacedFont?: string): RichTextContext {
  return { style: {}, stack: [], ...(knownFont && { knownFont }), ...(fontReference && { fontReference }),
    ...(monospacedFont && { monospacedFont }) };
}

/** PlantUML Creole, “Emphasized text”, “Escape character”, “Special characters”
 * and “Legacy HTML” document these inline forms. See https://plantuml.com/creole. */
export function parseRichText(source: string, context: RichTextContext = createRichTextContext()): RichText {
  const runs: RichRun[] = [];
  const { stack } = context;
  const decimals = /&#(\d+);/y;
  const lastLinkEnd = source.lastIndexOf(']]');
  let marked = false;
  let style = context.style;
  let lastStyle: RichStyle | undefined;
  const append = (value: string, formatting = style) => {
    if (!value) return;
    const last = runs.at(-1);
    if (last && !isGraphicRun(last) && (lastStyle === formatting || sameStyle(last.style, formatting))) last.text += value;
    else runs.push({ text: value, style: { ...formatting } });
    lastStyle = formatting;
  };
  const open = (name: string, change: RichStyle) => {
    if (stack.length >= 40)
      throw new RichTextError('Rich-text nesting exceeds 40 levels.', 0, 'Reduce nested formatting spans.');
    stack.push({ name, previous: style });
    style = { ...style, ...change };
    marked = true;
  };
  const close = (name: string) => {
    for (let index = stack.length - 1; index >= 0; index--) {
      if (stack[index]!.name !== name) continue;
      // Closing an outer span retires every nested span inside it.
      style = stack[index]!.previous;
      stack.length = index;
      marked = true;
      return true;
    }
    return false;
  };

  for (let index = 0; index < source.length;) {
    const character = source[index]!;
    const pair = source.slice(index, index + 2);
    if (character === '~' && pair !== '~~' && quoteEscape.test(source[index + 1] ?? '')) {
      append(source[index + 1]!);
      marked = true;
      index += 2;
      continue;
    }

    if (pair === '[[' && lastLinkEnd >= index + 2) {
      // An extra opening bracket surrounds the inline link literally.
      // Whole-member links are processed separately from display captions.
      if (source[index + 2] === '[') {
        append('[');
        index++;
        continue;
      }
      let link;
      try {
        link = parseInlineLink(source, index)!;
      } catch (error) {
        if (!(error instanceof HyperlinkError)) throw error;
        throw new RichTextError(error.message, error.offset, error.hint);
      }
      const { href, tooltip } = link.link;
      if (link.empty || link.literal) append(source.slice(index, link.end));
      else {
        const label = link.label || href || '';
        const linkedStyle = { ...style, ...(href && { href, underline: true }), ...(tooltip !== undefined && { tooltip }) };
        if (/<(?:diagram:|math>|latex>|qrcode[:\s]|img[:\s]|(?:#[^$<>]+)?\$|(?:#[^&<>]+)?&|(?:#\w+)?:)/.test(label)) {
          // PlantUML Hyperlinks “Format definition” permits a text label.
          // Graphic runs inside it carry that link. Translate their local
          // offsets back to the full authored caption before replay.
          // https://plantuml.com/link
          const labelAt = index + 2 + source.slice(index + 2, link.end - 2).lastIndexOf(label);
          const visitor = context.fontReference;
          const labelContext = createRichTextContext(context.knownFont,
            visitor && ((name, at) => visitor(name, labelAt + at)));
          let parsed: RichText;
          try {
            parsed = parseRichText(label, labelContext);
          } catch (error) {
            if (!(error instanceof RichTextError)) throw error;
            throw new RichTextError(error.message, labelAt + error.offset, error.hint, error.unsupported);
          }
          for (const run of parsed.runs) {
            const runStyle = { ...linkedStyle, ...run.style };
            if (isGraphicRun(run)) runs.push({ ...run, style: runStyle, offset: labelAt + run.offset! });
            else append(run.text, runStyle);
          }
        } else append(label, linkedStyle);
      }
      marked ||= !link.empty;
      index = link.end;
      continue;
    }

    if (character === '<') {
      const end = source.indexOf('>', index + 1);
      if (end >= 0) {
        const body = source.slice(index + 1, end);
        const child = /^diagram:([A-Za-z_][A-Za-z0-9_-]*)$/.exec(body);
        if (child) {
          const id = child[1]!;
          runs.push({ text: `[diagram:${id}]`, style: { ...style }, diagram: { id }, offset: index });
          marked = true;
          index = end + 1;
          continue;
        }
        if (body === 'math' || body === 'latex') {
          try {
            const span = mathSpan(source, index)!;
            compileMath(span.reference);
            runs.push({ text: span.reference.source, style: { ...style }, math: span.reference, offset: index });
            marked = true;
            index = span.end;
            continue;
          } catch (error) {
            if (!(error instanceof MathError)) throw error;
            throw new RichTextError(error.message, index, error.hint, error.unsupported);
          }
        }
        if (/^qrcode(?=[:\s]|$)/i.test(body)) {
          let qrcode: QrCodeReference | undefined;
          try {
            qrcode = qrCodeReference(body);
            if (qrcode) qrCodeFootprint(qrcode);
          } catch (error) {
            if (!(error instanceof QrCodeError)) throw error;
            throw new RichTextError(error.message, index, error.hint, error.unsupported);
          }
          if (qrcode) {
            runs.push({ text: qrcode.source, style: { ...style }, qrcode, offset: index });
            marked = true;
          } else append(source.slice(index, end + 1));
          index = end + 1;
          continue;
        }
        const reference = /^U\+([0-9a-fA-F]{1,6})$/.exec(body);
        if (reference) {
          const code = Number.parseInt(reference[1]!, 16);
          if (isXmlCharacter(code)) {
            append(String.fromCodePoint(code));
            marked = true;
            index = end + 1;
            continue;
          }
        }
        if (body.startsWith('$') || /^#[^$]+\$/.test(body)) {
          // PlantUML Sprites, “Defining and using sprites”. The resource
          // name is a display object. Keep surrounding text in its own
          // runs so the measured sprite can remain an atomic glyph.
          // https://plantuml.com/sprite
          let sprite: SpriteReference | undefined;
          try {
            sprite = spriteReference(body, true);
          } catch (error) {
            if (!(error instanceof RangeError)) throw error;
            throw new RichTextError(error.message, index,
              'Use a finite nonnegative SVG scale, positive bitmap scale and a CSS/RGB sprite color.', false);
          }
          if (sprite) {
            runs.push({ text: '', style: { ...style }, sprite, offset: index });
            marked = true;
          } else append(source.slice(index, end + 1));
          index = end + 1;
          continue;
        }
        if (body.startsWith('&') || /^#[^&]+&/.test(body)) {
          let icon: IconReference | undefined;
          try {
            icon = iconReference(body);
          } catch (error) {
            if (!(error instanceof RangeError)) throw error;
            throw new RichTextError(error.message, index, 'Use a finite nonnegative icon scale and a CSS/RGB color.', false);
          }
          if (icon) {
            runs.push({ text: '', style: { ...style }, icon, offset: index });
            marked = true;
          } else append(source.slice(index, end + 1));
          index = end + 1;
          continue;
        }
        if (/^img[:\s]/.test(body)) {
          // PlantUML Creole “Legacy HTML” describes img: tags. Keep
          // the authored source key in its own run with its position.
          // https://plantuml.com/creole
          let image: ImageReference | undefined;
          try {
            image = imageReference(body);
          } catch (error) {
            if (!(error instanceof InlineImageError)) throw error;
            throw new RichTextError(error.message, index, 'Use <img:SOURCE{scale=0.5}> with finite positive scale.', false);
          }
          if (image) {
            runs.push({ text: '', style: { ...style }, image, offset: index });
            marked = true;
          } else append(source.slice(index, end + 1));
          index = end + 1;
          continue;
        }
        if (body.startsWith(':') || (body.startsWith('#') && body.endsWith(':'))) {
          const emoji = emojiReference(body);
          if (emoji) {
            const text = emojiCode(emoji.name) ? '' : `¿${emoji.name}?`;
            runs.push({ text, style: { ...style }, emoji, offset: index });
            marked = true;
          } else append(source.slice(index, end + 1));
          index = end + 1;
          continue;
        }
        const tag = body.startsWith('/') ? undefined : legacyStyle(body, index, context.knownFont);
        if (tag) {
          if (tag.name === 'font' && tag.style.font) context.fontReference?.(tag.style.font, index);
          open(tag.name, tag.style);
          index = end + 1;
          continue;
        }
        if (body.startsWith('/') && close(tagName(body.slice(1)))) {
          index = end + 1;
          continue;
        }
        // An unknown outer <...> can enclose a valid display span.
        if (!body.includes('<') && !markers.some(marker => body.includes(marker))) {
          append(source.slice(index, end + 1));
          index = end + 1;
          continue;
        }
      }
    }

    if (character === '&') {
      decimals.lastIndex = index;
      const entity = decimals.exec(source);
      if (entity && isXmlCharacter(Number(entity[1]))) {
        append(String.fromCodePoint(Number(entity[1])));
        marked = true;
        index = decimals.lastIndex;
        continue;
      }
    }

    const marker = emphasis[pair];
    if (marker) {
      if (close(pair)) {
        index += 2;
        continue;
      }
      // Paired Creole emphasis opens only when the closing pair is on
      // this line. Legacy tags may carry a style through a newline.
      if (hasClosingPair(source, pair, index + 2)) {
        // PlantUML Creole, “Emphasized text”. The double-quote span has
        // its own default face. Explicit font tags keep their named face.
        // https://plantuml.com/creole
        open(pair, marker === 'font' ? { font: context.monospacedFont ?? 'mono' } : { [marker]: true });
        index += 2;
        continue;
      }
    }
    append(character);
    index++;
  }
  context.style = style;
  return { runs, marked };
}

export function richPlainText(source: string): string {
  return parseRichText(source).runs.map(run => run.text).join('');
}


/** Retain literal ink when a measured row passes through display parsing again. */
export function escapeRichLiteral(value: string): string {
  return value.replace(/[&~#*=|_/"<>\[\]-]/g, c => '&#' + c.charCodeAt(0) + ';');
}

/** A measured row is passed back through the same display scanner at paint
 * time. Escape literal markers so a cut or decoded entity cannot open a
 * fresh formatting span at the beginning of a continuation. */
export function serializeRichRuns(runs: readonly RichRun[]): string {
  return runs.map(({ text, style, sprite, image, icon, emoji, qrcode, math, diagram }) => {
    const tags: [string, string][] = [];
    const add = (tag: string, argument?: string) => tags.push([argument === undefined ? '<' + tag + '>' : '<' + tag + ':' + argument + '>',
      '</' + tag + '>']);
    if ([style.bold, style.italic, style.underline, style.strike, style.wave].includes(false)) add('plain');
    if (style.bold) add('b');
    if (style.italic) add('i');
    if (style.underline) add('u', style.underlineColor);
    if (style.strike) add('s', style.strikeColor);
    if (style.wave) add('w', style.waveColor);
    if (style.color) add('color', style.color);
    if (style.background) add('back', style.background);
    if (style.size !== undefined) add('size', String(style.size));
    if (style.script) add(style.script);
    if (style.font) {
      const name = style.font.replace(/[&"<>]/g, c => '&#' + c.charCodeAt(0) + ';');
      tags.push([`<font name="${name}">`, '</font>']);
    }
    let glyph: string | undefined;
    if (diagram) glyph = `<diagram:${diagram.id}>`;
    else if (math) {
      const tag = math.syntax === 'latex' ? 'latex' : 'math';
      glyph = `<${tag}>${math.source}</${tag}>`;
    } else if (qrcode) {
      // An all-space payload is valid in the default envelope. A
      // modifier would move the last byte back into leading whitespace.
      const scale = /^[ \t]+$/.test(qrcode.source) ? '' : `{scale=${qrcode.scale}}`;
      glyph = `<qrcode:${qrcode.source}${scale}>`;
    }
    else if (sprite) glyph = `<$${sprite.name}{scale=${sprite.scale}${sprite.color ? ',color=' + sprite.color : ''}}>`;
    else if (icon) glyph = `<&${icon.name}{scale=${icon.scale}${icon.color ? ',color=' + icon.color : ''}}>`;
    else if (emoji) {
      const tint = emoji.grayscale ? '#0' : emoji.color ?? (emoji.invalidColor ? '#' + emoji.invalidColor : '');
      glyph = `<${tint}:${emoji.name}:>`;
    }
    else if (image) {
      const source = /\s/.test(image.source) ? `"${image.source}"` : image.source;
      glyph = `<img:${source}{scale=${image.scale}}>`;
    }
    let body = glyph ?? escapeRichLiteral(text);
    if (style.href || style.tooltip !== undefined) {
      const href = style.href ?? '';
      const target = /[\s{]/.test(href) ? '"' + href + '"' : href;
      const tooltip = style.tooltip === undefined ? '' : '{' + style.tooltip.replace(/\n/g, '\\n') + '}';
      body = '[[' + target + tooltip + ' ' + (glyph ?? text) + ']]';
    }
    const opening = tags.map(([tag]) => tag).join('');
    const closing = tags.reverse().map(([, tag]) => tag).join('');
    return opening + body + closing;
  }).join('');
}
