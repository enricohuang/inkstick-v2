import { extractDiagramMetadata, withSvgMetadata } from '../image-metadata.js';
import { posix } from 'node:path';
import { parseDocumentSet, type DocumentSetTextOptions } from '../document-sets.js';
import type { Diagram, DocumentEntry, DocumentSet, SourcePage } from '../model.js';
import { sequenceHasPageTemplates, sequencePageBreaks } from '../sequence-pages.js';
import { render, renderPageFromResult, type RenderResult } from '../render.js';
import type { PageRenderResult } from './export-pages.js';
import type { RenderOptions } from './backend.js';
import { drawingExportOptions, exportExtension, exportFormats, isSvgExportFormat, isTextExportFormat, type ExportFormat } from './export-format.js';

export interface SourceDocumentIdentity {
  id: string;
  number: number;
  count: number;
  sourceId?: string;
  outputName?: string;
  sourcePage?: SourcePage;
}
export interface DocumentExportOptions extends RenderOptions, Pick<DocumentSetTextOptions, 'sourceName'> {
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
export type DocumentRenderResult = (RenderResult | PageRenderResult) & Omit<DocumentExportDescriptor, 'page'>;

interface SelectedDocument {
  entry: DocumentEntry;
  index: number;
  sourceOffset: number;
  pages: number;
  whole: boolean;
}
interface NamingRun {
  selected: SelectedDocument;
  stem: string;
  first: number;
  ordinal: number;
}

function sourceStem(name: string): string {
  const parts = name.split('/');
  const leaf = parts.pop()!;
  const dot = leaf.indexOf('.');
  parts.push(dot < 0 ? leaf : leaf.slice(0, dot));
  return parts.join('/');
}

const suffix = (number: number) => number === 0 ? '' : '_' + String(number).padStart(3, '0');

/** Sequence page breaks request views. Print/raster pages share the authored grid. */
export function hasAutomaticVisualPages(diagram: Diagram | undefined, format: string): boolean {
  if (!diagram || (!isSvgExportFormat(format) && !isTextExportFormat(format))) return false;
  if (diagram.type === 'sequence' && (sequencePageBreaks(diagram.events).length || sequenceHasPageTemplates(diagram))) return true;
  const grid = diagram.exportOptions?.pages;
  return isSvgExportFormat(format) && format !== 'svg' && format !== 'excalidraw' &&
    grid !== undefined && (grid.columns > 1 || grid.rows > 1);
}

/** Name and select outputs from canonical documents before rendering any image. */
export class DocumentExportPlan {
  readonly count: number;
  readonly #selected: SelectedDocument[];
  readonly #format: ExportFormat;
  readonly #runs: NamingRun[];

