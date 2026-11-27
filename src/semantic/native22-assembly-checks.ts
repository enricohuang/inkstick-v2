import {
  assembleUml22MetamodelWithWork,
  type Uml22MetamodelAssembly,
  type Uml22AssemblyReference,
  type Uml22AssemblyPending,
} from './native22-assembly.js';
import { getUml22SourceCatalog } from './native22-catalog.js';
import type { MetamodelSourceIdentity, MetamodelGraphEntry } from './metamodel-source-graph.js';
import { propertyRedefinitionConsistent } from './property-redefinition-traits.js';
import { redefinitionContextRelated } from './redefinition-context.js';
import { classifierAncestors } from './interface-queries.js';
import { immutableData } from './immutable.js';
import { SemanticDataError, type SemanticDiagnostic } from './resources.js';
export interface Uml22RedefinitionCheck {
  readonly stage: 'source' | 'result';
  readonly property: Uml22AssemblyReference;
  readonly redefined: Uml22AssemblyReference;
  readonly origins: readonly MetamodelSourceIdentity[];
  readonly nonLeaf: boolean;
  readonly contextByNativeProse: boolean;
  readonly typeConforms: boolean;
  readonly propertyConsistent: boolean;
  readonly contextInterpretation: '2.2-exists-context-exists-parent';
  readonly literalContextQueryConformance: false;
  readonly completeCompatibilityChecked: false;
}
export interface Uml22ConstraintSourceComparison {
  readonly result: string;
  readonly contributors: readonly {
    readonly source: MetamodelSourceIdentity;
    readonly bodyHashes: readonly string[];
    readonly languages: readonly string[];
  }[];
  readonly sourceVectors: 'identical' | 'different' | 'missing';
  readonly copiedSpecifications: readonly string[];
  readonly specificationCombinationRequired: boolean;
  readonly logicalCompatibilityChecked: false;
  readonly semanticEquivalenceProved: false;
}
export interface Uml22AssemblyInspection {
  readonly format: 'inkstick.uml22-assembly-checks';
  readonly version: 1;
  readonly nativeVersion: '2.2';
  readonly level: string;
  readonly status: 'inconclusive' | 'invalid';
  readonly selectedStaticPredicates: 'pass-facet' | 'invalid';
  readonly redefinitions: readonly Uml22RedefinitionCheck[];
  readonly constraints: readonly Uml22ConstraintSourceComparison[];
  readonly sourceQueryBindings: readonly {
    readonly query: MetamodelSourceIdentity;
    readonly bodySha256: string;
    readonly interpretation:
      'property-consistency' | 'context-exists-exists' | 'required-source-disposition';
  }[];
  readonly queryBindingIssues: readonly SemanticDiagnostic[];
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly pendingRequired: readonly Uml22AssemblyPending[];
  readonly sourceSnapshotsRetained: true;
  readonly nativeModelAdmission: false;
  readonly fullPackageMergeSemantics: false;
  readonly fullNativeVersionConformance: false;
}
interface View {
  ref: Uml22AssemblyReference;
  kind: string;
  facts: Readonly<Record<string, string>>;
  owner?: Uml22AssemblyReference;
  refs(field: string): readonly Uml22AssemblyReference[];
  origins: readonly MetamodelSourceIdentity[];
}
const key = (r: Uml22AssemblyReference) =>
  'result' in r ? 'result:' + r.result : JSON.stringify([r.source, r.ref]);
const I = 'https://www.omg.org/spec/UML/20080501/Infrastructure.xmi',
  S = 'https://www.omg.org/spec/UML/20080501/Superstructure.xmi';
/**
 * UML 2.2 Infrastructure §11.9.3 General Constraint 8 requires
 * compatible redefinitions. Check the selected native Property facts
 * with the prose context interpretation and report the original query
 * and complete compatibility obligations alongside those checks.
 */
