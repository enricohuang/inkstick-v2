import { inspectUml22Assembly, type Uml22AssemblyInspection } from './native22-assembly-checks.js';
import { assembleUml22Metamodel, type Uml22MetamodelAssembly } from './native22-assembly.js';
import { z } from 'zod';
import { getUml22SourceCatalog, uml22SourceCatalogProfile } from './native22-catalog.js';
import {
  MetamodelSourceGraphError,
  type MetamodelGraphEntry,
  type MetamodelSourceReference,
  type MetamodelSourceIdentity,
  type QualifiedMetamodelProperty,
} from './metamodel-source-graph.js';
import { readSemanticJson, SemanticDataError, type SemanticDiagnostic } from './resources.js';
import { assertPassiveDiagramData } from './diagram-resources.js';
import { immutableData } from './immutable.js';
const ref = z.union([
  z.string().min(1),
  z.strictObject({ source: z.string().min(1), ref: z.string().min(1) }),
]);
const classifier = z.union([
  z.strictObject({ kind: z.literal('classifier'), reference: ref }),
  z.strictObject({
    kind: z.literal('classifier'),
    name: z.string().min(1),
    source: z.string().min(1).optional(),
  }),
]);
const querySchema = z.strictObject({
  format: z.literal('inkstick.uml-source-query'),
  version: z.literal(1),
  profile: z.string(),
  query: z.union([
    z.strictObject({ kind: z.literal('assembly-checks'), level: z.enum(['L0', 'L1', 'L2', 'L3', 'LM']) }),
    z.strictObject({ kind: z.literal('assembly'), level: z.enum(['L0', 'L1', 'L2', 'L3', 'LM']) }),
    classifier,
    z.strictObject({ kind: z.literal('property'), reference: ref }),
    z.strictObject({ kind: z.literal('definition'), reference: ref }),
    z.strictObject({ kind: z.literal('declarations'), source: z.string().min(1) }),
    z.strictObject({
      kind: z.literal('levels'),
      level: z.enum(['L0', 'L1', 'L2', 'L3', 'LM']).optional(),
    }),
    z.strictObject({ kind: z.literal('dependencies') }),
    z.strictObject({ kind: z.literal('summary') }),
  ]),
});
export type UmlMetamodelSourceQuery = z.infer<typeof querySchema>;
export interface UmlMetamodelSourceInspection {
  readonly format: 'inkstick.uml-source-inspection';
  readonly version: 1;
  readonly status: 'partial' | 'rejected' | 'inconclusive';
  readonly nativeConformance: 'unverified';
  readonly fullModelValidation: false;
  readonly metadataOnly: true;
  readonly profile?: typeof uml22SourceCatalogProfile;
  readonly facets: readonly {
    readonly id: 'source-metadata' | 'source-assembly-checks';
    readonly status: 'pass-facet' | 'rejected' | 'inconclusive';
  }[];
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly sources?: ReturnType<typeof getUml22SourceCatalog>['sources'];
  readonly sourceCounts?: Readonly<Record<string, number>>;
  readonly classifier?: {
    readonly declaration: MetamodelGraphEntry;
    readonly parents: readonly MetamodelSourceIdentity[];
    readonly properties: readonly QualifiedMetamodelProperty[];
  };
  readonly assembly?: Uml22MetamodelAssembly;
  readonly assemblyChecks?: Uml22AssemblyInspection;
  readonly property?: QualifiedMetamodelProperty;
  readonly definition?: MetamodelGraphEntry;
  readonly declarations?: readonly MetamodelGraphEntry[];
  readonly levels?: ReturnType<typeof getUml22SourceCatalog>['levels'];
  readonly dependencies?: ReturnType<typeof getUml22SourceCatalog>['dependencies'];
  readonly semanticPackageMergeImplemented: false;
  readonly runtimeAssembledModelAdmission: false;
  readonly fullNativeVersionConformance: false;
}
const issue = (
  code: string,
  message: string,
  path = '',
  category: SemanticDiagnostic['category'] = 'malformed-transport',
): never => {
  throw new SemanticDataError([
    {
      severity: 'error',
      category,
      code,
      message,
      path,
      hint: 'Use the exact source profile and qualified declaration. No source URI is fetched and unmerged packages are not assembled implicitly.',
    },
  ]);
};
/** Dispatch passive source metadata and selected UML 2.2 assembly queries. */
export function inspectUmlMetamodelSource(
  input: unknown,
  options: { readonly sourceName?: string; readonly maxSteps?: number } = {},
): UmlMetamodelSourceInspection {
  const base = {
    format: 'inkstick.uml-source-inspection',
    version: 1,
    nativeConformance: 'unverified',
    fullModelValidation: false,
    metadataOnly: true,
    semanticPackageMergeImplemented: false,
    runtimeAssembledModelAdmission: false,
    fullNativeVersionConformance: false,
  } as const;
  try {
    const value = readSemanticJson(input, options);
    assertPassiveDiagramData(value);
    const parsed = querySchema.safeParse(value);
    if (!parsed.success)
      throw new SemanticDataError(
        parsed.error.issues.map((e) => ({
          severity: 'error',
          category: 'malformed-transport',
          code: 'source-query-shape',
          path: '/' + e.path.map((v) => String(v).replaceAll('~', '~0').replaceAll('/', '~1')).join('/'),
          message: e.message,
          hint: 'Supply an explicit passive inkstick.uml-source-query/version1 object.',
          ...(options.sourceName ? { source: { name: options.sourceName } } : {}),
        })),
      );
    const request = parsed.data,
      c = getUml22SourceCatalog({ profile: request.profile, maxSteps: options.maxSteps }),
      q = request.query;
    let result: Partial<UmlMetamodelSourceInspection> = {};
    let cost = 1;
    if (q.kind === 'assembly-checks') {
      const assemblyChecks = inspectUml22Assembly(q.level, { maxSteps: options.maxSteps });
      return immutableData({
        ...base,
        status: assemblyChecks.status === 'invalid' ? 'rejected' : 'inconclusive',
        profile: uml22SourceCatalogProfile,
        facets: [
          { id: 'source-metadata', status: 'pass-facet' },
          {
            id: 'source-assembly-checks',
            status: assemblyChecks.status === 'invalid' ? 'rejected' : 'inconclusive',
          },
        ],
        diagnostics: assemblyChecks.diagnostics,
        sources: c.sources,
        sourceCounts: c.sourceCounts,
        assemblyChecks,
      });
    }
    if (q.kind === 'assembly') {
      result = { assembly: assembleUml22Metamodel(q.level, { maxSteps: options.maxSteps }) };
    } else if (q.kind === 'classifier') {
      let reference: MetamodelSourceReference;
      if ('reference' in q) reference = q.reference;
      else {
        const matches = c.sources
          .filter((s) => q.source === undefined || s.documentUri === q.source)
          .flatMap((s) => c.metaclasses(s.documentUri))
          .filter((d) => d.definition.facts?.name === q.name);
        if (matches.length !== 1)
          issue(
            'source-classifier-name-unavailable',
            'Name ' +
              q.name +
              ' selects ' +
              matches.length +
              ' unmerged declarations;select an exact qualified reference.',
            '/query/name',
            'unsupported-capability',
          );
        reference = matches[0]!.identity;
      }
      const declaration = c.metaclass(reference),
        parents = c.allParents(declaration.identity),
        properties = c.properties(declaration.identity);
      result = { classifier: { declaration, parents, properties } };
      cost += parents.length + properties.length;
    } else if (q.kind === 'property') result = { property: c.propertyById(q.reference) };
    else if (q.kind === 'definition') result = { definition: c.definition(q.reference) };
    else if (q.kind === 'declarations') {
      const declarations = c.definitions(q.source);
      result = { declarations };
      cost += declarations.length;
    } else if (q.kind === 'levels') {
      const levels = c.levels.filter((l) => q.level === undefined || l.level === q.level);
      result = { levels };
      cost += levels.reduce((n, l) => n + l.mergeClosure.length + l.dependencyClosure.length, 0);
    } else if (q.kind === 'dependencies') {
      result = { dependencies: c.dependencies };
      cost += c.dependencies.length;
    } else cost += c.sources.length;
    if (cost > c.maxSteps)
      issue(
        'source-query-budget-exhausted',
        'Source query exhausted its bounded result work.',
        '/query',
        'inconclusive',
      );
    return immutableData({
      ...base,
      status: 'partial',
      profile: uml22SourceCatalogProfile,
      facets: [{ id: 'source-metadata', status: 'pass-facet' }],
      diagnostics: [],
      sources: c.sources,
      sourceCounts: c.sourceCounts,
      ...result,
    });
  } catch (error) {
    let diagnostics: readonly SemanticDiagnostic[];
    if (error instanceof SemanticDataError) diagnostics = error.diagnostics;
    else if (error instanceof MetamodelSourceGraphError) {
      const category: SemanticDiagnostic['category'] =
        error.category === 'inconclusive'
          ? 'inconclusive'
          : ['invalid-budget', 'invalid-reference'].includes(error.code)
            ? 'malformed-transport'
            : 'unsupported-capability';
      diagnostics = [
        {
          severity: 'error',
          category,
          code: 'source-' + error.code,
          path: error.identities[0] ? error.identities[0].source + '#' + error.identities[0].ref : '',
          message: error.message,
          hint: 'Select the exact qualified native declaration and positive work budget;source reflection is separate from assembled native model semantics.',
          ...(options.sourceName ? { source: { name: options.sourceName } } : {}),
        },
      ];
    } else throw error;
    const status = diagnostics.every((d) => d.category === 'inconclusive') ? 'inconclusive' : 'rejected';
    return immutableData({ ...base, status, facets: [{ id: 'source-metadata', status }], diagnostics });
  }
}
