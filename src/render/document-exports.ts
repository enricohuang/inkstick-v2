import { posix } from 'node:path';
import { parseDocumentSet, type DocumentSetTextOptions } from '../document-sets.js';
import type { DocumentEntry, DocumentSet, SourcePage } from '../model.js';
import { render, type RenderResult } from '../render.js';
import type { RenderOptions } from './backend.js';
import { exportFormats, type ExportFormat } from './export-format.js';

export interface SourceDocumentIdentity {
  id: string;
  number: number;
  count: number;
  sourceId?: string;
  outputName?: string;
  sourcePage?: SourcePage;
}
export interface DocumentExportOptions extends RenderOptions, DocumentSetTextOptions {
  format?: ExportFormat;
  pages?: 'auto' | 'all' | 'whole';
  document?: number | string;
  page?: number;
  baseName?: string;
  overrideNames?: boolean;
  collisions?: 'number' | 'error' | 'overwrite';
}
export interface DocumentArtifact {
  number: number;
  count: number;
  fileName: string;
  format: ExportFormat;
}
export interface DocumentExportDescriptor {
  sourceDocument: SourceDocumentIdentity;
  artifact: DocumentArtifact;
  page?: number;
}
export type DocumentRenderResult = RenderResult & Omit<DocumentExportDescriptor, 'page'>;

interface SelectedDocument {
  entry: DocumentEntry;
  index: number;
  sourceOffset: number;
}

function sourceStem(name: string): string {
  const parts = name.split('/');
  const leaf = parts.pop()!;
  const dot = leaf.indexOf('.');
  parts.push(dot < 0 ? leaf : leaf.slice(0, dot));
  return parts.join('/');
}

const suffix = (number: number) => number === 0 ? '' : '_' + String(number).padStart(3, '0');

/** Name and select outputs from canonical documents before rendering any image. */
export class DocumentExportPlan {
  readonly count: number;
  readonly #selected: SelectedDocument[];
  readonly #format: ExportFormat;

