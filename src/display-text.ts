import type { Diagram, TextFormat } from './model.js';
import { sourceSpanLocation, type Diagnostic } from './diagnostics.js';
import { parseRichDocument, hasRichBlock, type RichDocument } from './rich-blocks.js';
import { createRichTextContext, parseRichText, RichTextError, type RichRun, type RichText, type RichTextContext } from './rich-text.js';
import { fontReferences } from './fonts.js';
import { spriteFootprint } from './sprites.js';
import { imageFootprint, InlineImageError, type ImageReference } from './images.js';
import { getOpenIconic, iconFootprint } from './open-iconic.js';
import { emojiCode, emojiFootprint } from './emoji.js';
import { MathError, mathFootprint } from './math.js';
import type { SourceMap } from './text-source.js';

interface Caption { text: string; path: string; keys: readonly string[]; format?: TextFormat }

export interface ImageUse {
  path: string;
  reference: ImageReference;
  textLocation: { line: number; column: number };
  offset: number;
  length: number;
}

const scalarCaptions = new Set([
  'label', 'outgoingLabel', 'header', 'title', 'text', 'templateCaption', 'name', 'key', 'value', 'display',
  'stereotype', 'guard', 'trigger', 'effect', 'sequence', 'sourceRole', 'targetRole',
  'sourceQualifierLabel', 'targetQualifierLabel', 'sourceMultiplicity', 'targetMultiplicity',
  'secondaryLabel', 'unit',
]);
const captionLists = new Set(['attributes', 'operations', 'body', 'constraints', 'parameters', 'templateParameters', 'stereotypes', 'states']);
const semanticFields = new Set([
  'id', 'qualifiedName', 'parent', 'from', 'to', 'fromEntry', 'toEntry', 'of', 'edge', 'over', 'type',
  'theme', 'umlVersion', 'textFormat', 'layout', 'style', 'swimlane', 'partitionGroup', 'partitionGroups',
  'description', 'implementationBinding', 'exportOptions', 'fonts', 'fontAliases', 'sprites', 'images', 'subdiagrams', 'tags',
]);

const compartmentRow = (keys: readonly string[]) => keys.at(-2) === 'rows' && keys.at(-4) === 'memberCompartments';
const memberTypeAt = (keys: readonly string[]) =>
  /^(?:attributes|operations|sourceQualifiers|targetQualifiers)$/.test(keys.at(-2) ?? '') ||
  keys.at(-1) === 'member' && compartmentRow(keys.slice(0, -1));

export function* diagramDisplayCaptions(value: unknown, keys: readonly string[] = [], key = '', format?: TextFormat): Generator<Caption> {
  if (typeof value === 'string') {
    const path = keys.join('.');
    const associationEnd = /\.(?:source|target)EndLabels\.(?:primary|secondary)$/.test(path);
    const timingCaption = path.includes('.stateLabels.');
    const sectionRow = key === 'rows' && path.includes('.descriptionSections.');
    const memberCaption = key === 'type' && memberTypeAt(keys.slice(0, -1));
    if (associationEnd || timingCaption || sectionRow || memberCaption || scalarCaptions.has(key) || captionLists.has(key) ||
        (key === 'format' && path.startsWith('events.'))) yield { text: value, path, keys, format };
    return;
  }
  if (Array.isArray(value)) {
    for (const [index, child] of value.entries()) yield* diagramDisplayCaptions(child, [...keys, String(index)], key, format);
    return;
  }
  if (!value || typeof value !== 'object') return;

  if ('textFormat' in value && (value.textFormat === 'plain' || value.textFormat === 'creole')) format = value.textFormat;
  for (const [field, child] of Object.entries(value)) {
    const memberType = field === 'type' && memberTypeAt(keys);
    if (semanticFields.has(field) && !memberType && key !== 'stateLabels') continue;
    if (field === 'templateParameters' && 'templateCaption' in value && typeof value.templateCaption === 'string') continue;
    const nested = [...keys, field];
    if (field === 'states' && Array.isArray(child) && 'stateLabels' in value && value.stateLabels && typeof value.stateLabels === 'object') {
      for (const [index, state] of child.entries()) {
        if (typeof state !== 'string' || !Object.hasOwn(value.stateLabels, state))
          yield* diagramDisplayCaptions(state, [...nested, String(index)], field, format);
      }
    } else yield* diagramDisplayCaptions(child, nested, field, format);
  }
}

