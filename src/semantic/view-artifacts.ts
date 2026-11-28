import { createHash } from 'node:crypto';
import type { Diagram } from '../model.js';
import type { RenderResult } from '../render.js';
import { svgToPng } from '../render/png.js';
import { createRenderFingerprint } from '../source-freshness.js';
import type { RenderFingerprint } from '../render-fingerprint.js';
import { serializeUmlDiagramJson } from './diagram-resources.js';
import { immutableData } from './immutable.js';
import { renderNativeClassView, type NativeClassRenderOptions } from './render-native-class.js';
import { SemanticDataError } from './resources.js';
import type { NativeStructuralUmlDiView } from './structural-umldi.js';
import { parseUmlWorkspaceJson, serializeUmlWorkspaceJson, type UmlModelWorkspace } from './workspace.js';

export interface NativeViewArtifact {
  readonly fileName: string;
  readonly mimeType: string;
  readonly encoding: 'utf8' | 'base64';
  readonly content: string;
  readonly sha256: string;
  readonly bytes: number;
}
export interface NativeViewArtifactManifest {
  readonly format: 'inkstick.native-view-artifacts';
  readonly version: 1;
  readonly viewId: string;
  readonly renderer: string;
  readonly imageFormat: 'svg' | 'png';
  readonly width: number;
  readonly height: number;
  readonly nativeUmlVersion: string;
  readonly nativeConformance: 'unverified';
  readonly fullModelValidation: false;
  readonly renderFingerprint: RenderFingerprint;
  readonly umlDi?: Pick<NativeStructuralUmlDiView, 'diagram' | 'sourceFacets' | 'validation' | 'work'>;
  readonly files: readonly Pick<NativeViewArtifact, 'fileName' | 'mimeType' | 'sha256' | 'bytes'>[];
}
export interface NativeViewArtifactSet {
  readonly manifest: NativeViewArtifactManifest;
  readonly files: readonly NativeViewArtifact[];
}
export type NativeViewArtifactOptions = NativeClassRenderOptions & {
  readonly format?: 'svg' | 'png';
  readonly sourceName?: string;
};

const json = (value: unknown) => JSON.stringify(value, null, 2) + '\n';
export function createNativeArtifact(fileName: string, mimeType: string, data: string | Uint8Array): NativeViewArtifact {
  const bytes = typeof data === 'string' ? Buffer.from(data, 'utf8') : Buffer.from(data);
  return {
    fileName, mimeType,
    encoding: typeof data === 'string' ? 'utf8' : 'base64',
    content: typeof data === 'string' ? data : bytes.toString('base64'),
    sha256: createHash('sha256').update(bytes).digest('hex'),
    bytes: bytes.length,
  };
}

/** Prepare one verified artifact set in memory for a later local writer. */
export async function prepareNativeClassViewArtifacts(
  input: unknown, viewId: string, options: NativeViewArtifactOptions = {},
): Promise<NativeViewArtifactSet> {
  const format = options.format ?? 'svg';
  if (format !== 'svg' && format !== 'png') {
    throw new SemanticDataError([{
      severity: 'error', category: 'unsupported-capability', code: 'native-artifact-format-unavailable',
      message: `Native Class artifact format '${format}' is unavailable.`, path: '/options/format',
      hint: 'Use svg or png. Both formats include the native workspace and binding files.',
    }]);
  }
  const workspace = parseUmlWorkspaceJson(input, { sourceName: options.sourceName });
  return packNativeViewArtifacts(await renderNativeClassView(workspace, viewId, options), viewId, format);
}

export function packNativeViewArtifacts(
  result: {
    projection: { workspace: UmlModelWorkspace; diagram: Diagram };
    image: RenderResult;
    umlDi?: NativeStructuralUmlDiView;
  },
  viewId: string,
  format: 'svg' | 'png',
): NativeViewArtifactSet {
  const { projection, image, umlDi } = result;
  const files = [
    createNativeArtifact('view.' + format, format === 'svg' ? 'image/svg+xml' : 'image/png',
      format === 'svg' ? image.svg : svgToPng(image.svg)),
    createNativeArtifact('workspace.json', 'application/json', serializeUmlWorkspaceJson(projection.workspace)),
    createNativeArtifact('projection.json', 'application/json', json(projection)),
  ];
  let diagramReceipt: NativeViewArtifactManifest['umlDi'];
  if (umlDi) {
    const { document, ...bindings } = umlDi;
    files.push(createNativeArtifact('diagram.json', 'application/json', serializeUmlDiagramJson(document)),
      createNativeArtifact('diagram-bindings.json', 'application/json', json(bindings)));
    const { diagram, sourceFacets, validation, work } = bindings;
    diagramReceipt = { diagram, sourceFacets, validation, work };
  }
  const manifest: NativeViewArtifactManifest = {
    format: 'inkstick.native-view-artifacts', version: 1, viewId,
    renderer: image.renderer, imageFormat: format, width: image.width, height: image.height,
    nativeUmlVersion: projection.workspace.model.umlVersion, nativeConformance: 'unverified', fullModelValidation: false,
    ...(diagramReceipt ? { umlDi: diagramReceipt } : {}),
    renderFingerprint: createRenderFingerprint(projection.diagram, { renderer: image.renderer, format }),
    files: files.map(({ fileName, mimeType, sha256, bytes }) => ({ fileName, mimeType, sha256, bytes })),
  };
  // The manifest covers the other artifacts. A self-hash would depend on
  // the bytes used to record its own hash.
  files.push(createNativeArtifact('manifest.json', 'application/json', json(manifest)));
  return immutableData({ manifest, files });
}
