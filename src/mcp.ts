import { createHash } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import {
  defaultUmlVersion, DiagramError, DiagramSchema, diagramTypes,
  implementedMetamodelReleases, implementedStructuralSemanticReleases, maxTextLength, nodeKinds, notation, relationKinds, render, rendererNames,
  supportedUmlVersions, validate, type Diagnostic,
} from './index.js';
import { encodeSvgExport, exportFormats } from './render/export-format.js';

const annotations = {
  readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false,
};

function jsonResult(data: Record<string, unknown>) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(data) }], structuredContent: data };
}

export function createDiagramServer(): McpServer {
  const server = new McpServer({ name: 'inkstick', version: '0.1.0' });
  server.registerTool('inkstick_notations', {
    description: 'List diagram types, notation, renderers and export formats.',
    inputSchema: z.strictObject({ umlVersion: z.enum(supportedUmlVersions).default(defaultUmlVersion) }),
    annotations,
  }, async ({ umlVersion }) => jsonResult({
    version: 1,
    nativeSemantics: { implementedMetadataReleases: implementedMetamodelReleases, implementedSemanticFacetReleases: implementedStructuralSemanticReleases },
    types: diagramTypes,
    graphNotation: notation,
    nodeKinds,
    relationKinds,
    uml: { default: defaultUmlVersion, selected: umlVersion, supported: supportedUmlVersions },
    renderers: {
      default: 'inkstick', supported: rendererNames,
      selection: 'renderer argument to inkstick_render; independent of theme and UML version',
    },
    exports: { formats: exportFormats },
  }));

  server.registerTool('inkstick_schema', {
    description: 'Get the versioned JSON Schema for an Inkstick diagram.',
    inputSchema: z.strictObject({ kind: z.literal('diagram').default('diagram') }),
    annotations,
  }, async () => jsonResult(z.toJSONSchema(DiagramSchema, { target: 'draft-2020-12', io: 'input' })));

  server.registerTool('inkstick_validate', {
    description: 'Validate Class or Sequence JSON or compact text. Returns diagnostics with source locations where available.',
    inputSchema: z.strictObject({ diagram: z.unknown() }),
    annotations,
  }, async ({ diagram }) => {
    const { ok, diagnostics } = validate(diagram);
    return jsonResult({ ok, diagnostics });
  });

  server.registerTool('inkstick_render', {
    description: 'Render Class or Sequence JSON or compact text to SVG or PNG.',
    inputSchema: z.strictObject({
      diagram: z.union([DiagramSchema, z.string().max(maxTextLength)]),
      format: z.enum(exportFormats).default('png'),
      renderer: z.enum(rendererNames).default('inkstick'),
      scale: z.number().positive().max(8).default(1),
    }),
    annotations,
  }, async ({ diagram, format, renderer, scale }) => {
    try {
      const result = validate(diagram);
      if (!result.ok || !result.diagram) throw new DiagramError(result.diagnostics);
      const image = await render(result.diagram, { renderer });
      const encoded = encodeSvgExport(image.svg, format, scale);
      const id = createHash('sha256').update(image.svg).digest('hex').slice(0, 16);
      const data = {
        width: encoded.width, height: encoded.height, format, renderer,
        scale: format === 'png' ? scale : 1, diagnostics: [...result.diagnostics, ...image.diagnostics],
        model: result.diagram, document: image.document,
        documentUnits: 'Logical SVG units before model export sizing and PNG raster scale',
      };
      const { width, height, diagnostics } = data;
      const summary = { type: 'text' as const, text: JSON.stringify({ width, height, format, diagnostics }) };
      const blob = Buffer.from(encoded.data).toString('base64');
      const artifact = format === 'png'
        ? { type: 'image' as const, mimeType: encoded.mimeType, data: blob }
        : { type: 'resource' as const, resource: { uri: `inkstick://render/${id}/diagram.svg`, mimeType: encoded.mimeType, blob } };
      return { content: [summary, artifact], structuredContent: data };
    } catch (error) {
      const diagnostics: Diagnostic[] = error instanceof DiagramError ? error.diagnostics : [{
        severity: 'error', code: 'render', path: '$', message: error instanceof Error ? error.message : String(error),
      }];
      return {
        ...jsonResult({ ok: false, diagnostics }),
        isError: true,
      };
    }
  });

  return server;
}
