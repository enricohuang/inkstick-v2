import { captureDefinition, definitionReceipt } from './text-definition-receipt.js';
import { applySourceSvgOptions, readSourceSvgOptions } from './text-svg-options.js';
import { applySourceHandwrittenOptions } from './text-handwritten.js';
import { definitionKey, type SourceDefinition } from './preprocess/definitions.js';
import type { PhysicalLine } from './preprocess/source.js';
import type { IncludeSource } from './preprocess/types.js';
import { configuredSourceEnvelopes } from './text-configured-envelopes.js';
import { locateDisplayDiagnostic } from './display-text.js';
import { captureSourceFonts } from './text-fonts.js';
import { captureSourceImages, resolveDiagramImages, type AsyncAuthoringOptions } from './image-resources.js';
import { preprocessInSession, preprocessInSessionAsync, type AsyncPreprocessOptions, type PreprocessedSource, type PreprocessOptions, type PreprocessResult } from './preprocess/index.js';
import { LibrarySession } from './preprocess/library-session.js';
import { expandedLocation, locatePreprocessed, readerSource, rootPreprocessed, usesPreprocessor } from './text-preprocessing.js';
import { captureLayoutSource, captureSequencePlacementSources, rememberAuthoring, type FamilySource, type SequencePlacementSources } from './authoring-context.js';
import { splitStructuralPages } from './text-source-pages.js';
import type { TextPageBorderSettings } from './text-page-border.js';
import { z } from 'zod';
import { compileText, compileTextBody, maxTextLength, sourceConstructor, sourceLines, sourceLocation, type SourceMap, type TextDiagramInput } from './text.js';
import { scopedReaderText } from './text-source.js';
import { extractSourceEnvelopes, locateSourceEnvelope } from './source-wrappers.js';
import { validateModel } from './validate.js';
import { DiagramError, withSourceContext, type Diagnostic, type SourceLocation, type SourceLog } from './diagnostics.js';
import {
  DocumentEntrySchema, DocumentSetSchema, type DiagramInput, type DocumentEntry,
  type DocumentEntryInput, type DocumentSetInput, type DocumentSet,
} from './model.js';

const documentEnvelope = DocumentEntrySchema.extend({ diagram: z.unknown() });
const setEnvelope = DocumentSetSchema.extend({ documents: z.array(documentEnvelope).min(1).max(1000) });

export type DocumentSetTextOptions = PreprocessOptions;
export interface DocumentSetTextInput {
  version: 1;
  type: 'document-set';
  documents: (Omit<DocumentEntryInput, 'diagram'> & { diagram: TextDiagramInput })[];
}
export type DocumentSetCompilation =
  | { ok: true; input: DocumentSetTextInput; sourceMap: SourceMap; diagnostics: Diagnostic[];
      source: string; sources: Record<string, string>; preprocessed: PreprocessedSource[]; logs: SourceLog[] }
  | { ok: false; sourceMap: SourceMap; diagnostics: Diagnostic[]; logs?: SourceLog[] };

export interface DocumentSetValidation {
  ok: boolean;
  documentSet?: DocumentSet;
  diagnostics: Diagnostic[];
  logs?: SourceLog[];
}

export function isDocumentSetInput(input: unknown): boolean {
  if (typeof input === 'string') {
    if (input.length > maxTextLength) return false;
    const { documents } = extractSourceEnvelopes(input);
    return documents.length > 1 || documents.some(row => row.definitionHeader !== undefined || row.sourceId !== undefined || row.outputName !== undefined || splitStructuralPages(row.source) !== undefined);
  }
  return input instanceof DocumentSetBuilder || (
    input !== null && typeof input === 'object' && 'type' in input && input.type === 'document-set'
  );
}