/** Compact source chooses Creole from display spans only. Canonical JSON
 * retains its explicit format independently of any markup in identities. */
export function selectsCreole(input: unknown): boolean {
  for (const caption of diagramDisplayCaptions(input)) {
    if (caption.format === 'plain') continue;
    try {
      const blockScope = !caption.path.endsWith('.guard') && !caption.path.endsWith('.format');
      if ((blockScope && hasRichBlock(caption.text)) || parseRichText(caption.text).marked) return true;
    } catch (error) {
      if (error instanceof RichTextError) return true;
      throw error;
    }
  }
  return false;
}

const captionLocation = (text: string, offset: number) => {
  const before = text.slice(0, offset).split(/\r\n|\r|\n/);
  return { line: before.length, column: before.at(-1)!.length + 1 };
};

function readCaption(text: string, inline: boolean, knownFont?: RichTextContext['knownFont'],
  fontReference?: RichTextContext['fontReference']) {
  return inline ? parseRichText(text, createRichTextContext(knownFont, fontReference))
    : parseRichDocument(text, knownFont, fontReference);
}

function* captionRuns(caption: RichText | RichDocument): Generator<RichRun> {
  if ('runs' in caption) yield* caption.runs;
  else for (const block of caption.blocks) {
    if ('runs' in block) yield* block.runs;
    else if ('items' in block) for (const item of block.items) yield* item.runs;
    else if ('rows' in block) for (const row of block.rows) {
      for (const cell of row.cells) yield* cell.runs;
    }
  }
}

/** Report offsets in the LF-normalized caption so users can address the
 * same span through tables, links and block indentation. The parsed
 * Creole document preserves escapes and treats fenced code as literal.
 * PlantUML Creole, "Escape character" and "Code", https://plantuml.com/creole */
export function diagramImageUses(input: unknown, options: { richOnly?: boolean } = {}): ImageUse[] {
  const uses: ImageUse[] = [];
  for (const { text, path, format } of diagramDisplayCaptions(input)) {
    if (options.richOnly && format !== 'creole') continue;
    const normalized = text.replace(/\r\n?/g, '\n');
    try {
      for (const { image, offset } of captionRuns(parseRichDocument(normalized))) {
        if (!image || offset === undefined) continue;
        uses.push({
          path, reference: image, textLocation: captionLocation(normalized, offset), offset,
          length: normalized.indexOf('>', offset) - offset + 1,
        });
      }
    } catch (error) {
      if (!(error instanceof RichTextError)) throw error;
    }
  }
  return uses;
}

/** Derived credit follows the visible artwork in parsed caption spans.
 * Literal source fields and code fences carry their own characters. */
