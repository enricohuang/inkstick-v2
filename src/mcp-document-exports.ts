import { mcpLayoutTraces } from './mcp-layout-traces.js';
import { visualArtifactBytes, visualAssetResources } from './mcp-visual-assets.js';
import { sourceLogContent } from './mcp-source-logs.js';
import type { Diagnostic, SourceLog } from './diagnostics.js';
import type { CallToolResult } from '@modelcontextprotocol/server';
import { createHash } from 'node:crypto';
import { validateDocumentSet } from './document-sets.js';
import { DiagramError } from './diagnostics.js';
import { exportScxmlDocuments, exportXmiDocuments } from './export/documents.js';
import { exportHtmlDocuments } from './export/html-documents.js';
import type { XmiDialect } from './export/xmi.js';
import type { ScxmlProfile } from './export/scxml.js';
import { planDocumentExports, renderDocuments, type DocumentExportOptions } from './render/document-exports.js';
import { encodeSvgExport, exportExtension, isPrintExportFormat, isTextExportFormat, type ExportFormat } from './render/export-format.js';
import { iterateTextDocumentExports, type TextDocumentRenderResult } from './render/text-export.js';

interface CollectionRenderOptions extends DocumentExportOptions {
  format: ExportFormat;
  scale: number;
  metadata?: boolean;
  htmlOverview?: boolean;
  scxmlProfile: ScxmlProfile;
  xmiDialect: XmiDialect;
}

type VisualResource = { type: 'image'; mimeType: string; data: string } |
  { type: 'resource'; resource: { uri: string; mimeType: string; blob: string } };

const maxExports = 64;
const maxRasterPixels = 64_000_000;
export const maxMcpVisualBytes = 64_000_000;

