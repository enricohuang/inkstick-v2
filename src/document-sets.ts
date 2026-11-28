import { z } from 'zod';
import { validate } from './compile.js';
import { validateModel } from './validate.js';
import { DiagramError, type Diagnostic } from './diagnostics.js';
import {
  DocumentEntrySchema, DocumentSetSchema, type DiagramInput, type DocumentEntry,
  type DocumentEntryInput, type DocumentSetInput, type DocumentSet,
} from './model.js';

const documentEnvelope = DocumentEntrySchema.extend({ diagram: z.unknown() });
const setEnvelope = DocumentSetSchema.extend({ documents: z.array(documentEnvelope).min(1).max(1000) });

export interface DocumentSetValidation {
  ok: boolean;
  documentSet?: DocumentSet;
  diagnostics: Diagnostic[];
}

export function isDocumentSetInput(input: unknown): boolean {
  return input instanceof DocumentSetBuilder || (
    input !== null && typeof input === 'object' && 'type' in input && input.type === 'document-set'
  );
}

export function validateDocumentSet(input: unknown): DocumentSetValidation {
  const value = input instanceof DocumentSetBuilder ? input.build() : input;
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
  const diagnostics: Diagnostic[] = [];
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
    const checked = !set && typeof value === 'string' ? validate(definition.diagram) : validateModel(definition.diagram);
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

  const ok = !diagnostics.some(row => row.severity === 'error');
  return ok ? { ok, diagnostics, documentSet: { ...envelope.data, documents } } : { ok, diagnostics };
}

export function parseDocumentSet(input: unknown): DocumentSet {
  const result = validateDocumentSet(input);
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
