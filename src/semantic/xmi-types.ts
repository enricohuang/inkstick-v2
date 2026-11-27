import {
  SemanticDataError,
  type SemanticDiagnostic,
  type UmlModelAtom,
  type UmlModelDocument,
} from './resources.js';
import type { UmlModelIdentity } from './ownership.js';
import type { NativeXmiIdentityOptions, NativeXmiIdentityReport } from './xmi-identities.js';

// The September 2014 PTC mapping and its convenience-clean catalog file
// supply this exact wire profile. The formal edition has a different source ID.
export const nativeXmiProfile = 'uml-2.5.1-xmi-2.5-ptc-2014-09-21' as const;
export const nativeXmiProfileInfo = Object.freeze({
  id: nativeXmiProfile,
  umlVersion: '2.5.1',
  umlNamespace: 'http://www.omg.org/spec/UML/20161101',
  xmiNamespace: 'http://www.omg.org/spec/XMI/20131001',
  sourceUrl: 'https://www.omg.org/spec/XMI/2.5/Beta1/PDF',
  sourceSha256: '284be16a8103e575027e736af44cf1346f96a7abd669b6d37157b71ddc576a6e',
  publicationStatus: 'PTC2014-09-21;catalog2.5Beta1;convenience-clean',
  nativeMetamodelMof: '2.5',
  mappingMofDependency: '2.4.2',
});
/** The two native profiles select distinct UML namespaces under the same XMI mapping. */
export const native25XmiProfile = 'uml-2.5-xmi-2.5-ptc-2014-09-21' as const;
const native25XmiProfileInfo = Object.freeze({
  ...nativeXmiProfileInfo,
  id: native25XmiProfile,
  umlVersion: '2.5',
  umlNamespace: 'http://www.omg.org/spec/UML/20131001',
});
export const nativeXmiProfiles = Object.freeze([native25XmiProfile, nativeXmiProfile] as const);
export const nativeXmiProfileInfos = Object.freeze([native25XmiProfileInfo, nativeXmiProfileInfo] as const);
export type NativeXmiProfileId = (typeof nativeXmiProfiles)[number];
export type NativeXmiProfileInfo = (typeof nativeXmiProfileInfos)[number];
export function getNativeXmiProfileInfo(value: unknown): NativeXmiProfileInfo {
  const selected = nativeXmiProfileInfos.find((p) => p.id === value);
  if (!selected)
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'unsupported-capability',
        code: 'unsupported-native-xmi-profile',
        path: '/profile',
        message:
          'Select an exact supported native XMI PTC source profile: ' + nativeXmiProfiles.join(', ') + '.',
        hint: 'An explicit profile is required;no native release fallback or semantic migration is applied.',
      },
    ]);
  return selected;
}
export const nativeXmiCapabilities = Object.freeze({
  coreMetamodelMapping: true,
  sourceBoundPreservation: true,
  passiveVendorExtensions: true,
  appliedProfiles: true as boolean,
  appliedProfileNativeVersions: Object.freeze(['2.5.1'] as const),
  uuidReconciliation: false,
  anonymousDefinitions: false,
  fullModelValidation: false,
  fullInterchangeConformance: false,
} as const);
export const nativeXmiCapabilitiesFor = (info: NativeXmiProfileInfo): typeof nativeXmiCapabilities =>
  info.umlVersion === '2.5.1'
    ? nativeXmiCapabilities
    : Object.freeze({ ...nativeXmiCapabilities, appliedProfiles: false });
export interface NativeXmiLimits {
  readonly maxBytes: number;
  readonly maxDepth: number;
  readonly maxElements: number;
  readonly maxXmlNodes: number;
}
export const nativeXmiDefaultLimits: NativeXmiLimits = Object.freeze({
  maxBytes: 16000000,
  maxDepth: 128,
  maxElements: 20000,
  maxXmlNodes: 200000,
});
export interface NativeXmiResource {
  readonly uri: string;
  readonly documentUri: string;
  readonly xml: string;
  readonly sourceName?: string;
}
export interface NativeXmiPropertyPreservation {
  readonly owner: UmlModelIdentity;
  readonly name: string;
  readonly values: readonly UmlModelAtom[];
  readonly reason: 'empty' | 'derived' | 'default' | 'opposite' | 'real-approximation';
}
export interface NativeXmiPreservation {
  readonly format: 'inkstick.native-xmi-preservation';
  readonly version: 1;
  readonly resources: readonly {
    readonly uri: string;
    readonly documentUri: string;
    readonly xmlSha256: string;
    readonly identities: readonly { readonly id: string; readonly xmlId: string }[];
    readonly elementOrder: readonly string[];
  }[];
  readonly properties: readonly NativeXmiPropertyPreservation[];
  readonly explicitLocalReferences: readonly {
    readonly owner: UmlModelIdentity;
    readonly name: string;
    readonly index: number;
  }[];
  readonly profileCarrier?: true;
  /** Source-bound carrier policy only;native roles/values remain primary XML. */
  readonly profileCarrierVersion?: 2;
  readonly profileValues?: readonly {
    readonly instance: UmlModelIdentity;
    readonly property: UmlModelIdentity;
    readonly values: readonly UmlModelAtom[];
    readonly reason: 'reference-spelling' | 'real-approximation';
  }[];
  readonly profileOrder?: {
    readonly instances: readonly UmlModelIdentity[];
    readonly bindings: readonly UmlModelIdentity[];
    readonly tags: readonly {
      readonly instance: UmlModelIdentity;
      readonly properties: readonly UmlModelIdentity[];
    }[];
  };
}
export interface NativeXmiExtension {
  readonly resource: string;
  readonly owner?: string;
  readonly xml: string;
  readonly namespaces: Readonly<Record<string, string>>;
  /** Conservative anchor: any canonical model change needs a decision. */
  readonly modelSha256: string;
}
export interface NativeXmiBundle {
  readonly format: 'inkstick.uml-xmi-bundle';
  readonly version: 1;
  readonly profile: NativeXmiProfileId;
  readonly resources: readonly NativeXmiResource[];
  readonly preservation?: NativeXmiPreservation;
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly capabilities: typeof nativeXmiCapabilities;
}
export interface NativeXmiOrigin {
  readonly resourceUri: string;
  readonly elementId: string;
  readonly path: string;
  readonly source: {
    readonly name: string;
    readonly offset: number;
    readonly line: number;
    readonly column: number;
  };
}
export interface NativeXmiImport {
  readonly model: UmlModelDocument;
  readonly profile: NativeXmiProfileId;
  readonly extensions: readonly NativeXmiExtension[];
  readonly origins: readonly NativeXmiOrigin[];
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly capabilities: typeof nativeXmiCapabilities;
  readonly identities?: NativeXmiIdentityReport;
}
export interface NativeXmiExportOptions {
  readonly profile: NativeXmiProfileId;
  readonly limits?: Partial<NativeXmiLimits>;
  readonly maxProfileSteps?: number;
  readonly completeApplications?: boolean;
  readonly lossMode?: 'strict' | 'allow';
  readonly extensions?: readonly NativeXmiExtension[];
  readonly extensionDecision?: 'reject' | 'preserve' | 'drop';
}

export interface NativeXmiImportOptions {
  readonly limits?: Partial<NativeXmiLimits>;
  readonly expandedProfiles?: boolean;
  readonly maxProfileSteps?: number;
  readonly completeApplications?: boolean;
  readonly identities?: NativeXmiIdentityOptions;
}