function* compilePacket(
  source: string, options: AsyncPreprocessOptions, libraries: LibrarySession, asynchronousImages = false,
): Generator<{
  source: string; definitions: SourceDefinition[]; rows?: readonly PhysicalLine[]; configurations?: readonly IncludeSource[];
  prepareStyles: boolean;
}, DocumentSetCompilation, PreprocessResult> {
  const sourceMap: SourceMap = {};
  if (source.length > maxTextLength) return { ok: false, sourceMap, diagnostics: compileText(source).diagnostics };
  const { documents, diagnostics, configurations } = configuredSourceEnvelopes(source, options);
  if (diagnostics.some(row => row.severity === 'error')) return { ok: false, sourceMap, diagnostics };
  const lines = sourceLines(source);
  const entries: DocumentSetTextInput['documents'] = [];
  const readerSources: { input: string; offset: number; scopedRows: number; scope?: string; familySource?: FamilySource; layoutSource?: FamilySource; sequencePlacementSources?: SequencePlacementSources }[] = [];
  const expandedDocuments: PreprocessedSource[] = [];
  const logs: SourceLog[] = [];
  const sources = new Map<string, string>([[options.sourceName ?? '<input>', source]]);
  const explicit = options.include || options.library || options.catalog || options.definitions || options.configurations || options.includeBehavior || options.implicitSkin ||
    options.limits || options.variables || options.image || options.images || options.runtime !== undefined || asynchronousImages ? options : undefined;
  const definitions = new Map<string, SourceDefinition>();
  for (const definition of options.definitions ?? []) {
    const key = definitionKey(definition.id);
    if (!definitions.has(key)) definitions.set(key, definition);
  }

  let index = 0;
  for (const [envelopeIndex, document] of documents.entries()) {
    const outcome = document.definitionHeader !== undefined || usesPreprocessor(document.source, explicit)
      ? rootPreprocessed(yield {
        source: document.readerRows ? source : scopedReaderText(document.source, document.lineOffset, lines.length),
        rows: document.readerRows, definitions: [...definitions.values()], configurations,
        prepareStyles: document.definitionHeader === undefined,
      }, source, options.sourceName)
      : undefined;
    // Registration follows receipt execution. Even a duplicate receipt
    // executes, but the first declaration remains the import target.
    if (document.definition && outcome) {
      const key = definitionKey(document.definition.id);
      const expanded = outcome.ok ? outcome.value : outcome.partial;
      if (expanded && !definitions.has(key)) definitions.set(key, captureDefinition(document.definition, expanded, outcome.ok, options.sourceName));
    }
    if (outcome?.ok === false) {
      logs.push(...(outcome.logs ?? []));
      diagnostics.push(...outcome.diagnostics.map(row => ({ ...row, path: `documents.${index}.diagram` })));
      const prefix = 'documents.' + index;
      sourceMap[prefix] = document.start;
      sourceMap[prefix + '.id'] = document.start;
      if (document.sourceIdLocation) sourceMap[prefix + '.sourceId'] = document.sourceIdLocation;
      if (document.outputNameLocation) sourceMap[prefix + '.outputName'] = document.outputNameLocation;
      index++;
      continue;
    }
    const definition = document.definitionHeader !== undefined && outcome?.value
      ? definitionReceipt(document.definitionHeader, document.start, outcome.value) : undefined;
    const expanded = definition?.expanded ?? outcome?.value;
    if (expanded) {
      expandedDocuments.push(expanded);
      logs.push(...expanded.logs);
      for (const [name, text] of Object.entries(expanded.sources)) sources.set(name, text);
      if (!definition) diagnostics.push(...expanded.diagnostics.map(row => ({ ...row, path: `documents.${index}.diagram` })));
    }
    const svg = expanded && !definition ? readSourceSvgOptions(expanded) : undefined;
    const reader = definition?.reader ?? (expanded ? readerSource(expanded.source, options) : document.source);
    const split = definition ? undefined : splitStructuralPages(reader);
    if (split && 'error' in split) {
      const rejected = { ok: false as const, diagnostics: [split.error] };
      const located = expanded ? locatePreprocessed(rejected, expanded, source, options.sourceName)
        : locateSourceEnvelope(rejected, document, lines);
      diagnostics.push(...located.diagnostics.map(row => ({ ...row, path: `documents.${index}.diagram` })));
      index++;
      continue;
    }
    const pages = split?.pages ?? [{ source: reader, family: undefined, start: undefined }];
    // Structural newpage carries the latest global border declarations
    // within this envelope. Their reader coordinates still refer to the
    // full source rows, including any masked and preprocessed lines.
    const borderSettings: TextPageBorderSettings | undefined = split ? {} : undefined;
    for (const [pageIndex, page] of pages.entries()) {
      const id = 'document-' + (index + 1);
      const prefix = 'documents.' + index++;
      const planned = { ...document, ...(page.start && { start: {
        ...document.start, ...(expanded ? expandedLocation(page.start, expanded)
          : { line: page.start.line + document.lineOffset, column: page.start.column }),
      } }) };
      const compiled = captureSourceFonts(definition?.compilation ??
        compileTextBody(page.source, page.family, borderSettings, options.runtime, options.fonts, options.catalog), options.fonts);
      const located = definition && compiled.ok ? compiled : expanded ? locatePreprocessed(compiled, expanded, source, options.sourceName)
        : locateSourceEnvelope(compiled, planned, lines);
      const path = (value: string) => prefix + '.diagram' + (value === '$' ? '' : '.' + value);
      for (const row of located.diagnostics) diagnostics.push({ ...row, path: path(row.path) });
      sourceMap[prefix] = planned.start;
      sourceMap[prefix + '.id'] = document.start;
      if (document.sourceIdLocation) sourceMap[prefix + '.sourceId'] = document.sourceIdLocation;
      if (document.outputNameLocation) sourceMap[prefix + '.outputName'] = document.outputNameLocation;
      if (!compiled.ok) {
        if (compiled.sourceMap) for (const [local, physical] of Object.entries(located.sourceMap))
          sourceMap[path(local)] = physical;
        continue;
      }
      if (svg && 'diagnostic' in svg) {
        diagnostics.push({ ...svg.diagnostic, path: path(svg.diagnostic.path) });
        continue;
      }
      if (svg) applySourceSvgOptions(compiled.input, located.sourceMap, svg);
      if (expanded && !definition) for (const row of applySourceHandwrittenOptions(compiled.input, located.sourceMap, expanded))
        diagnostics.push({ ...row, path: path(row.path) });
      const captured = captureSourceImages({ ...compiled, sourceMap: located.sourceMap, diagnostics: [], preprocessed: expanded },
        source, { ...options, configurations }, libraries, asynchronousImages);
      for (const row of captured.diagnostics) diagnostics.push({ ...row, path: path(row.path) });
      for (const [local, physical] of Object.entries(located.sourceMap)) sourceMap[path(local)] = physical;
      if (!captured.ok) continue;
      // A later document consumer can reject a diagram family without
      // running the reader or invoking its includes a second time.
      const familyLocation = located.sourceMap.type ?? Object.entries(located.sourceMap)
        .find(([name]) => /^(?:nodes|participants|events|tracks)\.\d+(?:\.|$)/.test(name))?.[1] ?? located.sourceMap.$;
      const familyText = familyLocation?.file ? sources.get(familyLocation.file) : source;
      const familyLine = familyLocation && (familyText === source ? lines : sourceLines(familyText ?? ''))[familyLocation.line - 1];
      const sourcePage = split ? { group: 'source-' + (envelopeIndex + 1), number: pageIndex + 1, count: pages.length } : undefined;
      if (sourcePage) sourceMap[prefix + '.sourcePage'] = planned.start;
      readerSources.push({
        input: page.source, offset: expanded ? 0 : document.lineOffset,
        scopedRows: expanded ? sourceLines(page.source).length : lines.length, scope: document.scope,
        layoutSource: captureLayoutSource(located.sourceMap, lines, file => sources.get(file)),
        sequencePlacementSources: captureSequencePlacementSources(located.sourceMap, lines, file => sources.get(file)),
        ...(familyLocation && { familySource: { location: familyLocation, sourceLine: familyLine } }),
      });
      entries.push({
        id, diagram: captured.input,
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
  if (diagnostics.some(row => row.severity === 'error'))
    return { ok: false, sourceMap, diagnostics, ...(logs.length && { logs }) };
  for (const [index, entry] of entries.entries()) {
    const { id, sourceId, outputName, sourcePage } = entry;
    const reader = readerSources[index]!;
    rememberAuthoring(entry.diagram, source, reader.input, reader.offset, reader.scopedRows, {
      id, number: index + 1, count: entries.length,
      ...(sourceId !== undefined && { sourceId }), ...(outputName !== undefined && { outputName }),
      ...(sourcePage && { sourcePage }),
    }, reader.scope, reader.familySource, reader.layoutSource, reader.sequencePlacementSources);
  }
  return {
    ok: true, input: { version: 1, type: 'document-set', documents: entries },
    source, sources: Object.fromEntries(sources), sourceMap, diagnostics,
    preprocessed: expandedDocuments, logs,
  };
}

export function compileDocumentSet(source: string, options: DocumentSetTextOptions = {}): DocumentSetCompilation {
  // Search paths belong to the full source packet. Preprocess each
  // envelope anew so variables and include-once markers stay local to it.
  const libraries = new LibrarySession();
  const packet = compilePacket(source, options, libraries);
  let step = packet.next();
  while (!step.done) {
    const { source, rows, definitions, configurations, prepareStyles } = step.value;
    step = packet.next(preprocessInSession(source, { ...options, definitions, configurations }, libraries, rows,
      prepareStyles ? sourceConstructor(options) : undefined));
  }
  return step.value;
}

export async function compileDocumentSetAsync(source: string, options: AsyncAuthoringOptions = {}): Promise<DocumentSetCompilation> {
  const { image, ...synchronous } = options;
  const libraries = new LibrarySession();
  const packet = compilePacket(source, synchronous, libraries, image !== undefined);
  let step = packet.next();
  while (!step.done) {
    const { source, rows, definitions, configurations, prepareStyles } = step.value;
    step = packet.next(await preprocessInSessionAsync(source, { ...synchronous, definitions, configurations }, libraries, rows,
      prepareStyles ? sourceConstructor(synchronous) : undefined));
  }
  const compiled = step.value;
  if (!compiled.ok || !image) return compiled;
  // Each envelope owns its image keys and location paths. Strip the
  // envelope path for capture, then restore it for document consumers.
  for (const [index, entry] of compiled.input.documents.entries()) {
    const prefix = `documents.${index}.diagram`;
    const path = (local: string) => local === '$' ? prefix : `${prefix}.${local}`;
    const sourceMap: SourceMap = {};
    for (const [field, location] of Object.entries(compiled.sourceMap)) {
      if (field === prefix) sourceMap.$ = location;
      else if (field.startsWith(prefix + '.')) sourceMap[field.slice(prefix.length + 1)] = location;
    }
    try {
      entry.diagram = await resolveDiagramImages(entry.diagram, image, { ...synchronous, sourceMap, sources: compiled.sources });
      for (const [field, location] of Object.entries(sourceMap)) compiled.sourceMap[path(field)] = location;
    } catch (error) {
      if (!(error instanceof DiagramError)) throw error;
      return { ok: false, sourceMap: compiled.sourceMap, ...(compiled.logs.length && { logs: compiled.logs }),
        diagnostics: [...compiled.diagnostics, ...error.diagnostics.map(row => ({ ...row, path: path(row.path) }))] };
    }
  }
  return compiled;
}

export function validateCompiledPacket(input: unknown, compiled?: DocumentSetCompilation): DocumentSetValidation {
  const logs = compiled?.logs;
  const receipts = logs?.length ? { logs } : {};
  if (compiled?.ok === false) return { ok: false, diagnostics: compiled.diagnostics, ...receipts };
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

  const excerpts = new Map<string, string[]>();
  const located = compiled ? diagnostics.map(diagnostic => {
    const row = locateDisplayDiagnostic(diagnostic, compiled.sourceMap);
    const location = row.location ?? sourceLocation(compiled.sourceMap, row.path);
    const key = location?.file ?? '<input>';
    if (!excerpts.has(key)) excerpts.set(key, sourceLines(compiled.sources[key] ?? compiled.source));
    return withSourceContext({ ...row, location,
      ...(location?.expansionTrace && { expansionTrace: location.expansionTrace }),
    }, excerpts.get(key)!);
  }) : diagnostics;
  const ok = !located.some(row => row.severity === 'error');
  return ok ? { ok, diagnostics: located, documentSet: { ...envelope.data, documents }, ...receipts }
    : { ok, diagnostics: located, ...receipts };
}

export function validateDocumentSet(input: unknown, options: DocumentSetTextOptions = {}): DocumentSetValidation {
  return validateCompiledPacket(input, typeof input === 'string' ? compileDocumentSet(input, options) : undefined);
}

export async function validateDocumentSetAsync(input: unknown, options: AsyncAuthoringOptions = {}): Promise<DocumentSetValidation> {
  return validateCompiledPacket(input, typeof input === 'string' ? await compileDocumentSetAsync(input, options) : undefined);
}

export function parseDocumentSet(input: unknown, options: DocumentSetTextOptions = {}): DocumentSet {
  const result = validateDocumentSet(input, options);
  if (!result.ok || !result.documentSet) throw new DiagramError(result.diagnostics, result.logs);
  return result.documentSet;
}

export async function parseDocumentSetAsync(input: unknown, options?: AsyncAuthoringOptions): Promise<DocumentSet> {
  const result = await validateDocumentSetAsync(input, options);
  if (!result.ok || !result.documentSet) throw new DiagramError(result.diagnostics, result.logs);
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