export function inspectUml22Assembly(
  level: string,
  options: { readonly profile?: string; readonly maxSteps?: number; readonly maxNodes?: number } = {},
): Uml22AssemblyInspection {
  const maxSteps = options.maxSteps ?? 1000000;
  let steps = 0;
  const spend = () => {
    if (++steps > maxSteps)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'inconclusive',
          code: 'native22-checks-budget',
          path: '/level',
          message: 'Shared native2.2assembly/check budget exhausted.',
          hint: 'Increase the positive bound;no partial check report was returned.',
        },
      ]);
  };
  const a = assembleUml22MetamodelWithWork(level, options, spend),
    c = getUml22SourceCatalog(),
    raw = new Map<string, MetamodelGraphEntry>(),
    children = new Map<string, MetamodelGraphEntry[]>(),
    views = new Map<string, View>();
  for (const source of c.sources)
    for (const entry of c.definitions(source.documentUri)) {
      spend();
      raw.set(key(entry.identity), entry);
      if (entry.definition.owner) {
        const id = key({ source: entry.identity.source, ref: entry.definition.owner }),
          owned = children.get(id) ?? [];
        owned.push(entry);
        children.set(id, owned);
      }
    }
  const recovered = new Map(a.sourceTypeReconstructions.map((r) => [key(r.property), r.type]));
  const view = (ref: Uml22AssemblyReference): View => {
    spend();
    const id = key(ref),
      cached = views.get(id);
    if (cached) return cached;
    let result: View;
    if ('result' in ref) {
      const n = a.nodes.find((n) => n.id === ref.result);
      if (!n) throw new Error('Missing internal assembly target.');
      result = {
        ref,
        kind: n.kind,
        facts: n.facts,
        ...(n.owner ? { owner: { result: n.owner } } : {}),
        refs: (field) => {
          spend();
          return n.references[field] ?? [];
        },
        origins: n.origins,
      };
    } else {
      const e = raw.get(id)!,
        d = e.definition;
      result = {
        ref,
        kind: d.kind,
        facts: d.facts ?? {},
        ...(d.owner ? { owner: { source: ref.source, ref: d.owner } } : {}),
        refs: (field) => {
          spend();
          const values = (d.references?.[field] ?? []).map((r) => c.definition(r, ref.source).identity);
          return field === 'type' && !values.length && recovered.has(id) ? [recovered.get(id)!] : values;
        },
        origins: [ref],
      };
    }
    views.set(id, result);
    return result;
  };
  const parents = (id: string) =>
    view(views.get(id)!.ref)
      .refs('superClass')
      .map((r) => {
        const v = view(r);
        return key(v.ref);
      });
  const ancestors = (v: View) =>
    classifierAncestors(key(v.ref), {
      parents,
      spend,
      cycle: () =>
        new SemanticDataError([
          {
            severity: 'error',
            category: 'invalid-model',
            code: 'native22-checks-generalization-cycle',
            path: '',
            message: 'Native source/result classifier hierarchy is cyclic.',
            hint: 'Preserve source identity and resolve the native hierarchy.',
          },
        ]),
    });
  const conforms = (left: Uml22AssemblyReference, right: Uml22AssemblyReference) => {
    const l = view(left),
      r = view(right);
    return key(l.ref) === key(r.ref) || ancestors(l).has(key(r.ref));
  };
  const selected = a.nodes.filter(
      (n) =>
        n.kind === 'Property' &&
        n.origins.length > 1 &&
        (n.references.redefinedProperty?.length ?? 0) > 0,
    ),
    activeSources = new Set(selected.flatMap((n) => n.origins.map((o) => o.source)));
  const bindings: Uml22AssemblyInspection['sourceQueryBindings'][number][] = [],
    queryBindingIssues: SemanticDiagnostic[] = [];
  for (const [source, prefix] of [
    [I, 'Core-Constructs'],
    [S, 'Classes-Kernel'],
  ] as const)
    for (const [name, hash, interpretation] of [
      [
        'Property-isConsistentWith',
        '285368e296fcbec4b05e75530fcd08adfb7e8b90cecb5cb2ba8f3b6e0303b4b6',
        'property-consistency',
      ],
      [
        'RedefinableElement-isRedefinitionContextValid',
        source === I
          ? 'ed43566ee45895bd25e98bd66f8f3e09d237a3be5f45c80d2d71c3951834a463'
          : '2e14cf8db4ce5ffd74306cea9237876b41d3ca60db9d4c077247bff61f8276c2',
        source === I ? 'context-exists-exists' : 'required-source-disposition',
      ],
    ] as const) {
      if (!activeSources.has(source)) continue;
      const query = { source, ref: prefix + '-' + name },
        entry = c.definition(query),
        queue = [entry];
      let bound = false;
      for (let at = 0; at < queue.length; at++) {
        spend();
        const n = queue[at]!;
        if (n.definition.bodyHashes?.includes(hash)) bound = true;
        queue.push(...(children.get(key(n.identity)) ?? []));
      }
      if (!bound)
        throw new SemanticDataError([
          {
            severity: 'error',
            category: 'unsupported-capability',
            code: 'native22-query-binding-unavailable',
            path: entry.definition.sourcePath,
            message: 'Pinned native query body no longer matches its adapter.',
            hint: 'Recover the exact native source;no formula was substituted.',
          },
        ]);
      bindings.push({ query, bodySha256: hash, interpretation });
      if (interpretation === 'required-source-disposition')
        queryBindingIssues.push({
          severity: 'error',
          category: 'unsupported-capability',
          code: 'native22-context-source-expression-invalid',
          path: entry.definition.sourcePath,
          resourceUri: source,
          elementId: query.ref,
          message:
            'The published Kernel context expression has an unmatched parenthesis and includes(collection),while native prose and Infrastructure use at least one parent match.',
          hint: 'Keep the literal source defect/disposition open. The separate prose predicate does not establish literal query conformance.',
        });
    }
  const decisions: Uml22RedefinitionCheck[] = [],
    diagnostics: SemanticDiagnostic[] = [];
  const check = (property: View, redefined: View, stage: 'source' | 'result') => {
    spend();
    const lower = (n: View) => n.facts.lower ?? '1',
      derived = (n: View) => n.facts.isDerived === 'true',
      composite = (n: View) => n.facts.isComposite === 'true',
      left = property.refs('type')[0],
      right = redefined.refs('type')[0];
    if (!property.owner || !redefined.owner || !left || !right)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'inconclusive',
          code: 'native22-redefinition-facts-unavailable',
          path: '',
          message: 'A selected native Property lacks owner/type facts.',
          hint: 'Recover exact source facts;no type/context is inferred from names.',
        },
      ]);
    const context = view(property.owner),
      target = view(redefined.owner),
      contextByNativeProse = redefinitionContextRelated(
        [key(context.ref)],
        [key(target.ref)],
        { ancestors: (id) => [...ancestors(views.get(id)!)], spend },
        'any',
      ),
      typeConforms = conforms(left, right),
      nonLeaf = redefined.facts.isLeaf !== 'true';
    const propertyConsistent = propertyRedefinitionConsistent(
      '2.2',
      { lower: lower(redefined), derived: derived(redefined), composite: composite(redefined) },
      { lower: lower(property), derived: derived(property), composite: composite(property) },
      typeConforms,
    );
    const decision: Uml22RedefinitionCheck = {
      stage,
      property: property.ref,
      redefined: redefined.ref,
      origins: property.origins,
      nonLeaf,
      contextByNativeProse,
      typeConforms,
      propertyConsistent,
      contextInterpretation: '2.2-exists-context-exists-parent',
      literalContextQueryConformance: false,
      completeCompatibilityChecked: false,
    };
    decisions.push(decision);
    if (!nonLeaf || !contextByNativeProse || !propertyConsistent) {
      const origin = raw.get(key(property.origins[0]!))!;
      diagnostics.push({
        severity: 'error',
        category: 'invalid-model',
        code: 'native22-redefinition-static-predicate',
        path: origin.definition.sourcePath,
        resourceUri: origin.identity.source,
        elementId: origin.identity.ref,
        message: 'Selected native2.2static redefinition predicates fail.',
        hint: 'Resolve the exact native context/type/multiplicity/characteristic facts;source query defects remain a separate disposition.',
      });
    }
  };
  for (const n of selected) {
    for (const origin of n.origins) {
      const p = view(origin);
      for (const target of p.refs('redefinedProperty')) check(p, view(target), 'source');
    }
    for (const target of n.references.redefinedProperty ?? [])
      check(view({ result: n.id }), view(target), 'result');
  }
  const constraints: Uml22ConstraintSourceComparison[] = a.nodes
    .filter((n) => n.kind === 'Constraint' && n.origins.length > 1)
    .map((n) => {
      spend();
      const contributors = n.origins.map((source) => {
          const d = raw.get(key(source))!.definition;
          return { source, bodyHashes: d.bodyHashes ?? [], languages: d.languages ?? [] };
        }),
        copiedSpecifications = a.nodes
          .filter((child) => child.owner === n.id && child.role === 'specification')
          .map((child) => child.id),
        sourceVectors = contributors.some((v) => !v.bodyHashes.length)
          ? ('missing' as const)
          : new Set(contributors.map((v) => JSON.stringify([v.languages, v.bodyHashes]))).size === 1
            ? ('identical' as const)
            : ('different' as const);
      return {
        result: n.id,
        contributors,
        sourceVectors,
        copiedSpecifications,
        specificationCombinationRequired: copiedSpecifications.length !== 1,
        logicalCompatibilityChecked: false,
        semanticEquivalenceProved: false,
      };
    });
  return immutableData({
    format: 'inkstick.uml22-assembly-checks',
    version: 1,
    nativeVersion: '2.2',
    level,
    status: diagnostics.length ? 'invalid' : 'inconclusive',
    selectedStaticPredicates: diagnostics.length ? 'invalid' : 'pass-facet',
    redefinitions: decisions,
    constraints,
    sourceQueryBindings: bindings,
    queryBindingIssues,
    diagnostics: [...diagnostics, ...queryBindingIssues],
    pendingRequired: a.pendingRequired,
    sourceSnapshotsRetained: true,
    nativeModelAdmission: false,
    fullPackageMergeSemantics: false,
    fullNativeVersionConformance: false,
  });
}
