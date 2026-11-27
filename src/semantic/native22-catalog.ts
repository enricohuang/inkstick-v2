import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  MetamodelSourceGraph,
  MetamodelSourceGraphError,
  type MetamodelGraphArtifact,
  type MetamodelSourceIdentity,
} from './metamodel-source-graph.js';
import { immutableData } from './immutable.js';
import { native22CatalogSha256 } from './native22-catalog-pin.js';
export const uml22SourceCatalogProfile = 'uml-2.2-ptc-2008-05-unmerged-source' as const;
export interface Uml22SourceLevel {
  readonly level: string;
  readonly root: MetamodelSourceIdentity;
  readonly declaredNamespaceTags: readonly string[];
  readonly directMergeTargets: readonly MetamodelSourceIdentity[];
  readonly mergeClosure: readonly MetamodelSourceIdentity[];
  readonly dependencyClosure: readonly MetamodelSourceIdentity[];
}
export interface Uml22SourceDependency {
  readonly relationship: MetamodelSourceIdentity;
  readonly kind: 'merge' | 'import';
  readonly receiver: MetamodelSourceIdentity;
  readonly target: MetamodelSourceIdentity;
  readonly originalTargetSpelling: string;
  readonly targetBindingId: string | null;
}
export interface Uml22SourceCatalog extends Pick<MetamodelSourceGraph, keyof MetamodelSourceGraph> {
  readonly profile: typeof uml22SourceCatalogProfile;
  readonly nativeVersion: '2.2';
  readonly metadataOnly: true;
  readonly levels: readonly Uml22SourceLevel[];
  readonly dependencies: readonly Uml22SourceDependency[];
  readonly sourceCounts: Readonly<Record<string, number>>;
  readonly semanticPackageMergeImplemented: false;
  readonly runtimeAssembledModelAdmission: false;
  readonly fullNativeVersionConformance: false;
  readonly fullProgramComplete: false;
}
interface Data {
  readonly schemaVersion: 1;
  readonly scope: 'unmerged-source-metadata-only';
  readonly profile: typeof uml22SourceCatalogProfile;
  readonly nativeVersion: '2.2';
  readonly artifacts: readonly MetamodelGraphArtifact[];
  readonly referenceDocumentBindings: readonly {
    readonly referenceDocumentUri: string;
    readonly artifactDocumentUri: string;
  }[];
  readonly levels: readonly Uml22SourceLevel[];
  readonly dependencies: readonly Uml22SourceDependency[];
  readonly counts: Readonly<Record<string, number>>;
}
let data: Data | undefined, cached: Uml22SourceCatalog | undefined;
const methods = [
  'identity',
  'definitions',
  'definition',
  'metaclasses',
  'classifiers',
  'metaclass',
  'requireConcreteMetaclass',
  'directParents',
  'allParents',
  'isSubtypeOf',
  'propertyById',
  'properties',
  'property',
  'associationEnds',
] as const;
/**
 * Reflect the unmerged CMOF documents from OMG UML 2.2 (formal/09-02-04
 * and formal/09-02-02). The dated delivery URLs and logical reference
 * documents differ for the Infrastructure and Superstructure artifacts.
 * Resolve the pinned reference bindings, independently of download location.
 */
export function getUml22SourceCatalog(
  options: { readonly profile?: string; readonly maxSteps?: number } = {},
): Uml22SourceCatalog {
  if (options.profile !== undefined && options.profile !== uml22SourceCatalogProfile)
    throw new MetamodelSourceGraphError(
      'unsupported-profile',
      'Select the exact native2.2unmerged source profile.',
    );
  if (cached && options.maxSteps === undefined) return cached;
  if (!data) {
    const bytes = readFileSync(
      new URL('../../schema/semantic/uml-2.2-unmerged.catalog.json', import.meta.url),
    );
    if (createHash('sha256').update(bytes).digest('hex') !== native22CatalogSha256)
      throw new MetamodelSourceGraphError(
        'catalog-integrity',
        'Native2.2source facts differ from the reviewed projection.',
      );
    const parsed = JSON.parse(bytes.toString()) as Data;
    if (
      parsed.schemaVersion !== 1 ||
      parsed.profile !== uml22SourceCatalogProfile ||
      parsed.scope !== 'unmerged-source-metadata-only' ||
      parsed.nativeVersion !== '2.2' ||
      parsed.artifacts.length !== 7
    )
      throw new MetamodelSourceGraphError('catalog-integrity', 'Unexpected native2.2source profile.');
    data = immutableData(parsed);
  }
  const defaultSource = data.artifacts.find((a) => a.name === 'UML')!.documentUri,
    graph = new MetamodelSourceGraph(data.artifacts, {
      defaultSource,
      maxSteps: options.maxSteps,
      sourceBindings: data.referenceDocumentBindings,
      artifactDocumentAliases: false,
    });
  const api = Object.fromEntries(methods.map((method) => [method, graph[method].bind(graph)]));
  const result = immutableData({
    profile: uml22SourceCatalogProfile,
    nativeVersion: '2.2',
    metadataOnly: true,
    sources: graph.sources,
    issues: graph.issues,
    defaultSource: graph.defaultSource,
    maxSteps: graph.maxSteps,
    capabilities: graph.capabilities,
    levels: data.levels,
    dependencies: data.dependencies,
    sourceCounts: data.counts,
    semanticPackageMergeImplemented: false,
    runtimeAssembledModelAdmission: false,
    fullNativeVersionConformance: false,
    fullProgramComplete: false,
    ...api,
  }) as Uml22SourceCatalog;
  if (options.maxSteps === undefined) cached = result;
  return result;
}