  constructor(readonly documents: DocumentSet, readonly options: DocumentExportOptions = {}) {
    this.#format = options.format ?? 'svg';
    if (!exportFormats.includes(this.#format))
      throw new RangeError('Document format must be ' + exportFormats.join(', ') + '.');
    if (options.pages !== undefined && !['auto', 'all', 'whole'].includes(options.pages))
      throw new RangeError('Document pages must be auto, all or whole.');
    if ((this.#format === 'scxml' || this.#format === 'xmi') && options.pages === 'all')
      throw new RangeError('Semantic exports have one artifact/catalog per document; visual pages cannot split identity.');
    if (options.collisions !== undefined && !['number', 'error', 'overwrite'].includes(options.collisions))
      throw new RangeError('Name collisions must use number, error or overwrite.');
    if (options.page !== undefined && options.pages !== undefined && options.pages !== 'auto')
      throw new RangeError('Choose a page number or pages mode, not both.');

    const entries = documents.documents.map((entry, index) => ({
      entry, index, sourceOffset: (entry.sourcePage?.number ?? 1) - 1,
    }));
    const selector = options.document;
    if (typeof selector === 'number') {
      if (!Number.isSafeInteger(selector) || selector < 1 || selector > entries.length)
        throw new RangeError(`Document must be a whole number from 1 through ${entries.length}.`);
      this.#selected = [entries[selector - 1]!];
    } else if (selector !== undefined) {
      const id = entries.find(document => document.entry.id === selector);
      if (id) {
        this.#selected = [id];
      } else {
        const matches = entries.filter(document => document.entry.sourceId === selector);
        const group = matches[0]?.entry.sourcePage?.group;
        if (matches.length !== 1 && !(group && matches.every(document => document.entry.sourcePage?.group === group)))
          throw new RangeError(`Document "${selector}" ${matches.length ? 'is ambiguous; select a canonical document ID' : 'was not found'}.`);
        this.#selected = matches;
      }
    } else {
      this.#selected = entries;
    }
    this.count = this.#selected.length;
    if (options.page !== undefined && (!Number.isSafeInteger(options.page) || options.page < 1 || options.page > this.count))
      throw new RangeError(`Page must be a whole number from 1 through ${this.count}.`);
  }

  *#allDescriptors(): Generator<DocumentExportDescriptor> {
    const { options } = this;
    const format = this.#format;
    const whole = format === 'scxml' || format === 'xmi' || options.pages === 'whole' ||
      (format === 'svg' && options.page === undefined && (options.pages ?? 'auto') === 'auto');
    const used = new Set<string>();
    let unnamed = 0;
    for (const [index, selected] of this.#selected.entries()) {
      const { entry, sourceOffset } = selected;
      const named = options.overrideNames ? undefined : entry.outputName;
      const stem = named === undefined ? options.baseName ?? this.documents.name ?? 'diagram' : sourceStem(named);
      const first = named === undefined ? unnamed++ : sourceOffset;
      if (named !== undefined && sourceOffset > 0) unnamed++;
      const original = stem + suffix(first);
      let fileName = original + '.' + format;
      if (used.has(posix.normalize(fileName))) {
        if (options.collisions === 'error') throw new RangeError(
          'An output name is requested more than once. Rename the wrapper, override names, or choose collisions number/overwrite.',
        );
        if (options.collisions !== 'overwrite') {
          let instance = 1;
          while (used.has(posix.normalize(original + suffix(instance) + '.' + format))) instance++;
          fileName = original + suffix(instance) + '.' + format;
        }
      }
      used.add(posix.normalize(fileName));
      const { id, sourceId, outputName, sourcePage } = entry;
      yield {
        sourceDocument: {
          id, number: selected.index + 1, count: this.documents.documents.length,
          ...(sourceId === undefined ? {} : { sourceId }),
          ...(outputName === undefined ? {} : { outputName }),
          ...(sourcePage === undefined ? {} : { sourcePage }),
        },
        artifact: { number: index + 1, count: this.count, fileName, format },
        ...(!whole ? { page: 1 } : {}),
      };
    }
  }

  preflight(): void {
    if (this.options.collisions === 'error') Array.from(this.#allDescriptors());
  }

  *descriptors(): Generator<DocumentExportDescriptor> {
    this.preflight();
    for (const descriptor of this.#allDescriptors()) {
      if (this.options.page === undefined || descriptor.artifact.number === this.options.page) yield descriptor;
    }
  }

  entry(id: string): DocumentEntry {
    return this.#selected.find(selected => selected.entry.id === id)!.entry;
  }
}

export function planDocumentExports(input: unknown, options: DocumentExportOptions = {}): DocumentExportPlan {
  return new DocumentExportPlan(parseDocumentSet(input, options), options);
}

async function* renderPlan(plan: DocumentExportPlan): AsyncGenerator<DocumentRenderResult> {
  for (const { sourceDocument, artifact } of plan.descriptors()) {
    const result = await render(plan.entry(sourceDocument.id).diagram, plan.options);
    yield { ...result, sourceDocument, artifact };
  }
}

export async function* iterateDocumentExports(
  input: unknown, options: DocumentExportOptions = {},
): AsyncGenerator<DocumentRenderResult> {
  yield* renderPlan(planDocumentExports(input, options));
}

export async function renderDocuments(
  input: unknown, options: DocumentExportOptions & { maxExports?: number } = {},
): Promise<DocumentRenderResult[]> {
  const plan = planDocumentExports(input, options);
  const maximum = options.maxExports ?? 256;
  const count = options.page === undefined ? plan.count : 1;
  if (!Number.isSafeInteger(maximum) || maximum < 1)
    throw new RangeError('maxExports must be a positive safe integer.');
  if (count > maximum) throw new RangeError(
    `This document set has ${count} exports, above maxExports ${maximum}. Increase maxExports, stream with iterateDocumentExports or select one page/document.`,
  );
  const results: DocumentRenderResult[] = [];
  for await (const image of renderPlan(plan)) results.push(image);
  return results;
}