  constructor(readonly documents: DocumentSet, readonly options: DocumentExportOptions = {}) {
    this.#format = options.format ?? 'svg';
    if (!exportFormats.includes(this.#format))
      throw new RangeError('Document format must be ' + exportFormats.join(', ') + '.');
    if (options.pages !== undefined && !['auto', 'all', 'whole'].includes(options.pages))
      throw new RangeError('Document pages must be auto, all or whole.');
    if ((this.#format === 'scxml' || this.#format === 'xmi') && options.pages === 'all')
      throw new RangeError('Semantic exports have one artifact/catalog per document; visual pages cannot split identity.');
    if (this.#format === 'html' && options.pages === 'all')
      throw new RangeError('HTML has one classifier catalog per document; visual grids do not split catalogs.');
    if (options.collisions !== undefined && !['number', 'error', 'overwrite'].includes(options.collisions))
      throw new RangeError('Name collisions must use number, error or overwrite.');
    if (options.page !== undefined && options.pages !== undefined && options.pages !== 'auto')
      throw new RangeError('Choose a page number or pages mode, not both.');

    const wholeDocument = this.#format === 'scxml' || this.#format === 'xmi' || this.#format === 'html';
    const offsets = new Map<string, number>();
    const entries = documents.documents.map((entry, index) => {
      const diagram = entry.diagram;
      const grid = diagram.exportOptions?.pages;
      const logical = diagram.type === 'sequence' && !wholeDocument ? sequencePageBreaks(diagram.events).length + 1 : 1;
      const templated = diagram.type === 'sequence' && sequenceHasPageTemplates(diagram);
      // In auto mode a standalone text document keeps its full surface.
      // Whole output is also the SVG default until a logical view is required.
      const defaultsWhole = this.#format === 'svg' || this.#format === 'excalidraw' || isTextExportFormat(this.#format);
      const whole = wholeDocument || options.pages === 'whole' || (defaultsWhole && logical === 1 && !templated &&
        options.page === undefined && (options.pages ?? 'auto') === 'auto');
      const pages = whole ? 1 : logical * (grid ? grid.columns * grid.rows : 1);
      if (!Number.isSafeInteger(pages) || pages < 1)
        throw new RangeError('The combined document page count must be a positive safe integer.');
      const group = entry.sourcePage?.group;
      const sourceOffset = group ? offsets.get(group) ?? 0 : 0;
      if (group) offsets.set(group, sourceOffset + pages);
      return { entry, index, sourceOffset, pages, whole };
    });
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
    this.count = this.#selected.reduce((total, document) => total + document.pages, 0);
    if (!Number.isSafeInteger(this.count)) throw new RangeError('The combined document export count must be a safe integer.');
    let unnamed = 0, ordinal = 0;
    this.#runs = this.#selected.map(selected => {
      const named = options.overrideNames ? undefined : selected.entry.outputName;
      const stem = named === undefined ? options.baseName ?? documents.name ?? 'diagram' : sourceStem(named);
      const first = named === undefined ? unnamed : selected.sourceOffset;
      const run = { selected, stem, first, ordinal };
      unnamed += named === undefined ? selected.pages : selected.pages - (selected.sourceOffset === 0 ? 1 : 0);
      ordinal += selected.pages;
      return run;
    });
    if (options.page !== undefined && (!Number.isSafeInteger(options.page) || options.page < 1 || options.page > this.count))
      throw new RangeError(`Page must be a whole number from 1 through ${this.count}.`);
  }

  /** Detect requested-name collisions as intervals, without enumerating tiles. */
  #hasCollisions(): boolean {
    const occupied = new Map<string, { first: number; last: number }[]>();
    let collision = false;
    const add = (stem: string, first: number, last: number) => {
      const ranges = occupied.get(stem) ?? [];
      if (ranges.some(range => first <= range.last && range.first <= last)) collision = true;
      ranges.push({ first, last });
      occupied.set(stem, ranges);
    };
    for (const run of this.#runs) {
      const stem = posix.normalize(run.stem + '.svg').slice(0, -4);
      const last = run.first + run.selected.pages - 1;
      if (run.first === 0) {
        // A primary named review_001 can overlap another document's tile.
        const tail = stem.match(/^(.*)_([0-9]+)$/);
        const number = Number(tail?.[2]);
        if (tail && Number.isSafeInteger(number) && number > 0 && suffix(number) === '_' + tail[2])
          add(tail[1]!, number, number);
        else add(stem, 0, 0);
      }
      if (last >= 1) add(stem, Math.max(1, run.first), last);
    }
    return collision;
  }

  preflight(): void {
    if (this.options.collisions === 'error' && this.#hasCollisions()) throw new RangeError(
      'An output name is requested more than once. Rename the wrapper, override names, or choose collisions number/overwrite.',
    );
  }

  #descriptor(run: NamingRun, page: number, fileName: string): DocumentExportDescriptor {
    const { selected, ordinal } = run;
    const { id, sourceId, outputName, sourcePage } = selected.entry;
    return {
      sourceDocument: {
        id, number: selected.index + 1, count: this.documents.documents.length,
        ...(sourceId === undefined ? {} : { sourceId }), ...(outputName === undefined ? {} : { outputName }),
        ...(sourcePage === undefined ? {} : { sourcePage }),
      },
      artifact: { number: ordinal + page, count: this.count, fileName, format: this.#format },
      ...(!selected.whole && { page }),
    };
  }

  *descriptors(): Generator<DocumentExportDescriptor> {
    this.preflight();
    const target = this.options.page, extension = '.' + exportExtension(this.#format);
    if (target !== undefined) {
      if (this.options.collisions === 'overwrite' || !this.#hasCollisions()) {
        const run = this.#runs.find(run => target > run.ordinal && target <= run.ordinal + run.selected.pages)!;
        const local = target - run.ordinal;
        yield this.#descriptor(run, local, run.stem + suffix(run.first + local - 1) + extension);
        return;
      }
      if (target > 100_000) throw new RangeError(
        'Selected export exceeds the 100000-name collision-numbering budget. Use collisions overwrite/error, overrideNames, or select one document.',
      );
    }
    const used = new Set<string>();
    for (const run of this.#runs) {
      for (let page = 1; page <= run.selected.pages; page++) {
        const original = run.stem + suffix(run.first + page - 1);
        let fileName = original + extension;
        if (this.options.collisions !== 'overwrite' && used.has(posix.normalize(fileName))) {
          let instance = 1;
          while (used.has(posix.normalize(original + suffix(instance) + extension))) instance++;
          fileName = original + suffix(instance) + extension;
        }
        used.add(posix.normalize(fileName));
        if (target !== undefined && run.ordinal + page !== target) continue;
        yield this.#descriptor(run, page, fileName);
        if (target !== undefined) return;
      }
    }
  }

  entry(id: string): DocumentEntry {
    return this.#selected.find(selected => selected.entry.id === id)!.entry;
  }
}

export function planDocumentExports(input: unknown, options: DocumentExportOptions = {}): DocumentExportPlan {
  const sourceName = options.sourceName ?? options.preprocess?.sourceName;
  return new DocumentExportPlan(parseDocumentSet(input, { ...options.preprocess, sourceName }), options);
}

async function* renderPlan(plan: DocumentExportPlan): AsyncGenerator<DocumentRenderResult> {
  const options = drawingExportOptions(plan.options.format, plan.options);
  let id: string | undefined;
  let image: RenderResult | undefined;
  for (const { sourceDocument, artifact, page } of plan.descriptors()) {
    if (id !== sourceDocument.id) {
      id = sourceDocument.id;
      image = await render(plan.entry(id).diagram, options);
    }
    const output = page === undefined ? image! : renderPageFromResult(image!, page);
    const metadata = options.metadata ? extractDiagramMetadata(output.svg) : undefined;
    yield {
      ...output, ...(metadata && { svg: withSvgMetadata(output.svg, { ...metadata, document: sourceDocument }) }),
      sourceDocument, artifact,
    };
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
