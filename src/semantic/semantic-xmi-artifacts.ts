import { eclipseUml2XmiProfile } from './eclipse-uml2-xmi.js';
import {
  prepareEclipseUml2XmiExportArtifacts, prepareEclipseUml2XmiImportArtifacts,
  type EclipseUml2XmiExportArtifacts, type EclipseUml2XmiImportArtifacts,
} from './eclipse-uml2-xmi-artifacts.js';
import { immutableData } from './immutable.js';
import { assertPassiveDiagramData } from './passive-data.js';
import { readSemanticJson, SemanticDataError } from './resources.js';
import {
  parseNativeXmiExtensions, prepareNativeXmiExportArtifacts, prepareNativeXmiImportArtifacts,
  type NativeXmiExportArtifacts, type NativeXmiImportArtifacts,
} from './xmi-artifacts.js';
import {
  getNativeXmiProfileInfo, nativeXmiProfiles,
  type NativeXmiExportOptions, type NativeXmiImportOptions,
} from './xmi-types.js';

export const semanticXmiProfiles = immutableData([...nativeXmiProfiles, eclipseUml2XmiProfile] as const);
export type SemanticXmiProfile = (typeof semanticXmiProfiles)[number];
export type SemanticXmiExportArtifacts = NativeXmiExportArtifacts | EclipseUml2XmiExportArtifacts;
export type SemanticXmiImportArtifacts = NativeXmiImportArtifacts | EclipseUml2XmiImportArtifacts;

interface DispatchOptions {
  readonly diagramProfiles?: true;
  readonly maxSteps?: number;
  readonly includeSchemas?: boolean;
  readonly sourceName?: string;
}
interface SemanticXmiImportOptions extends NativeXmiImportOptions, DispatchOptions {}
export interface SemanticXmiExportOptions extends Omit<NativeXmiExportOptions, 'profile' | 'extensions'>, DispatchOptions {
  readonly profile: SemanticXmiProfile;
  readonly extensions?: unknown;
}

export function selectSemanticXmiProfile(input: unknown): SemanticXmiProfile {
  return input === eclipseUml2XmiProfile ? input : getNativeXmiProfileInfo(input).id;
}

function readPassive(input: unknown, sourceName?: string): unknown {
  const value = readSemanticJson(input, { sourceName });
  assertPassiveDiagramData(value);
  return value;
}

export function parseSemanticXmiExtensions(input: unknown, profile: SemanticXmiProfile, sourceName?: string) {
  selectSemanticXmiProfile(profile);
  return parseNativeXmiExtensions(readPassive(input, sourceName), sourceName);
}

function assertFormatProfile(value: unknown, profile: SemanticXmiProfile, sourceName?: string): void {
  if (!value || typeof value !== 'object' || !('format' in value)) return;
  const format = value.format;
  const mismatch =
    (format === 'inkstick.eclipse-uml2-xmi-bundle' && profile !== eclipseUml2XmiProfile) ||
    (format === 'inkstick.uml-xmi-bundle' && profile === eclipseUml2XmiProfile) ||
    format === 'inkstick.uml-diagrams' ||
    format === 'inkstick.uml-diagram-xmi-bundle';
  if (mismatch) throw new SemanticDataError([{
    severity: 'error', category: 'unsupported-capability', code: 'semantic-xmi-format-profile-mismatch',
    path: '/format',
    message: 'The selected XMI profile does not encode ' + String(format) + '.',
    hint: 'Select the matching explicit native model or configured diagram profile.',
    ...(sourceName ? { source: { name: sourceName } } : {}),
  }]);
}

function assertNativeOptions(options: DispatchOptions): void {
  const { includeSchemas, maxSteps, diagramProfiles } = options;
  if (includeSchemas !== undefined && typeof includeSchemas !== 'boolean') {
    throw new SemanticDataError([{
      severity: 'error', category: 'malformed-transport', code: 'invalid-xmi-schema-option',
      path: '/options/includeSchemas', message: 'includeSchemas must be a Boolean.',
      hint: 'Set true to request offline schemas.',
    }]);
  }
  if (includeSchemas === true) {
    throw new SemanticDataError([{
      severity: 'error', category: 'unsupported-capability', code: 'native-xmi-schemas-unavailable',
      path: '/options/includeSchemas', message: 'Generated schemas apply to the configured diagram profile.',
      hint: 'Omit includeSchemas for native model IO.',
    }]);
  }
  if (diagramProfiles !== undefined) {
    throw new SemanticDataError([{
      severity: 'error', category: 'unsupported-capability', code: 'diagram-profile-option-scope',
      path: '/options/diagramProfiles', message: 'diagramProfiles applies to the configured diagram profile.',
      hint: 'Omit it for native model XML.',
    }]);
  }
  if (maxSteps !== undefined) {
    throw new SemanticDataError([{
      severity: 'error', category: 'unsupported-capability', code: 'native-xmi-work-option-unavailable',
      path: '/options/maxSteps', message: 'The configured diagram work budget applies to diagram XML.',
      hint: 'Use the supported byte, depth, node and element limits for native model XML.',
    }]);
  }
}

/** Select the codec from the explicit profile before preparing any output files. */
export function prepareSemanticXmiExportArtifacts(input: unknown, options: SemanticXmiExportOptions): SemanticXmiExportArtifacts {
  const profile = selectSemanticXmiProfile(options?.profile);
  const value = readPassive(input, options.sourceName);
  assertFormatProfile(value, profile, options.sourceName);
  if (profile === eclipseUml2XmiProfile) {
    return prepareEclipseUml2XmiExportArtifacts(value, { ...options, profile });
  }
  assertNativeOptions(options);
  const { limits, lossMode, extensionDecision, maxProfileSteps, completeApplications, sourceName, extensions } = options;
  return prepareNativeXmiExportArtifacts(value, {
    profile, limits, lossMode, extensionDecision, maxProfileSteps, completeApplications,
    extensions: extensions === undefined ? undefined : parseSemanticXmiExtensions(extensions, profile, sourceName),
  });
}

export function prepareSemanticXmiImportArtifacts(input: unknown, options: SemanticXmiImportOptions = {}): SemanticXmiImportArtifacts {
  const value = readPassive(input, options.sourceName);
  const profile = selectSemanticXmiProfile(value && typeof value === 'object' && 'profile' in value ? value.profile : undefined);
  assertFormatProfile(value, profile, options.sourceName);
  if (profile === eclipseUml2XmiProfile) {
    return prepareEclipseUml2XmiImportArtifacts(value, options);
  }
  assertNativeOptions(options);
  const { limits, expandedProfiles, maxProfileSteps, completeApplications, identities } = options;
  return prepareNativeXmiImportArtifacts(value, { limits, expandedProfiles, maxProfileSteps, completeApplications, identities });
}
