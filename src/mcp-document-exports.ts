import { createHash } from 'node:crypto';
import { validateDocumentSet } from './document-sets.js';
import { DiagramError } from './diagnostics.js';
import { exportScxmlDocuments } from './export/documents.js';
import type { ScxmlProfile } from './export/scxml.js';
import { renderDocuments, type DocumentExportOptions } from './render/document-exports.js';
import { encodeSvgExport, type ExportFormat } from './render/export-format.js';

interface CollectionRenderOptions extends DocumentExportOptions {
  format: ExportFormat;
  scale: number;
  metadata?: boolean;
  scxmlProfile: ScxmlProfile;
}

const maxExports = 64;
const maxRasterPixels = 64_000_000;

export async function renderMcpDocumentSet(diagram: unknown, options: CollectionRenderOptions) {
  const { format, renderer = 'inkstick', scale, metadata, scxmlProfile } = options;
  const checked = validateDocumentSet(diagram);
  if (!checked.ok || !checked.documentSet) throw new DiagramError(checked.diagnostics);
  const model = checked.documentSet;
  if (format === 'scxml') {
    if (options.pages === 'all')
      throw new RangeError('SCXML has one artifact per document; visual pages cannot split identity.');
    const selected = await exportScxmlDocuments(model, {
      ...options, profile: scxmlProfile, metadata, maxExports,
    });
    const bytes = selected.reduce((sum, row) => sum + Buffer.byteLength(row.xml), 0);
    if (bytes > 16_000_000) throw new RangeError('MCP SCXML batches are limited to 16 million UTF-8 bytes.');
    const diagnostics = [...checked.diagnostics, ...selected.flatMap(row => row.diagnostics)];
    const result = {
      format, profile: scxmlProfile, model, diagnostics,
      outputCount: selected.length, totalOutputCount: selected[0]!.artifact.count,
      outputs: selected.map(({ xml: _xml, model: _model, diagnostics: _diagnostics, ...output }) => output),
    };
    return {
      structuredContent: result,
      content: [
        { type: 'text' as const, text: JSON.stringify({ format, profile: scxmlProfile, outputCount: selected.length, diagnostics }) },
        ...selected.map(row => {
          const id = createHash('sha256').update(row.xml).digest('hex').slice(0, 16);
          return { type: 'resource' as const, resource: {
            uri: `inkstick://export/${id}/output-${row.artifact.number}.scxml`,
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
      renderer: row.renderer, document: row.document, diagnostics: row.diagnostics,
    };
  });
  const diagnostics = [...checked.diagnostics, ...encoded.flatMap(row => row.diagnostics)];
  const result = {
    format, renderer, scale: format === 'png' ? scale : 1, model, diagnostics,
    outputCount: encoded.length, totalOutputCount: encoded[0]!.artifact.count,
    outputs: encoded.map(({ data: _data, diagnostics: _diagnostics, ...output }) => output),
  };
  return {
    structuredContent: result,
    content: [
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