export async function renderMcpDocumentSet(
  diagram: unknown, options: CollectionRenderOptions, authoredCollection = true, sourceDiagnostics: readonly Diagnostic[] = [],
  logs: SourceLog[] = [],
): Promise<CallToolResult> {
  const { format, renderer = 'inkstick', scale, metadata, scxmlProfile, xmiDialect } = options;
  const receipts = logs.length ? { logs } : {};
  const checked = validateDocumentSet(diagram);
  if (!checked.ok || !checked.documentSet) throw new DiagramError(checked.diagnostics);
  const model = checked.documentSet;
  if (format === 'html') {
    if (options.pages === 'all')
      throw new RangeError('HTML has one classifier catalog per document; visual grids do not split catalogs.');
    const selected = await exportHtmlDocuments(model, { ...options, pages: options.pages, overview: options.htmlOverview,
      maxExports, maxBytes: 16_000_000, maxTotalBytes: 16_000_000 });
    const diagnostics = [...new Map(
      [...sourceDiagnostics, ...checked.diagnostics, ...selected.flatMap(row => row.diagnostics)].map(row => [JSON.stringify(row), row]),
    ).values()];
    const outputs = selected.map(({ files, model: _model, diagnostics: _diagnostics, ...output }) =>
      ({ ...output, files: files.map(({ text: _text, ...file }) => file) }));
    const fileCount = selected.reduce((count, row) => count + row.files.length, 0);
    const result = { format, model: authoredCollection ? model : selected[0]!.model, diagnostics,
      outputCount: selected.length, totalOutputCount: selected[0]!.artifact.count, fileCount, outputs };
    return {
      structuredContent: { ...result, ...receipts },
      content: [
        ...sourceLogContent(logs),
        { type: 'text' as const, text: JSON.stringify({ format, outputCount: selected.length, fileCount, diagnostics }) },
        ...selected.flatMap(row => {
          const id = createHash('sha256').update(JSON.stringify(row.files)).digest('hex').slice(0, 16);
          return row.files.map(({ fileName, mimeType, text }) => ({
            type: 'resource' as const, resource: {
              uri: `inkstick://export/${id}/${fileName.split('/').map(encodeURIComponent).join('/')}`, mimeType, text,
            },
          }));
        }),
      ],
    };
  }
  if (format === 'scxml' || format === 'xmi') {
    const kind = format.toUpperCase();
    if (options.pages === 'all')
      throw new RangeError(kind + ' has one artifact per document; visual pages cannot split identity.');
    const selected = format === 'xmi'
      ? await exportXmiDocuments(model, { ...options, dialect: xmiDialect, metadata, maxExports })
      : await exportScxmlDocuments(model, { ...options, profile: scxmlProfile, metadata, maxExports });
    const settings = format === 'xmi' ? { dialect: xmiDialect } : { profile: scxmlProfile };
    const bytes = selected.reduce((sum, row) => sum + Buffer.byteLength(row.xml), 0);
    if (bytes > 16_000_000) throw new RangeError('MCP ' + kind + ' batches are limited to 16 million UTF-8 bytes.');
    const diagnostics = [...sourceDiagnostics, ...checked.diagnostics, ...selected.flatMap(row => row.diagnostics)];
    const result = {
      format, ...settings, model: authoredCollection ? model : selected[0]!.model, diagnostics,
      outputCount: selected.length, totalOutputCount: selected[0]!.artifact.count,
      outputs: selected.map(({ xml: _xml, model: _model, diagnostics: _diagnostics, ...output }) => output),
    };
    return {
      structuredContent: { ...result, ...receipts },
      content: [
        ...sourceLogContent(logs),
        { type: 'text' as const, text: JSON.stringify({ format, ...settings, outputCount: selected.length, diagnostics }) },
        ...selected.map(row => {
          const id = createHash('sha256').update(row.xml).digest('hex').slice(0, 16);
          return { type: 'resource' as const, resource: {
            uri: `inkstick://export/${id}/output-${row.artifact.number}.${format}`,
            mimeType: row.mimeType, text: row.xml,
          } };
        }),
      ],
    };
  }

  if (isTextExportFormat(format)) {
    const plan = planDocumentExports(model, options);
    const count = options.page === undefined ? plan.count : 1;
    if (count > maxExports) throw new RangeError(
      `Text document set has ${count} outputs, above maxExports ${maxExports}. Select a document/page.`,
    );
    const selected: TextDocumentRenderResult[] = [];
    let bytes = 0;
    for await (const output of iterateTextDocumentExports(model, { ...options, format })) {
      bytes += Buffer.byteLength(output.text);
      if (bytes > 16_000_000) throw new RangeError('MCP text batches are limited to 16 million bytes. Select fewer pages/documents.');
      selected.push(output);
    }
    const first = selected[0]!;
    const diagnostics = [...new Map(
      [...sourceDiagnostics, ...checked.diagnostics, ...selected.flatMap(row => row.diagnostics)]
        .map(row => [JSON.stringify(row), row]),
    ).values()];
    const outputUnits = 'terminal cells';
    const result = {
      format, outputUnits, model: authoredCollection ? model : first.model, diagnostics,
      outputCount: selected.length, totalOutputCount: first.artifact.count, pageCount: first.artifact.count,
      ...(selected.length === 1 && { width: first.columns, height: first.rows }),
      ...(!authoredCollection && first.diagnosticReport && { diagnosticReport: first.diagnosticReport }),
      outputs: selected.map(({ text: _text, model: _model, diagnostics: _diagnostics, ...output }) => output),
    };
    return {
      structuredContent: { ...result, ...receipts },
      content: [
        ...sourceLogContent(logs),
        { type: 'text' as const, text: JSON.stringify({ format, outputCount: selected.length, outputUnits, diagnostics }) },
        ...selected.map(row => {
          const id = createHash('sha256').update(row.text).digest('hex').slice(0, 16);
          return { type: 'resource' as const, resource: {
            uri: `inkstick://render/${id}/output-${row.artifact.number}.${exportExtension(format)}`,
            mimeType: row.mimeType, text: row.text,
          } };
        }),
      ],
    };
  }

  const selected = await renderDocuments(model, { ...options, renderer, maxExports });
  let rasterPixels = 0;
  let visualBytes = 0;
  const encoded = [];
  const traces = mcpLayoutTraces();
  for (const row of selected) {
    const output = await encodeSvgExport(row.svg, format, scale);
    if (format === 'png') {
      rasterPixels += output.width * output.height;
      if (rasterPixels > maxRasterPixels) throw new RangeError('MCP document images exceed 64 million total raster pixels.');
    }
    if ((format === 'map' || format === 'excalidraw' || isPrintExportFormat(format)) &&
      (visualBytes += visualArtifactBytes(output)) > maxMcpVisualBytes)
      throw new RangeError(`MCP ${format === 'excalidraw' ? 'scene' : 'map and print'} batches are limited to 64 million bytes. Select fewer pages/documents.`);
    const layoutTrace = traces.reference(row.layoutTrace);
    encoded.push({
      ...output, ...(layoutTrace && {layoutTrace}), ...(row.diagnosticReport && { diagnosticReport: row.diagnosticReport }),
      artifact: row.artifact, sourceDocument: row.sourceDocument,
      renderer: row.renderer, document: row.document, diagnostics: row.diagnostics, ...('export' in row && row.export && { export: row.export }),
      ...('page' in row && { page: row.page, ...(row.sourceExport && { sourceExport: row.sourceExport }) }),
      ...(row.pageExports && { pageExports: row.pageExports }),
    });
  }
  const diagnostics = [...sourceDiagnostics, ...checked.diagnostics, ...encoded.flatMap(row => row.diagnostics)];
  const descriptions = encoded.map(({ data: _data, assets: _assets, diagnostics: _diagnostics, ...output }) => output);
  const result = {
    format, renderer, scale: format === 'png' || format === 'map' ? scale : 1,
    ...(options.pngPresentation && { pngPresentation: options.pngPresentation }),
    model: authoredCollection ? model : model.documents[0]!.diagram, diagnostics,
    ...(!authoredCollection && {
      width: encoded[0]!.width, height: encoded[0]!.height, pageCount: encoded[0]!.artifact.count,
      ...(encoded[0]!.layoutTrace && {layoutTrace:encoded[0]!.layoutTrace}),
      ...(encoded[0]!.diagnosticReport && { diagnosticReport: encoded[0]!.diagnosticReport }),
      ...(encoded[0]!.pageExports && { pageExports: encoded[0]!.pageExports }),
      ...(format === 'map' || format === 'excalidraw' || isPrintExportFormat(format) ? {
        ...(encoded[0]!.imageMap && { imageMap: encoded[0]!.imageMap }),
        ...(encoded[0]!.vdx && { vdx: encoded[0]!.vdx }),
        ...(encoded[0]!.latex && { latex: encoded[0]!.latex }),
        ...(encoded[0]!.scene && { scene: encoded[0]!.scene }),
        ...(encoded[0]!.outputUnits && { outputUnits: encoded[0]!.outputUnits }),
        pages: descriptions,
        ...('page' in encoded[0]! && { page: encoded[0]!.page }),
      } : {}),
    }),
    outputCount: encoded.length, totalOutputCount: encoded[0]!.artifact.count,
    outputs: descriptions,
    ...((format === 'map' || format === 'excalidraw' || isPrintExportFormat(format)) && authoredCollection &&
      { documentCount: model.documents.length }),
  };
  return {
    structuredContent: { ...result, ...receipts, ...traces.fields() },
    content: [
      ...sourceLogContent(logs),
      { type: 'text' as const, text: JSON.stringify({ format, outputCount: encoded.length, diagnostics }) },
      ...encoded.flatMap<VisualResource>(row => {
        const bytes = Buffer.from(row.data);
        if (format === 'png') return [{ type: 'image' as const, mimeType: row.mimeType, data: bytes.toString('base64') }];
        const id = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
        const uri = `inkstick://render/${id}/output-${row.artifact.number}.${exportExtension(format)}`;
        return [{ type: 'resource' as const, resource: { uri, mimeType: row.mimeType, blob: bytes.toString('base64') } },
          ...visualAssetResources(uri, row.assets)];
      }),
      ...traces.resources,
    ],
  };
}
