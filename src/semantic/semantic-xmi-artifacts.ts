import { eclipseUml2XmiProfile } from './eclipse-uml2-xmi.js';
import {
  prepareEclipseUml2XmiExportArtifacts,
  prepareEclipseUml2XmiImportArtifacts,
  type EclipseUml2XmiExportArtifacts,
  type EclipseUml2XmiImportArtifacts,
} from './eclipse-uml2-xmi-artifacts.js';
import { generateUmlDiagramXmiSchemas } from './diagram-xmi-schemas.js';
import { umlDiagramXmiProfile } from './diagram-xmi-options.js';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { immutableData } from './immutable.js';
import { assertPassiveDiagramData, serializeUmlDiagramJson } from './diagram-resources.js';
import { readSemanticJson, SemanticDataError } from './resources.js';
import { exportUmlDiagramXmi, importUmlDiagramXmi } from './diagram-xmi.js';
import {
  type UmlDiagramXmiBundle,
  type UmlDiagramXmiImport,
  type UmlDiagramXmiExtension,
} from './diagram-xmi-types.js';
import { nativeXmiProfiles, getNativeXmiProfileInfo, type NativeXmiLimits } from './xmi-types.js';
import type { NativeXmiIdentityOptions } from './xmi-identities.js';
import {
  prepareNativeXmiExportArtifacts,
  prepareNativeXmiImportArtifacts,
  parseNativeXmiExtensions,
  type NativeXmiArtifact,
  type NativeXmiExportArtifacts,
  type NativeXmiImportArtifacts,
} from './xmi-artifacts.js';
export const semanticXmiProfiles = immutableData([
  ...nativeXmiProfiles,
  umlDiagramXmiProfile,
  eclipseUml2XmiProfile,
] as const);
export type SemanticXmiProfile = (typeof semanticXmiProfiles)[number];
export interface DiagramXmiArtifactManifest {
  readonly format: 'inkstick.diagram-xmi-artifacts';
  readonly version: 1;
  readonly operation: 'import' | 'export';
  readonly profile: typeof umlDiagramXmiProfile;
  readonly nativeConformance: 'unverified';
  readonly fullModelValidation: false;
  readonly fullInterchangeConformance: false;
  readonly fullDiagramInterchangeConformance: false;
  readonly files: readonly {
    readonly fileName: string;
    readonly mimeType: string;
    readonly bytes: number;
    readonly sha256: string;
  }[];
}
export interface DiagramXmiExportArtifacts {
  readonly bundle: UmlDiagramXmiBundle;
  readonly files: readonly NativeXmiArtifact[];
  readonly manifest: DiagramXmiArtifactManifest;
}
export interface DiagramXmiImportArtifacts {
  readonly imported: UmlDiagramXmiImport;
  readonly files: readonly NativeXmiArtifact[];
  readonly manifest: DiagramXmiArtifactManifest;
}
export type SemanticXmiExportArtifacts =
  NativeXmiExportArtifacts | DiagramXmiExportArtifacts | EclipseUml2XmiExportArtifacts;
export type SemanticXmiImportArtifacts =
  NativeXmiImportArtifacts | DiagramXmiImportArtifacts | EclipseUml2XmiImportArtifacts;