export function diagramUsesEmoji(diagram: Diagram): boolean {
  const names = fontReferences(diagram.fonts, diagram.fontAliases);
  const knownFont = (name: string) => names.has(name.toLowerCase());
  for (const { text, path, format } of diagramDisplayCaptions(diagram)) {
    if (format !== 'creole' || !/<(?:#\w+)?:/.test(text)) continue;
    for (const { emoji } of captionRuns(readCaption(text, path.endsWith('.format'), knownFont))) {
      if (emoji && emojiCode(emoji.name)) return true;
    }
  }
  return false;
}

function captionImageDiagnostic(diagram: Diagram, path: string, reference: NonNullable<RichRun['image']>,
  textLocation: ReturnType<typeof captionLocation>): Diagnostic | undefined {
  const image = diagram.images && Object.hasOwn(diagram.images, reference.source) ? diagram.images[reference.source] : undefined;
  if (!image) return { severity: 'warning', code: 'rich-image-missing', path, textLocation,
    message: `Image "${reference.source}" is not available; a Cannot decode caption is displayed.`,
    hint: 'Supply canonical images keyed by source, an authoring image resolver, or use the CLI local/HTTP(S) image loader.' };
  try { imageFootprint(image, reference); }
  catch (error) {
    if (!(error instanceof InlineImageError)) throw error;
    return { severity: 'error', code: 'rich-text-unsupported', path, textLocation, message: error.message,
      hint: 'Use a positive scale that produces dimensions between 1 and 8192 logical pixels per side.' };
  }
}

export function displayFontOccurrences(input: unknown, knownFont?: RichTextContext['knownFont']) {
  const references: { name: string; path: string; textLocation: ReturnType<typeof captionLocation> }[] = [];
  for (const { text, path, format } of diagramDisplayCaptions(input)) {
    if (format !== 'creole') continue;
    const inline = path.endsWith('.format');
    const value = inline ? text : text.replace(/\r\n?/g, '\n');
    try {
      readCaption(value, inline, knownFont, (name, offset) => {
        references.push({ name, path, textLocation: captionLocation(value, offset) });
      });
    } catch (error) {
      // Canonical validation reports malformed caption syntax with the
      // same source mapping. The earlier valid font references survive.
      if (!(error instanceof RichTextError)) throw error;
    }
  }
  return references;
}

export function richDisplayDiagnostics(diagram: Diagram): Diagnostic[] {
  if (diagram.textFormat === 'plain' && ![diagram.header, diagram.footer, diagram.caption, diagram.legend, ...(diagram.notices ?? [])]
    .some(block => block?.textFormat === 'creole')) return [];
  const result: Diagnostic[] = [];
  const names = fontReferences(diagram.fonts, diagram.fontAliases);
  const knownFont = (name: string) => names.has(name.toLowerCase());
  const checkFont = (name: string, offset: number) => {
    if (name !== 'diagram' && name !== 'mono' && !knownFont(name)) {
      throw new RichTextError(`Font family "${name}" is not registered.`, offset,
        'Supply a captured family or a portable alias for the requested font.');
    }
  };
  for (const { text, path, format } of diagramDisplayCaptions(diagram)) {
    if (format !== 'creole') continue;
    const inline = path.endsWith('.format');
    const payload = inline ? text : text.replace(/\r\n?/g, '\n');
    const at = (offset: number) => captionLocation(payload, offset);
    try {
      const caption = readCaption(payload, inline, knownFont, checkFont);
      for (const { offset, message, hint } of ('warnings' in caption ? caption.warnings ?? [] : [])) {
        result.push({ severity: 'warning', code: 'rich-table-color-fallback', path, message, hint, textLocation: at(offset) });
      }
      // PlantUML Sprites “Defining and using sprites” resolves names
      // against the complete diagram. An unresolved reference contributes
      // empty ink. Report its display span while preserving the caption.
      // https://plantuml.com/sprite
      for (const run of captionRuns(caption)) {
        if (run.diagram) {
          const { id } = run.diagram;
          if (!Object.hasOwn(diagram.subdiagrams ?? {}, id)) {
            result.push({ severity: 'error', code: 'rich-diagram-missing', path, textLocation: at(run.offset!),
              message: `Subdiagram "${id}" is not declared.`,
              hint: 'Add its independent child model to canonical subdiagrams.' });
          }
          continue;
        }
        if (run.math) {
          try {
            mathFootprint(run.math, (run.style.size ?? 17) * (run.style.script ? .8 : 1));
          } catch (error) {
            if (!(error instanceof MathError)) throw error;
            result.push({ severity: 'error', code: error.unsupported ? 'rich-text-unsupported' : 'rich-text-syntax',
              path, message: error.message, hint: error.hint, textLocation: at(run.offset!) });
          }
          continue;
        }
        if (run.emoji) {
          const { name, invalidColor } = run.emoji;
          const textLocation = at(run.offset!);
          if (!emojiCode(name)) {
            result.push({ severity: 'warning', code: 'rich-emoji-missing', path, textLocation,
              message: `Emoji "${name}" is not in the pinned catalog; its ¿name? placeholder is displayed.`,
              hint: 'Use a name or code from emojiNames, emojiCatalog or notation discovery.' });
          } else try {
            emojiFootprint(run.style.size ?? 17);
          } catch (error) {
            if (!(error instanceof RangeError)) throw error;
            result.push({ severity: 'error', code: 'rich-text-unsupported', path, textLocation, message: error.message,
              hint: 'Reduce emoji text size; the measured footprint limit is 8192 logical pixels per side.' });
          }
          if (invalidColor) result.push({ severity: 'warning', code: 'rich-emoji-color-noop', path, textLocation,
            message: `Emoji color "${invalidColor}" is unknown; the original artwork colors are retained.`,
            hint: 'Use #0 for grayscale, a CSS color name, or RGB hex. Native emoji tints ignore alpha.' });
          continue;
        }
        if (run.icon) {
          const textLocation = at(run.offset!);
          if (!getOpenIconic(run.icon.name)) {
            result.push({ severity: 'warning', code: 'rich-icon-missing', path, textLocation,
              message: `OpenIconic icon "${run.icon.name}" is not in the bundled catalog; the native-compatible display is empty.`,
              hint: 'Use an exact case-sensitive name from openIconicNames or notation discovery.' });
          } else try {
            iconFootprint(run.icon, run.style.size ?? 17);
          } catch (error) {
            if (!(error instanceof RangeError)) throw error;
            result.push({ severity: 'error', code: 'rich-text-unsupported', path, textLocation, message: error.message,
              hint: 'Reduce icon scale or text size; the measured footprint limit is 8192 logical pixels per side.' });
          }
          continue;
        }
        if (run.image) {
          const diagnostic = captionImageDiagnostic(diagram, path, run.image, at(run.offset!));
          if (diagnostic) result.push(diagnostic);
          continue;
        }
        const reference = run.sprite;
        if (!reference) continue;
        const textLocation = at(run.offset!);
        const sprite = diagram.sprites && Object.hasOwn(diagram.sprites, reference.name) ? diagram.sprites[reference.name] : undefined;
        if (!sprite) {
          result.push({ severity: 'warning', code: 'rich-sprite-missing', path, textLocation,
            message: `Sprite "${reference.name}" is not declared; the native-compatible display is empty.`,
            hint: 'Declare sprite $NAME before or after its use, or add the resource to canonical sprites. Names are case sensitive.' });
          continue;
        }
        try {
          spriteFootprint(sprite, reference, (run.style.size ?? 17) * (run.style.script ? .8 : 1));
        } catch (error) {
          if (!(error instanceof RangeError)) throw error;
          const bitmapZero = reference.scale === 0 && sprite.kind === 'bitmap';
          result.push({ severity: 'error', code: bitmapZero ? 'rich-text-syntax' : 'rich-text-unsupported', path, textLocation,
            message: error.message, hint: bitmapZero ? 'Use a positive scale for bitmap sprites.'
              : 'Reduce sprite scale or text size; inline media is limited to 8192 logical pixels per side.' });
        }
      }
    } catch (error) {
      if (!(error instanceof RichTextError)) throw error;
      result.push({
        severity: 'error', code: error.unsupported ? 'rich-text-unsupported' : 'rich-text-syntax',
        path, message: error.message, hint: error.hint, textLocation: at(error.offset),
      });
    }
  }
  return result;
}

export function locateDisplayColumn(from: SourceMap[string], column: number): SourceMap[string] {
  const { displayColumns, displayOrigins, ...position } = from;
  return sourceSpanLocation(displayOrigins, column - 1) ?? {
    ...position, column: displayColumns?.[column - 1] ?? from.column + column - 1,
  };
}

export function locateDisplayDiagnostic(diagnostic: Diagnostic, sourceMap: SourceMap): Diagnostic {
  const detail = diagnostic.textLocation;
  if (!detail) return diagnostic;
  const from = sourceMap[`${diagnostic.path}.$display.${detail.line - 1}`] ??
    (detail.line === 1 ? sourceMap[diagnostic.path] : undefined);
  const code = diagnostic.code === 'rich-text-syntax' ? 'text-syntax' :
    diagnostic.code === 'rich-text-unsupported' ? 'text-unsupported' : diagnostic.code;
  return { ...diagnostic, code, ...(from && { location: locateDisplayColumn(from, detail.column) }) };
}
