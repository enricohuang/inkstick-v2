import { rememberAuthoring } from './authoring-context.js';
import { splitStructuralPages } from './text-source-pages.js';
import { z } from 'zod';
import { compileText, compileTextBody, maxTextLength, sourceLines, sourceLocation, type SourceMap, type TextDiagramInput } from './text.js';
import { extractSourceEnvelopes, locateSourceEnvelope } from './source-wrappers.js';
import { validateModel } from './validate.js';
import { DiagramError, withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import {
  DocumentEntrySchema, DocumentSetSchema, type DiagramInput, type DocumentEntry,
  type DocumentEntryInput, type DocumentSetInput, type DocumentSet,
} from './model.js';

const documentEnvelope = DocumentEntrySchema.extend({ diagram: z.unknown() });
const setEnvelope = DocumentSetSchema.extend({ documents: z.array(documentEnvelope).min(1).max(1000) });

export interface DocumentSetTextOptions {
  readonly sourceName?: string;
}
export interface DocumentSetTextInput {
  version: 1;
  type: 'document-set';
  documents: (Omit<DocumentEntryInput, 'diagram'> & { diagram: TextDiagramInput })[];
}
export type DocumentSetCompilation =
  | { ok: true; input: DocumentSetTextInput; sourceMap: SourceMap; diagnostics: Diagnostic[];
      source: string; sources: Record<string, string> }
  | { ok: false; sourceMap: SourceMap; diagnostics: Diagnostic[] };

export interface DocumentSetValidation {
  ok: boolean;
  documentSet?: DocumentSet;
  diagnostics: Diagnostic[];
}

export function isDocumentSetInput(input: unknown): boolean {
  if (typeof input === 'string') {
    if (input.length > maxTextLength) return false;
    const { documents } = extractSourceEnvelopes(input);
    return documents.length > 1 || documents.some(row => row.sourceId !== undefined || row.outputName !== undefined || splitStructuralPages(row.source) !== undefined);
  }
  return input instanceof DocumentSetBuilder || (
    input !== null && typeof input === 'object' && 'type' in input && input.type === 'document-set'
  );
}

export function compileDocumentSet(source: string, options: DocumentSetTextOptions = {}): DocumentSetCompilation {
  const sourceMap: SourceMap = {};
  if (source.length > maxTextLength) return { ok: false, sourceMap, diagnostics: compileText(source).diagnostics };
  const { documents, diagnostics } = extractSourceEnvelopes(source, options.sourceName);
  if (diagnostics.some(row => row.severity === 'error')) return { ok: false, sourceMap, diagnostics };
  const lines = sourceLines(source);
  const entries: DocumentSetTextInput['documents'] = [];
  const readerSources: { input: string; offset: number }[] = [];

  let index = 0;
  for (const [envelopeIndex, document] of documents.entries()) {
    const split = splitStructuralPages(document.source);
    if (split && 'error' in split) {
      const located = locateSourceEnvelope({ ok: false, diagnostics: [split.error] }, document, lines);
      diagnostics.push(...located.diagnostics.map(row => ({ ...row, path: `documents.${index}.diagram` })));
      index++;
      continue;
    }
    const pages = split?.pages ?? [{ source: document.source, family: undefined, start: undefined }];
    for (const [pageIndex, page] of pages.entries()) {
      const id = 'document-' + (index + 1);
      const prefix = 'documents.' + index++;
      const planned = { ...document, ...(page.start && { start: {
        ...document.start, line: page.start.line + document.lineOffset, column: page.start.column,
      } }) };
      const compiled = compileTextBody(page.source, page.family);
      const located = locateSourceEnvelope(compiled, planned, lines);
      const path = (value: string) => prefix + '.diagram' + (value === '$' ? '' : '.' + value);
      for (const row of located.diagnostics) diagnostics.push({ ...row, path: path(row.path) });
      sourceMap[prefix] = planned.start;
      sourceMap[prefix + '.id'] = document.start;
      if (document.sourceIdLocation) sourceMap[prefix + '.sourceId'] = document.sourceIdLocation;
      if (document.outputNameLocation) sourceMap[prefix + '.outputName'] = document.outputNameLocation;
      if (!compiled.ok) continue;
      for (const [local, physical] of Object.entries(located.sourceMap)) sourceMap[path(local)] = physical;
      const sourcePage = split ? { group: 'source-' + (envelopeIndex + 1), number: pageIndex + 1, count: pages.length } : undefined;
      if (sourcePage) sourceMap[prefix + '.sourcePage'] = planned.start;
      readerSources.push({ input: page.source, offset: document.lineOffset });
      entries.push({
        id, diagram: compiled.input,
        ...(document.sourceId === undefined ? {} : { sourceId: document.sourceId }),
        ...(document.outputName === undefined ? {} : { outputName: document.outputName }),
        ...(sourcePage && { sourcePage }),
      });
    }
  }
  if (entries.length > 1000) diagnostics.push(withSourceContext({
    severity: 'error', code: 'text-unsupported', path: 'documents.1000', location: sourceMap['documents.1000'],
    message: 'This source exceeds the 1000-document collection budget.', hint: 'Split it into smaller document sets.',
  }, lines));
  if (diagnostics.some(row => row.severity === 'error')) return { ok: false, sourceMap, diagnostics };
  for (const [index, entry] of entries.entries()) {
    const { id, sourceId, outputName, sourcePage } = entry;
    const reader = readerSources[index]!;
    rememberAuthoring(entry.diagram, source, reader.input, reader.offset, lines.length, {
      id, number: index + 1, count: entries.length,
      ...(sourceId !== undefined && { sourceId }), ...(outputName !== undefined && { outputName }),
      ...(sourcePage && { sourcePage }),
    });
  }
  return {
    ok: true, input: { version: 1, type: 'document-set', documents: entries },
    source, sources: { [options.sourceName ?? '<input>']: source }, sourceMap, diagnostics,
  };
}

export function validateDocumentSet(input: unknown, options: DocumentSetTextOptions = {}): DocumentSetValidation {
  const compiled = typeof input === 'string' ? compileDocumentSet(input, options) : undefined;
  if (compiled?.ok === false) return { ok: false, diagnostics: compiled.diagnostics };
  const value = compiled?.input ?? (input instanceof DocumentSetBuilder ? input.build() : input);
  const set = isDocumentSetInput(value);
  const candidate = set
    ? value
    : { type: 'document-set', documents: [{ id: 'document-1', diagram: value }] };
  const envelope = setEnvelope.safeParse(candidate);
  if (!envelope.success) return {
    ok: false,
    diagnostics: envelope.error.issues.map(issue => ({
      severity: 'error', code: 'schema', path: issue.path.map(String).join('.') || '$',
      message: issue.message,
      hint: 'Use a version-1 document-set with unique document IDs; shorten wrapper names or identifiers to at most 8000 characters.',
    })),
  };

  const definitions = envelope.data.documents;
  const diagnostics: Diagnostic[] = [...(compiled?.diagnostics ?? [])];
  const seen = new Set<string>();
  const documents: DocumentEntry[] = [];
  const pageGroups = new Map<string, { entry: DocumentEntry; index: number }[]>();

  for (const [index, definition] of definitions.entries()) {
    const at = 'documents.' + index;
    if (seen.has(definition.id)) diagnostics.push({
      severity: 'error', code: 'duplicate-document-id', path: at + '.id',
      message: `Document ID "${definition.id}" is already used.`,
      hint: 'Give each document a unique ID; UML element IDs remain local to their diagram.',
    });
    seen.add(definition.id);
    const checked = validateModel(definition.diagram);
    for (const diagnostic of checked.diagnostics) diagnostics.push({
      ...diagnostic,
      path: at + '.diagram' + (diagnostic.path === '$' ? '' : '.' + diagnostic.path),
    });
    if (!checked.ok || !checked.diagram) continue;
    const entry = { ...definition, diagram: checked.diagram };
    documents.push(entry);
    if (entry.sourcePage) {
      const name = entry.sourcePage.group;
      const members = pageGroups.get(name) ?? [];
      pageGroups.set(name, members);
      members.push({ entry, index });
    }
  }

  if (!diagnostics.some(row => row.severity === 'error')) {
    // The group describes one source document, so its pages share output
    // identity and appear together in their original source order.
    for (const [group, members] of pageGroups) {
      const first = members[0]!;
      for (const [offset, { entry, index }] of members.entries()) {
        const page = entry.sourcePage!;
        if (page.count !== members.length || page.number !== offset + 1 || index !== first.index + offset ||
          entry.sourceId !== first.entry.sourceId || entry.outputName !== first.entry.outputName) diagnostics.push({
          severity: 'error', code: 'source-page-group', path: `documents.${index}.sourcePage`,
          message: `Source-page group "${group}" must be complete, ordered and contiguous.`,
          hint: 'Use numbers 1 through count with matching sourceId/outputName on every page; use a distinct group for each envelope.',
        });
      }
    }
  }

  const lines = compiled ? sourceLines(compiled.source) : undefined;
  const located = compiled && lines ? diagnostics.map(row => withSourceContext({
    ...row, location: row.location ?? sourceLocation(compiled.sourceMap, row.path),
  }, lines)) : diagnostics;
  const ok = !located.some(row => row.severity === 'error');
  return ok ? { ok, diagnostics: located, documentSet: { ...envelope.data, documents } } : { ok, diagnostics: located };
}

export function parseDocumentSet(input: unknown, options: DocumentSetTextOptions = {}): DocumentSet {
  const result = validateDocumentSet(input, options);
  if (!result.ok || !result.documentSet) throw new DiagramError(result.diagnostics);
  return result.documentSet;
}

export class DocumentSetBuilder {
  private readonly data: DocumentSetInput;

  constructor(options: Pick<DocumentSetInput, 'name'> = {}) {
    this.data = { type: 'document-set', version: 1, ...options, documents: [] };
  }

  document(
    id: string,
    diagram: DiagramInput | { build: () => DiagramInput },
    options: Omit<DocumentEntryInput, 'id' | 'diagram'> = {},
  ): this {
    this.data.documents.push({ id, ...options, diagram: 'build' in diagram ? diagram.build() : diagram });
    return this;
  }

  build(): DocumentSet {
    return DocumentSetSchema.parse(this.data);
  }
}

export function documentSet(options: Pick<DocumentSetInput, 'name'> = {}): DocumentSetBuilder {
  return new DocumentSetBuilder(options);
}
