import { z } from 'zod';
import { compileText, maxTextLength, sourceLines, sourceLocation, type SourceMap, type TextDiagramInput } from './text.js';
import { extractSourceEnvelopes } from './source-wrappers.js';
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
    return documents.length > 1 || documents.some(row => row.sourceId !== undefined || row.outputName !== undefined);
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

  for (const [index, document] of documents.entries()) {
    const prefix = 'documents.' + index;
    const compiled = compileText(document.source);
    const position = (value: SourceLocation): SourceLocation => ({
      ...value,
      line: value.line + document.lineOffset,
      ...(options.sourceName === undefined ? {} : { file: options.sourceName }),
    });
    const path = (value: string) => prefix + '.diagram' + (value === '$' ? '' : '.' + value);
    for (const row of compiled.diagnostics) diagnostics.push(withSourceContext({
      ...row,
      path: path(row.path),
      ...(row.location ? { location: position(row.location) } : {}),
      ...(row.endLocation ? { endLocation: position(row.endLocation) } : {}),
    }, lines));
    sourceMap[prefix] = document.start;
    sourceMap[prefix + '.id'] = document.start;
    if (document.sourceIdLocation) sourceMap[prefix + '.sourceId'] = document.sourceIdLocation;
    if (document.outputNameLocation) sourceMap[prefix + '.outputName'] = document.outputNameLocation;
    if (!compiled.ok) continue;
    for (const [location, physical] of Object.entries(compiled.sourceMap))
      sourceMap[path(location)] = position(physical);
    entries.push({
      id: 'document-' + (index + 1), diagram: compiled.input,
      ...(document.sourceId === undefined ? {} : { sourceId: document.sourceId }),
      ...(document.outputName === undefined ? {} : { outputName: document.outputName }),
    });
  }
  if (diagnostics.some(row => row.severity === 'error')) return { ok: false, sourceMap, diagnostics };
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
