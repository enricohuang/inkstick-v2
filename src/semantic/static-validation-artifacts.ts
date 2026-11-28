import { immutableData } from './immutable.js';
import {
  inspectNativeStaticWorkspace,
  type NativeStaticValidationOptions,
  type NativeStaticValidationReport,
  type NativeStaticValidationSuccess,
  type NativeStaticValidationFailure,
} from './static-validation.js';
import { serializeUmlWorkspaceJson } from './workspace.js';
import { createNativeArtifact, type NativeViewArtifact } from './view-artifacts.js';
export function getNativeStaticValidationCapabilities() {
  return immutableData({
    version: 1,
    nativeVersion: '2.5.1',
    sdk: 'inspectNativeStaticWorkspace',
    atomicRepository: 'NativeValidatedWorkspaceRepository',
    artifactPreparer: 'prepareNativeStaticValidationArtifacts',
    cli: 'semantic-inspect --static-validation JSON_OPTIONS --json',
    mcpTool: 'inkstick_semantic_inspect',
    mcpOption: 'staticValidation',
    defaultMaxValidationSteps: 1000000,
    defaultMaxViewSteps: 100000,
    selectedBehavioralViews: ['activity', 'state', 'sequence', 'timing'],
    structuralAndProfileChecksWithEmptySelection: true,
    completeProfileApplications: true,
    sharedLogicalRequestWork: ['preflight', 'catalog', 'native', 'projection'],
    artifacts: ['workspace.json', 'validation.json', 'manifest.json'],
    sourceFacetTable: 'schema/semantic/static-validation-facets-v1.json',
    sourceLimitationsSeparate: true,
    fullModelValidation: false,
    execution: false,
  } as const);
}
export interface NativeStaticValidationManifest {
  readonly format: 'inkstick.static-validation-artifacts';
  readonly version: 1;
  readonly status: 'pass-selected-facets';
  readonly fullModelValidation: false;
  readonly files: readonly {
    readonly fileName: string;
    readonly mimeType: string;
    readonly bytes: number;
    readonly sha256: string;
  }[];
}
export type NativeStaticValidationArtifacts =
  | { readonly report: NativeStaticValidationFailure }
  | {
      readonly report: NativeStaticValidationSuccess;
      readonly manifest: NativeStaticValidationManifest;
      readonly files: readonly NativeViewArtifact[];
    };
/** Assemble canonical and diagnostic JSON after all selected facets pass. */
export function prepareNativeStaticValidationArtifacts(
  input: unknown,
  options: NativeStaticValidationOptions = {},
): NativeStaticValidationArtifacts {
  const report: NativeStaticValidationReport = inspectNativeStaticWorkspace(input, options);
  if (report.status !== 'pass-selected-facets') return immutableData({ report });
  const files = [
    createNativeArtifact('workspace.json', 'application/json', serializeUmlWorkspaceJson(report.workspace)),
    createNativeArtifact('validation.json', 'application/json', JSON.stringify(report, null, 2) + '\n'),
  ];
  const manifest: NativeStaticValidationManifest = {
    format: 'inkstick.static-validation-artifacts',
    version: 1,
    status: 'pass-selected-facets',
    fullModelValidation: false,
    files: files.map(({ fileName, mimeType, bytes, sha256 }) => ({
      fileName,
      mimeType,
      bytes,
      sha256,
    })),
  };
  files.push(createNativeArtifact('manifest.json', 'application/json', JSON.stringify(manifest, null, 2) + '\n'));
  return immutableData({ report, manifest, files });
}
