import { createHash } from 'node:crypto';
import { z } from 'zod';
import { immutableData } from './immutable.js';
import { readSemanticJson, SemanticDataError, serializeUmlModelJson } from './resources.js';
import { exportNativeXmi, importNativeXmi } from './xmi.js';
import {
  type NativeXmiProfileId,
  type NativeXmiBundle,
  type NativeXmiExportOptions,
  type NativeXmiExtension,
  type NativeXmiImport,
  type NativeXmiImportOptions,
  type NativeXmiLimits,
} from './xmi-types.js';

export interface NativeXmiArtifact {
  readonly fileName: string;
  readonly mimeType: string;
  readonly content: string;
  readonly encoding: 'utf8';
  readonly bytes: number;
  readonly sha256: string;
}
export interface NativeXmiArtifactManifest {
  readonly format: 'inkstick.native-xmi-artifacts';
  readonly version: 1;
  readonly operation: 'import' | 'export';
  readonly profile: NativeXmiProfileId;
  readonly nativeConformance: 'unverified';
  readonly fullModelValidation: false;
  readonly fullInterchangeConformance: false;
  readonly files: readonly {
    readonly fileName: string;
    readonly mimeType: string;
    readonly bytes: number;
    readonly sha256: string;
  }[];
}
export interface NativeXmiExportArtifacts {
  readonly bundle: NativeXmiBundle;
  readonly manifest: NativeXmiArtifactManifest;
  readonly files: readonly NativeXmiArtifact[];
}
export interface NativeXmiImportArtifacts {
  readonly imported: NativeXmiImport;
  readonly manifest: NativeXmiArtifactManifest;
  readonly files: readonly NativeXmiArtifact[];
}

const extensionSchema = z.strictObject({
  resource: z.string().min(1),
  owner: z.string().min(1).optional(),
  xml: z.string(),
  // Keep every own namespace prefix as passive data during validation.
  namespaces: z
    .unknown()
    .refine(
      (v) =>
        !!v &&
        typeof v === 'object' &&
        !Array.isArray(v) &&
        Object.values(v).every((x) => typeof x === 'string'),
      'Namespaces must map prefixes to URI strings.',
    ),
  modelSha256: z.string().regex(/^[a-f0-9]{64}$/),
});
/** Validate passive extension records supplied to the artifact workflow. */
export function parseNativeXmiExtensions(input: unknown, sourceName?: string): readonly NativeXmiExtension[] {
  const data = readSemanticJson(input, { sourceName }),
    result = z.array(extensionSchema).safeParse(data);
  if (!result.success)
    throw new SemanticDataError(
      result.error.issues.map((issue) => ({
        severity: 'error',
        category: 'malformed-transport',
        code: 'native-xmi-extension-shape',
        path: '/' + issue.path.map((v) => String(v).replaceAll('~', '~0').replaceAll('/', '~1')).join('/'),
        message: issue.message,
        hint: 'Supply the passive extensions array returned by native XMI import.',
        ...(sourceName ? { source: { name: sourceName } } : {}),
      })),
    );
  return immutableData(result.data as NativeXmiExtension[]);
}

function file(fileName: string, mimeType: string, content: string): NativeXmiArtifact {
  return {
    fileName,
    mimeType,
    content,
    encoding: 'utf8',
    bytes: Buffer.byteLength(content),
    sha256: createHash('sha256').update(content).digest('hex'),
  };
}
function complete(operation: 'import' | 'export', files: NativeXmiArtifact[], profile: NativeXmiProfileId) {
  const manifest: NativeXmiArtifactManifest = {
    format: 'inkstick.native-xmi-artifacts',
    version: 1,
    operation,
    profile,
    nativeConformance: 'unverified',
    fullModelValidation: false,
    fullInterchangeConformance: false,
    files: files.map(({ fileName, mimeType, bytes, sha256 }) => ({ fileName, mimeType, bytes, sha256 })),
  };
  files.push(file('manifest.json', 'application/json', JSON.stringify(manifest, null, 2) + '\n'));
  return { manifest, files };
}

/** Prepare primary XML and its source-bound metadata in memory. */
export function prepareNativeXmiExportArtifacts(
  input: unknown,
  options: NativeXmiExportOptions,
): NativeXmiExportArtifacts {
  const bundle = exportNativeXmi(input, {
    ...options,
    ...(options.extensions ? { extensions: parseNativeXmiExtensions(options.extensions) } : {}),
  });
  const files = bundle.resources.map((resource, index) =>
    file('resource-' + index + '.xmi', 'application/xml', resource.xml),
  );
  files.push(file('bundle.json', 'application/json', JSON.stringify(bundle, null, 2) + '\n'));
  return immutableData({ bundle, ...complete('export', files, bundle.profile) });
}

/** Prepare the canonical model, passive extensions and import report. */
export function prepareNativeXmiImportArtifacts(
  input: unknown,
  options: NativeXmiImportOptions = {},
): NativeXmiImportArtifacts {
  const imported = importNativeXmi(input, options),
    files = [
      file('model.json', 'application/json', serializeUmlModelJson(imported.model)),
      file('extensions.json', 'application/json', JSON.stringify(imported.extensions, null, 2) + '\n'),
      file('import.json', 'application/json', JSON.stringify(imported, null, 2) + '\n'),
    ];
  return immutableData({ imported, ...complete('import', files, imported.profile) });
}
