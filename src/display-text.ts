import type { Diagram, TextFormat } from './model.js';
import type { Diagnostic } from './diagnostics.js';
import { parseRichText, RichTextError } from './rich-text.js';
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
  'description', 'implementationBinding', 'exportOptions',
]);

function* captions(value: unknown, path = '', key = '', format?: TextFormat): Generator<Caption> {
  if (typeof value === 'string') {
    const associationEnd = /\.(?:source|target)EndLabels\.(?:primary|secondary)$/.test(path);
    const memberType = key === 'type' && /\.(?:attributes|operations|sourceQualifiers|targetQualifiers)\./.test(path);
    if (associationEnd || memberType || scalarCaptions.has(key) || captionLists.has(key) ||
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
      if (parseRichText(caption.text).marked) return true;
    } catch (error) {
      if (error instanceof RichTextError) return true;
      throw error;
    }
  }
  return false;
}

export function richDisplayDiagnostics(diagram: Diagram): Diagnostic[] {
  if (diagram.textFormat === 'plain' && diagram.header?.textFormat !== 'creole' && diagram.footer?.textFormat !== 'creole') return [];
  const result: Diagnostic[] = [];
  for (const { text, path, format } of captions(diagram)) {
    if (format !== 'creole') continue;
    try {
      parseRichText(text);
    } catch (error) {
      if (!(error instanceof RichTextError)) throw error;
      const before = text.slice(0, error.offset).split(/\r\n|\r|\n/);
      result.push({
        severity: 'error', code: error.unsupported ? 'rich-text-unsupported' : 'rich-text-syntax',
        path, message: error.message, hint: error.hint,
        textLocation: { line: before.length, column: before.at(-1)!.length + 1 },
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
  const code = diagnostic.code === 'rich-text-syntax' ? 'text-syntax' :
    diagnostic.code === 'rich-text-unsupported' ? 'text-unsupported' : diagnostic.code;
  return { ...diagnostic, code, ...(from && {
    location: { ...from, column: from.column + detail.column - 1 },
  }) };
}
