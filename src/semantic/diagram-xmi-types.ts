import type { DiagramProfilePreservation, DiagramProfileWorkReport } from './diagram-xmi-profiles.js';
import { immutableData } from './immutable.js';
import type { NativeXmiLimits, NativeXmiOrigin, NativeXmiResource } from './xmi-types.js';
import type { SemanticDiagnostic } from './resources.js';
import { umlDiagramXmiProfile } from './diagram-xmi-options.js';
import type { UmlDiagramAtom, UmlDiagramDocument } from './diagram-resources.js';
import type { UmlModelIdentity } from './ownership.js';
import type { MetamodelSourceIdentity } from './metamodel-source-graph.js';

export interface DiagramXmiTrail {
  readonly field: string;
  readonly index: number;
}
export interface DiagramXmiAddress {
  readonly owner: UmlModelIdentity;
  readonly trail: readonly DiagramXmiTrail[];
}

export interface DiagramXmiPropertyPreservation extends DiagramXmiAddress {
  readonly property: MetamodelSourceIdentity;
  readonly values: readonly UmlDiagramAtom[];
  readonly reason: 'empty' | 'default' | 'derived' | 'opposite' | 'real-approximation' | 'association-end';
}

export interface DiagramXmiFieldSpellings extends DiagramXmiAddress {
  readonly fields: readonly { readonly property: MetamodelSourceIdentity; readonly name: string }[];
}

export const umlDiagramXmiCapabilities = immutableData({
  typedModelAndDiagramXml: true,
  structuredDcValues: true,
  sourceBoundPreservation: true,
  passiveVendorExtensions: true,
  appliedProfiles: false,
  uuidReconciliation: false,
  anonymousDefinitions: false,
  fullModelValidation: false,
  fullDiagramInterchangeConformance: false,
} as const);
export const umlDiagramXmiProfileCapabilities = immutableData({
  ...umlDiagramXmiCapabilities,
  appliedProfiles: true,
} as const);
export type UmlDiagramXmiCapabilities =
  typeof umlDiagramXmiCapabilities | typeof umlDiagramXmiProfileCapabilities;
export interface UmlDiagramXmiPreservation {
  readonly format: 'inkstick.diagram-xmi-preservation';
  readonly version: 1;
  readonly profiles?: DiagramProfilePreservation;
  readonly resources: readonly {
    readonly uri: string;
    readonly documentUri: string;
    readonly xmlSha256: string;
    readonly identities: readonly { readonly id: string; readonly xmlId: string }[];
  }[];
  readonly partitions: {
    readonly model: readonly { readonly uri: string; readonly elements: readonly string[] }[];
    readonly diagram: readonly { readonly uri: string; readonly elements: readonly string[] }[];
  };
  readonly spellings: readonly DiagramXmiFieldSpellings[];
  readonly properties: readonly DiagramXmiPropertyPreservation[];
  readonly inferred: readonly {
    readonly owner: UmlModelIdentity;
    readonly property: MetamodelSourceIdentity;
  }[];
  readonly explicitReferences: readonly (DiagramXmiAddress & {
    readonly property: MetamodelSourceIdentity;
    readonly indexes: readonly number[];
  })[];
}
export interface UmlDiagramXmiExtension {
  readonly resource: string;
  readonly owner?: string;
  readonly xml: string;
  readonly namespaces: Readonly<Record<string, string>>;
  readonly documentSha256: string;
}
export interface UmlDiagramXmiBundle {
  readonly format: 'inkstick.uml-diagram-xmi-bundle';
  readonly version: 1;
  readonly profile: typeof umlDiagramXmiProfile;
  readonly resources: readonly NativeXmiResource[];
  readonly preservation?: UmlDiagramXmiPreservation;
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly capabilities: UmlDiagramXmiCapabilities;
  readonly profileWork?: DiagramProfileWorkReport;
}
export interface UmlDiagramXmiExportOptions {
  readonly diagramProfiles?: true;
  readonly maxProfileSteps?: number;
  readonly completeApplications?: boolean;
  readonly profile: typeof umlDiagramXmiProfile;
  readonly limits?: Partial<NativeXmiLimits>;
  readonly maxSteps?: number;
  readonly lossMode?: 'strict' | 'allow';
  readonly extensions?: readonly UmlDiagramXmiExtension[];
  readonly extensionDecision?: 'reject' | 'preserve' | 'drop';
}
export interface UmlDiagramXmiImport {
  readonly document: UmlDiagramDocument;
  readonly profile: typeof umlDiagramXmiProfile;
  readonly extensions: readonly UmlDiagramXmiExtension[];
  readonly origins: readonly NativeXmiOrigin[];
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly capabilities: UmlDiagramXmiCapabilities;
  readonly profileWork?: DiagramProfileWorkReport;
}
export interface UmlDiagramXmiImportOptions {
  readonly diagramProfiles?: true;
  readonly expandedProfiles?: boolean;
  readonly maxProfileSteps?: number;
  readonly completeApplications?: boolean;
  readonly limits?: Partial<NativeXmiLimits>;
  readonly maxSteps?: number;
}
