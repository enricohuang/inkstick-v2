import { createHash } from 'node:crypto';
import { immutableData } from './immutable.js';
import { serializeUmlModelJson } from './resources.js';
import {
  eclipseUml2XmiProfile,
  exportEclipseUml2Xmi,
  importEclipseUml2Xmi,
  type EclipseUml2XmiOptions,
  type EclipseUml2XmiBundle,
  type EclipseUml2XmiImport,
} from './eclipse-uml2-xmi.js';
import type { NativeXmiArtifact } from './xmi-artifacts.js';
export interface EclipseUml2XmiArtifactManifest {
  readonly format: 'inkstick.eclipse-uml2-xmi-artifacts';
  readonly version: 1;
  readonly operation: 'export' | 'import';
  readonly profile: typeof eclipseUml2XmiProfile;
  readonly nativeConformance: 'unverified';
  readonly fullModelValidation: false;
  readonly fullInterchangeConformance: false;
  readonly files: readonly {
    readonly fileName: string;
    readonly mimeType: string;
    readonly sha256: string;
    readonly bytes: number;
  }[];
}
export interface EclipseUml2XmiExportArtifacts {
  readonly bundle: EclipseUml2XmiBundle;
  readonly manifest: EclipseUml2XmiArtifactManifest;
  readonly files: readonly NativeXmiArtifact[];
}
export interface EclipseUml2XmiImportArtifacts {
  readonly imported: EclipseUml2XmiImport;
  readonly manifest: EclipseUml2XmiArtifactManifest;
  readonly files: readonly NativeXmiArtifact[];
}
const file = (fileName: string, mimeType: string, content: string): NativeXmiArtifact => ({
  fileName,
  mimeType,
  content,
  encoding: 'utf8',
  bytes: Buffer.byteLength(content),
  sha256: createHash('sha256').update(content).digest('hex'),
});
function complete(operation: 'export' | 'import', files: NativeXmiArtifact[]) {
  const manifest: EclipseUml2XmiArtifactManifest = {
    format: 'inkstick.eclipse-uml2-xmi-artifacts',
    version: 1,
    operation,
    profile: eclipseUml2XmiProfile,
    nativeConformance: 'unverified',
    fullModelValidation: false,
    fullInterchangeConformance: false,
    files: files.map(({ fileName, mimeType, sha256, bytes }) => ({
      fileName,
      mimeType,
      sha256,
      bytes,
    })),
  };
  files.push(
    file('manifest.json', 'application/json', JSON.stringify(manifest, null, 2) + '\n'),
  );
  return { manifest, files };
}
export function prepareEclipseUml2XmiExportArtifacts(
  input: unknown,
  options: EclipseUml2XmiOptions = {},
): EclipseUml2XmiExportArtifacts {
  const bundle = exportEclipseUml2Xmi(input, options),
    files = bundle.resources.map((r, i) =>
      file('resource-' + i + '.xmi', 'application/xml', r.xml),
    );
  files.push(
    file('bundle.json', 'application/json', JSON.stringify(bundle, null, 2) + '\n'),
    file(
      'adapter-report.json',
      'application/json',
      JSON.stringify(bundle.report, null, 2) + '\n',
    ),
  );
  return immutableData({ bundle, ...complete('export', files) });
}
export function prepareEclipseUml2XmiImportArtifacts(
  input: unknown,
  options: Pick<EclipseUml2XmiOptions, 'limits' | 'sourceName'> = {},
): EclipseUml2XmiImportArtifacts {
  const imported = importEclipseUml2Xmi(input, options),
    files = [
      file('model.json', 'application/json', serializeUmlModelJson(imported.model)),
      file('import.json', 'application/json', JSON.stringify(imported, null, 2) + '\n'),
      file(
        'adapter-report.json',
        'application/json',
        JSON.stringify(imported.report, null, 2) + '\n',
      ),
    ];
  return immutableData({ imported, ...complete('import', files) });
}