export interface SemanticXmiExportOptions {
  readonly diagramProfiles?: true;
  readonly profile: SemanticXmiProfile;
  readonly limits?: Partial<NativeXmiLimits>;
  readonly maxSteps?: number;
  readonly maxProfileSteps?: number;
  readonly completeApplications?: boolean;
  readonly includeSchemas?: boolean;
  readonly sourceName?: string;
  readonly lossMode?: 'strict' | 'allow';
  readonly extensions?: unknown;
  readonly extensionDecision?: 'reject' | 'preserve' | 'drop';
}
export function selectSemanticXmiProfile(input: unknown): SemanticXmiProfile {
  if (input === umlDiagramXmiProfile || input === eclipseUml2XmiProfile) return input;
  return getNativeXmiProfileInfo(input).id;
}
const extensionSchema = z.array(
  z.strictObject({
    resource: z.string().min(1),
    owner: z.string().min(1).optional(),
    xml: z.string(),
    namespaces: z
      .unknown()
      .refine(
        (v) =>
          !!v &&
          typeof v === 'object' &&
          !Array.isArray(v) &&
          Object.values(v).every((x) => typeof x === 'string'),
      ),
    documentSha256: z.string().regex(/^[a-f0-9]{64}$/),
  }),
);
export function parseSemanticXmiExtensions(input: unknown, profile: SemanticXmiProfile, sourceName?: string) {
  selectSemanticXmiProfile(profile);
  const value = readSemanticJson(input, { sourceName });
  assertPassiveDiagramData(value);
  if (profile !== umlDiagramXmiProfile) return parseNativeXmiExtensions(value, sourceName);
  const result = extensionSchema.safeParse(value);
  if (!result.success)
    throw new SemanticDataError(
      result.error.issues.map((e) => ({
        severity: 'error',
        category: 'malformed-transport',
        code: 'diagram-xmi-extension-shape',
        path: '/' + e.path.map((v) => String(v).replaceAll('~', '~0').replaceAll('/', '~1')).join('/'),
        message: e.message,
        hint: 'Supply passive imported diagram extensions with documentSha256 anchors.',
        ...(sourceName ? { source: { name: sourceName } } : {}),
      })),
    );
  return immutableData(result.data as UmlDiagramXmiExtension[]);
}
const file = (fileName: string, mimeType: string, content: string): NativeXmiArtifact => ({
  fileName,
  mimeType,
  content,
  encoding: 'utf8',
  bytes: Buffer.byteLength(content),
  sha256: createHash('sha256').update(content).digest('hex'),
});
function configuredFiles(
  operation: 'import' | 'export',
  files: NativeXmiArtifact[],
  includeSchemas?: boolean,
  maxSteps?: number,
  maxBytes?: number,
) {
  if (includeSchemas) {
    const { files: schemas, ...metadata } = generateUmlDiagramXmiSchemas({ maxSteps, maxBytes });
    files.push(
      ...schemas,
      file(
        'schema-set.json',
        'application/json',
        JSON.stringify(
          { ...metadata, files: schemas.map(({ content, encoding, ...facts }) => facts) },
          null,
          2,
        ) + '\n',
      ),
    );
  }
  files.push(
    file(
      'xmi-name-configuration.xmi',
      'application/xml',
      readFileSync(new URL('../../schema/semantic/umldi-xmi-name-config.xmi', import.meta.url), 'utf8'),
    ),
  );
  const manifest: DiagramXmiArtifactManifest = {
    format: 'inkstick.diagram-xmi-artifacts',
    version: 1,
    operation,
    profile: umlDiagramXmiProfile,
    nativeConformance: 'unverified',
    fullModelValidation: false,
    fullInterchangeConformance: false,
    fullDiagramInterchangeConformance: false,
    files: files.map(({ fileName, mimeType, bytes, sha256 }) => ({ fileName, mimeType, bytes, sha256 })),
  };
  files.push(file('manifest.json', 'application/json', JSON.stringify(manifest, null, 2) + '\n'));
  return { files, manifest };
}
function formatProfile(value: unknown, profile: SemanticXmiProfile, sourceName?: string) {
  if (!value || typeof value !== 'object' || !('format' in value)) return;
  const f = value.format,
    mismatch =
      (f === 'inkstick.eclipse-uml2-xmi-bundle' && profile !== eclipseUml2XmiProfile) ||
      (f === 'inkstick.uml-xmi-bundle' && profile === eclipseUml2XmiProfile) ||
      ((f === 'inkstick.uml-model' || f === 'inkstick.uml-xmi-bundle') && profile === umlDiagramXmiProfile) ||
      ((f === 'inkstick.uml-diagrams' || f === 'inkstick.uml-diagram-xmi-bundle') &&
        profile !== umlDiagramXmiProfile);
  if (mismatch)
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'unsupported-capability',
        code: 'semantic-xmi-format-profile-mismatch',
        path: '/format',
        message: 'The selected XMI profile does not encode ' + String(f) + '.',
        hint: 'Select the matching explicit native model or configured diagram profile.',
        ...(sourceName ? { source: { name: sourceName } } : {}),
      },
    ]);
}
function schemaOption(value: unknown, profile: SemanticXmiProfile) {
  if (value !== undefined && typeof value !== 'boolean')
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'malformed-transport',
        code: 'invalid-xmi-schema-option',
        path: '/options/includeSchemas',
        message: 'includeSchemas must be a Boolean.',
        hint: 'Use true to request offline schemas.',
      },
    ]);
  if (value === true && profile !== umlDiagramXmiProfile)
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'unsupported-capability',
        code: 'native-xmi-schemas-unavailable',
        path: '/options/includeSchemas',
        message: 'Generated schemas are available only for the configured diagram profile.',
        hint: 'Select that exact profile or omit includeSchemas for native model IO.',
      },
    ]);
}
function nativeWorkOption(maxSteps: unknown) {
  if (maxSteps !== undefined)
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'unsupported-capability',
        code: 'native-xmi-work-option-unavailable',
        path: '/options/maxSteps',
        message: 'The native model codec does not expose the configured diagram work budget.',
        hint: 'Use the supported byte/depth/node/element limits,or select the explicit diagram profile.',
      },
    ]);
}
/** Select the codec from the explicit profile before preparing any output files. */
export function prepareSemanticXmiExportArtifacts(
  input: unknown,
  options: SemanticXmiExportOptions,
): SemanticXmiExportArtifacts {
  const profile = selectSemanticXmiProfile(options?.profile),
    value = readSemanticJson(input, { sourceName: options.sourceName });
  assertPassiveDiagramData(value);
  formatProfile(value, profile, options.sourceName);
  if (profile === eclipseUml2XmiProfile)
    return prepareEclipseUml2XmiExportArtifacts(value, { ...options, profile });
  schemaOption(options.includeSchemas, profile);
  if (profile !== umlDiagramXmiProfile) {
    if (options.diagramProfiles !== undefined)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'unsupported-capability',
          code: 'diagram-profile-option-scope',
          path: '/options/diagramProfiles',
          message: 'diagramProfiles applies only to the configured diagram XMIprofile.',
          hint: 'Omit it for native model XML.',
        },
      ]);
    nativeWorkOption(options.maxSteps);
    return prepareNativeXmiExportArtifacts(value, {
      profile,
      limits: options.limits,
      lossMode: options.lossMode,
      extensionDecision: options.extensionDecision,
      maxProfileSteps: options.maxProfileSteps,
      completeApplications: options.completeApplications,
      ...(options.extensions === undefined
        ? {}
        : {
            extensions: parseSemanticXmiExtensions(
              options.extensions,
              profile,
              options.sourceName,
            ) as ReturnType<typeof parseNativeXmiExtensions>,
          }),
    });
  }
  if (
    options.diagramProfiles !== true &&
    (options.maxProfileSteps !== undefined || options.completeApplications !== undefined)
  )
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'unsupported-capability',
        code: 'profile-xmi-option-scope',
        path:
          options.completeApplications !== undefined
            ? '/options/completeApplications'
            : '/options/maxProfileSteps',
        message: 'Native profile work and completeness options apply only to native model XML.',
        hint: 'Omit native profile options for the configured diagram profile.',
      },
    ]);
  const bundle = exportUmlDiagramXmi(value, {
      profile,
      diagramProfiles: options.diagramProfiles,
      maxProfileSteps: options.maxProfileSteps,
      completeApplications: options.completeApplications,
      limits: options.limits,
      maxSteps: options.maxSteps,
      lossMode: options.lossMode,
      extensionDecision: options.extensionDecision,
      ...(options.extensions === undefined
        ? {}
        : {
            extensions: parseSemanticXmiExtensions(
              options.extensions,
              profile,
              options.sourceName,
            ) as readonly UmlDiagramXmiExtension[],
          }),
    }),
    files = bundle.resources.map((r, n) => file('resource-' + n + '.xmi', 'application/xml', r.xml));
  files.push(file('bundle.json', 'application/json', JSON.stringify(bundle, null, 2) + '\n'));
  return immutableData({
    bundle,
    ...configuredFiles('export', files, options.includeSchemas, options.maxSteps, options.limits?.maxBytes),
  });
}
export function prepareSemanticXmiImportArtifacts(
  input: unknown,
  options: {
    readonly diagramProfiles?: true;
    readonly limits?: Partial<NativeXmiLimits>;
    readonly maxSteps?: number;
    readonly includeSchemas?: boolean;
    readonly sourceName?: string;
    readonly expandedProfiles?: boolean;
    readonly maxProfileSteps?: number;
    readonly completeApplications?: boolean;
    readonly identities?: NativeXmiIdentityOptions;
  } = {},
): SemanticXmiImportArtifacts {
  const value = readSemanticJson(input, { sourceName: options.sourceName });
  assertPassiveDiagramData(value);
  if (value && typeof value === 'object' && 'profile' in value && value.profile === eclipseUml2XmiProfile) {
    formatProfile(value, eclipseUml2XmiProfile, options.sourceName);
    return prepareEclipseUml2XmiImportArtifacts(value, options);
  }
  if (
    value &&
    typeof value === 'object' &&
    'profile' in value &&
    semanticXmiProfiles.includes(value.profile as SemanticXmiProfile)
  )
    formatProfile(value, value.profile as SemanticXmiProfile, options.sourceName);
  if (
    !value ||
    typeof value !== 'object' ||
    !(
      ('profile' in value && value.profile === umlDiagramXmiProfile) ||
      ('format' in value && value.format === 'inkstick.uml-diagram-xmi-bundle')
    )
  ) {
    if (options.diagramProfiles !== undefined)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'unsupported-capability',
          code: 'diagram-profile-option-scope',
          path: '/options/diagramProfiles',
          message: 'diagramProfiles applies only to configured diagram XML.',
          hint: 'Omit it for native model XML.',
        },
      ]);
    schemaOption(options.includeSchemas, nativeXmiProfiles[0]);
    nativeWorkOption(options.maxSteps);
    return prepareNativeXmiImportArtifacts(value, {
      limits: options.limits,
      expandedProfiles: options.expandedProfiles,
      maxProfileSteps: options.maxProfileSteps,
      completeApplications: options.completeApplications,
      identities: options.identities,
    });
  }
  if (options.identities !== undefined)
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'unsupported-capability',
        code: 'native-xmi-identity-option-scope',
        path: '/options/identities',
        message: 'Identity reconciliation applies only to native251 model XML.',
        hint: 'Omit identities for the configured diagram profile.',
      },
    ]);
  if (
    options.diagramProfiles !== true &&
    (options.expandedProfiles !== undefined ||
      options.maxProfileSteps !== undefined ||
      options.completeApplications !== undefined)
  )
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'unsupported-capability',
        code: 'profile-xmi-option-scope',
        path:
          options.completeApplications !== undefined
            ? '/options/completeApplications'
            : '/options/expandedProfiles',
        message: 'Expanded profile import options apply only to native model XML.',
        hint: 'Omit them for configured diagram XML.',
      },
    ]);
  schemaOption(options.includeSchemas, umlDiagramXmiProfile);
  const imported = importUmlDiagramXmi(value, options),
    files = [
      file('diagram.json', 'application/json', serializeUmlDiagramJson(imported.document)),
      file('extensions.json', 'application/json', JSON.stringify(imported.extensions, null, 2) + '\n'),
      file('import.json', 'application/json', JSON.stringify(imported, null, 2) + '\n'),
    ];
  return immutableData({
    imported,
    ...configuredFiles('import', files, options.includeSchemas, options.maxSteps, options.limits?.maxBytes),
  });
}
