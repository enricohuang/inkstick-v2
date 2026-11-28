import { sourceLogContent } from './mcp-source-logs.js';
import type { Diagnostic, SourceLog } from './diagnostics.js';
import { createHash } from 'node:crypto';
import { validateDocumentSet } from './document-sets.js';
import { DiagramError } from './diagnostics.js';
import { exportScxmlDocuments, exportXmiDocuments } from './export/documents.js';
import type { XmiDialect } from './export/xmi.js';
import type { ScxmlProfile } from './export/scxml.js';
import { renderDocuments, type DocumentExportOptions } from './render/document-exports.js';
import { encodeSvgExport, type ExportFormat } from './render/export-format.js';

interface CollectionRenderOptions extends DocumentExportOptions {
  format: ExportFormat;
  scale: number;
  metadata?: boolean;
  scxmlProfile: ScxmlProfile;
  xmiDialect: XmiDialect;
}

const maxExports = 64;
const maxRasterPixels = 64_000_000;

export async function renderMcpDocumentSet(
  diagram: unknown, options: CollectionRenderOptions, authoredCollection = true, sourceDiagnostics: readonly Diagnostic[] = [],
  logs: SourceLog[] = [],
) {
  const { format, renderer = 'inkstick', scale, metadata, scxmlProfile, xmiDialect } = options;
  const receipts = logs.length ? { logs } : {};
  const checked = validateDocumentSet(diagram);
  if (!checked.ok || !checked.documentSet) throw new DiagramError(checked.diagnostics);
  const model = checked.documentSet;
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

  const selected = await renderDocuments(model, { ...options, renderer, maxExports });
  let rasterPixels = 0;
  const encoded = selected.map(row => {
    const output = encodeSvgExport(row.svg, format, scale);
    if (format === 'png') {
      rasterPixels += output.width * output.height;
      if (rasterPixels > maxRasterPixels) throw new RangeError('MCP document images exceed 64 million total raster pixels.');
    }
    return {
      ...output, artifact: row.artifact, sourceDocument: row.sourceDocument,
      renderer: row.renderer, document: row.document, diagnostics: row.diagnostics, ...('export' in row && row.export && { export: row.export }),
      ...('page' in row && { page: row.page, ...(row.sourceExport && { sourceExport: row.sourceExport }) }),
      ...(row.pageExports && { pageExports: row.pageExports }),
    };
  });
  const diagnostics = [...sourceDiagnostics, ...checked.diagnostics, ...encoded.flatMap(row => row.diagnostics)];
  const result = {
    format, renderer, scale: format === 'png' ? scale : 1,
    model: authoredCollection ? model : model.documents[0]!.diagram, diagnostics,
    ...(!authoredCollection && {
      width: encoded[0]!.width, height: encoded[0]!.height, pageCount: encoded[0]!.artifact.count,
      ...(encoded[0]!.pageExports && { pageExports: encoded[0]!.pageExports }),
    }),
    outputCount: encoded.length, totalOutputCount: encoded[0]!.artifact.count,
    outputs: encoded.map(({ data: _data, diagnostics: _diagnostics, ...output }) => output),
  };
  return {
    structuredContent: { ...result, ...receipts },
    content: [
      ...sourceLogContent(logs),
      { type: 'text' as const, text: JSON.stringify({ format, outputCount: encoded.length, diagnostics }) },
      ...encoded.map(row => {
        const bytes = Buffer.from(row.data);
        if (format === 'png') return { type: 'image' as const, mimeType: row.mimeType, data: bytes.toString('base64') };
        const id = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
        return { type: 'resource' as const, resource: {
          uri: `inkstick://render/${id}/output-${row.artifact.number}.svg`,
          mimeType: row.mimeType, blob: bytes.toString('base64'),
        } };
      }),
    ],
  };
}
