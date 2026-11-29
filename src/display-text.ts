import type { Diagram, TextFormat } from './model.js';
import { sourceSpanLocation, type Diagnostic } from './diagnostics.js';
import { parseRichDocument, hasRichBlock } from './rich-blocks.js';
import { createRichTextContext, parseRichText, RichTextError, type RichTextContext } from './rich-text.js';
import { fontReferences } from './fonts.js';
import type { SourceMap } from './text-source.js';

interface Caption { text: string; path: string; format?: TextFormat }

const scalarCaptions = new Set([
  'label', 'title', 'text', 'templateCaption', 'name', 'key', 'value', 'display',
  'stereotype', 'guard', 'trigger', 'effect', 'sequence', 'sourceRole', 'targetRole',
  'sourceQualifierLabel', 'targetQualifierLabel', 'sourceMultiplicity', 'targetMultiplicity',
  'secondaryLabel', 'unit',
]);
const captionLists = new Set(['attributes', 'operations', 'body', 'constraints', 'parameters', 'templateParameters', 'stereotypes', 'states']);
const semanticFields = new Set([
  'id', 'qualifiedName', 'parent', 'from', 'to', 'fromEntry', 'toEntry', 'of', 'edge', 'over', 'type',
  'theme', 'umlVersion', 'textFormat', 'layout', 'style', 'swimlane', 'partitionGroup', 'partitionGroups',
  'description', 'implementationBinding', 'exportOptions', 'fonts', 'fontAliases',
]);

function* captions(value: unknown, path = '', key = '', format?: TextFormat): Generator<Caption> {
  if (typeof value === 'string') {
    const associationEnd = /\.(?:source|target)EndLabels\.(?:primary|secondary)$/.test(path);
    const timingCaption = /(?:^|\.)tracks\.\d+\.stateLabels\./.test(path);
    const participantHeader = key === 'header' && /(?:^|\.)participants\.\d+\.header$/.test(path);
    const memberType = key === 'type' && /\.(?:attributes|operations|sourceQualifiers|targetQualifiers)\./.test(path);
    if (associationEnd || timingCaption || participantHeader || memberType || scalarCaptions.has(key) || captionLists.has(key) ||
        (key === 'format' && path.startsWith('events.'))) yield { text: value, path, format };
    return;
  }
  if (Array.isArray(value)) {
    for (const [index, child] of value.entries()) yield* captions(child, `${path}.${index}`, key, format);
    return;
  }
  if (!value || typeof value !== 'object') return;

  if ('textFormat' in value && (value.textFormat === 'plain' || value.textFormat === 'creole')) format = value.textFormat;
  for (const [field, child] of Object.entries(value)) {
    const nested = path ? `${path}.${field}` : field;
    if (field === 'type' && /\.(?:attributes|operations|sourceQualifiers|targetQualifiers)\.[0-9]+$/.test(path)) {
      yield* captions(child, nested, field, format);
      continue;
    }
    if (semanticFields.has(field)) continue;
    if (field === 'templateParameters' && 'templateCaption' in value && typeof value.templateCaption === 'string') continue;
    yield* captions(child, nested, field, format);
  }
}

/** Compact source chooses Creole from display spans only. Canonical JSON
 * retains its explicit format independently of any markup in identities. */
export function selectsCreole(input: unknown): boolean {
  for (const caption of captions(input)) {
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
  if (inline) {
    parseRichText(text, createRichTextContext(knownFont, fontReference));
    return [];
  }
  return parseRichDocument(text, knownFont, fontReference).warnings ?? [];
}

export function displayFontOccurrences(input: unknown, knownFont?: RichTextContext['knownFont']) {
  const references: { name: string; path: string; textLocation: ReturnType<typeof captionLocation> }[] = [];
  for (const { text, path, format } of captions(input)) {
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
  for (const { text, path, format } of captions(diagram)) {
    if (format !== 'creole') continue;
    const inline = path.endsWith('.format');
    const payload = inline ? text : text.replace(/\r\n?/g, '\n');
    const at = (offset: number) => captionLocation(payload, offset);
    try {
      for (const { offset, message, hint } of readCaption(payload, inline, knownFont, checkFont)) {
        result.push({ severity: 'warning', code: 'rich-table-color-fallback', path, message, hint, textLocation: at(offset) });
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

export function locateDisplayDiagnostic(diagnostic: Diagnostic, sourceMap: SourceMap): Diagnostic {
  const detail = diagnostic.textLocation;
  if (!detail) return diagnostic;
  const from = sourceMap[`${diagnostic.path}.$display.${detail.line - 1}`] ??
    (detail.line === 1 ? sourceMap[diagnostic.path] : undefined);
  const { displayColumns, displayOrigins, ...position } = from ?? {};
  const code = diagnostic.code === 'rich-text-syntax' ? 'text-syntax' :
    diagnostic.code === 'rich-text-unsupported' ? 'text-unsupported' : diagnostic.code;
  return { ...diagnostic, code, ...(from && {
    location: sourceSpanLocation(displayOrigins, detail.column - 1) ?? {
      ...position, line: from.line, column: displayColumns?.[detail.column - 1] ?? from.column + detail.column - 1,
    },
  }) };
}
