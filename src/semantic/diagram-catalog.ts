import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { getUmlMetamodelCatalog, type MetamodelDefinition } from './catalog.js';
import { diagramCatalogSha256 } from './diagram-catalog-pin.js';
import {
  MetamodelSourceGraph,
  MetamodelSourceGraphError,
  type MetamodelGraphArtifact,
} from './metamodel-source-graph.js';
import { immutableData } from './immutable.js';

// OMG UML 2.5.1 Annex B.3 defines the abstract diagram model on top of
// DD 1.1 DI and DC. The published source files bind exact dated documents.
export const uml251DiagramCatalogProfile = 'uml-2.5.1-umldi-dd-1.1' as const;
export interface DiagramMetamodelConstraint {
  readonly source: string;
  readonly ref: string;
  readonly owner: string | null;
  readonly roles: readonly string[];
  readonly sourcePath: string;
  readonly specifications: readonly {
    readonly id: string | null;
    readonly languages: readonly (string | null)[];
    readonly bodies: readonly { readonly sha256: string; readonly characters: number }[];
  }[];
}
type GraphApi = Pick<MetamodelSourceGraph, keyof MetamodelSourceGraph>;
export interface UmlDiagramInterchangeCatalog extends GraphApi {
  readonly profile: typeof uml251DiagramCatalogProfile;
  readonly umlVersion: '2.5.1';
  readonly ddVersion: '1.1';
  readonly diagramConstraints: readonly DiagramMetamodelConstraint[];
  readonly fullDiagramInterchangeConformance: false;
  readonly fullModelValidation: false;
}
interface CatalogData {
  readonly schemaVersion: 1;
  readonly profile: typeof uml251DiagramCatalogProfile;
  readonly scope: 'source-metadata-only';
  readonly artifacts: readonly {
    readonly name: string;
    readonly url: string;
    readonly sha256: string;
    readonly records: readonly MetamodelDefinition[];
  }[];
  readonly referenceDocumentBindings: readonly {
    readonly referenceDocumentUri: string;
    readonly artifactDocumentUri: string;
    readonly sourceSha256: string;
  }[];
  readonly diagramConstraints: readonly DiagramMetamodelConstraint[];
}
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
let data: CatalogData | undefined, cached: UmlDiagramInterchangeCatalog | undefined;
/** Offline source metadata only. No model/diagram storage,rule execution or IO. */
export function getUmlDiagramInterchangeCatalog(
  profile: string = uml251DiagramCatalogProfile,
  options: { readonly maxSteps?: number } = {},
): UmlDiagramInterchangeCatalog {
  if (profile !== uml251DiagramCatalogProfile)
    throw new MetamodelSourceGraphError(
      'unsupported-profile',
      'Select the exact pinned UML2.5.1 UMLDI/DD1.1 metadata profile;earlier sources are not silently aliased.',
    );
  if (cached && options.maxSteps === undefined) return cached;
  if (!data) {
    const bytes = readFileSync(new URL('../../schema/semantic/umldi-2.5.1.catalog.json', import.meta.url));
    if (createHash('sha256').update(bytes).digest('hex') !== diagramCatalogSha256)
      throw new MetamodelSourceGraphError(
        'catalog-integrity',
        'Bundled UMLDI/DD metadata differs from its pinned source-fact projection.',
      );
    const parsed = JSON.parse(bytes.toString()) as CatalogData;
    if (
      parsed.schemaVersion !== 1 ||
      parsed.profile !== profile ||
      parsed.scope !== 'source-metadata-only' ||
      parsed.artifacts.length !== 3
    )
      throw new MetamodelSourceGraphError('catalog-integrity', 'Unexpected diagram metadata profile.');
    data = immutableData(parsed);
  }
  // DiagramElement and UMLDiagramElement refer to different dated UML
  // Element declarations. Keep both identities even when IDs are equal.
  const canonical = (url: string, sha256: string) => {
    const pin = data!.referenceDocumentBindings.find(
      (p) => p.artifactDocumentUri === url && p.sourceSha256 === sha256,
    );
    if (!pin)
      throw new MetamodelSourceGraphError('catalog-integrity', 'No exact source binding for ' + url + '.');
    return pin.referenceDocumentUri;
  };
  const artifacts: MetamodelGraphArtifact[] = data.artifacts.map((a) => ({
    ...a,
    documentUri: canonical(a.url, a.sha256),
  }));
  for (const version of ['2.5', '2.5.1']) {
    const native = getUmlMetamodelCatalog(version);
    for (const name of ['UML', 'PrimitiveTypes'] as const) {
      const source = native.sources.find((s) => s.name === name)!;
      artifacts.push({
        ...source,
        documentUri: canonical(source.url, source.sha256),
        records: native.definitions(undefined, name),
      });
    }
  }
  const graph = new MetamodelSourceGraph(artifacts, {
    defaultSource: artifacts.find((a) => a.name === 'UMLDI')!.documentUri,
    maxSteps: options.maxSteps,
    sourceBindings: data.referenceDocumentBindings,
  });
  const functions = Object.fromEntries(methods.map((name) => [name, graph[name].bind(graph)]));
  const result = immutableData({
    profile: uml251DiagramCatalogProfile,
    umlVersion: '2.5.1',
    ddVersion: '1.1',
    diagramConstraints: data.diagramConstraints,
    fullDiagramInterchangeConformance: false,
    fullModelValidation: false,
    sources: graph.sources,
    issues: graph.issues,
    defaultSource: graph.defaultSource,
    maxSteps: graph.maxSteps,
    capabilities: graph.capabilities,
    ...functions,
  }) as UmlDiagramInterchangeCatalog;
  if (options.maxSteps === undefined) cached = result;
  return result;
}
