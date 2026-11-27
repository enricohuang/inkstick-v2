import { getUml22SourceCatalog, type Uml22SourceCatalog } from './native22-catalog.js';
import { type MetamodelSourceIdentity, type MetamodelGraphEntry } from './metamodel-source-graph.js';
import { packageMergeOrder } from './package-merge-graph.js';
import {
  expandPackageMergeTree,
  type PackageMergeCopyNode,
  type PackageMergeExpansionGraph,
} from './package-merge-expansion-graph.js';
import { normalizePackageMergeSpecifics } from './package-merge-specific.js';
import {
  source22PackageMergeCharacteristics,
  mergePackageMultiplicityTraits,
  type PackageMergeTraits,
} from './package-merge-traits.js';
import { selectPackageMergeType, type PackageMergeTypeSelection } from './package-merge-types.js';
import { immutableData } from './immutable.js';
import { SemanticDataError, type SemanticDiagnostic } from './resources.js';
export const uml22AssemblyProfile = 'uml-2.2-ptc-2008-05-package-assembly' as const;
export type Uml22AssemblyReference =
  { readonly result: string } | { readonly source: string; readonly ref: string };
export interface Uml22AssemblyNode {
  readonly id: string;
  readonly kind: string;
  readonly name?: string;
  readonly owner?: string;
  readonly role?: string;
  readonly origins: readonly MetamodelSourceIdentity[];
  readonly facts: Readonly<Record<string, string>>;
  readonly references: Readonly<Record<string, readonly Uml22AssemblyReference[]>>;
  readonly bodyHashes: readonly string[];
}
export interface Uml22AssemblyPending {
  readonly code: string;
  readonly rule: string;
  readonly origins: readonly MetamodelSourceIdentity[];
  readonly message: string;
}
export interface Uml22SourceTypeReconstruction {
  readonly property: MetamodelSourceIdentity;
  readonly type: MetamodelSourceIdentity;
  readonly sourceUrl: string;
  readonly sourceSha256: string;
  readonly clause: string;
}
export interface Uml22MetamodelAssembly {
  readonly format: 'inkstick.uml22-metamodel-assembly';
  readonly version: 1;
  readonly profile: typeof uml22AssemblyProfile;
  readonly nativeVersion: '2.2';
  readonly level: string;
  readonly root: string;
  readonly status: 'constructed-partial-assembly';
  readonly nodes: readonly Uml22AssemblyNode[];
  readonly sourceToResult: readonly {
    readonly source: MetamodelSourceIdentity;
    readonly result: string;
  }[];
  readonly typeResolutions: readonly {
    readonly result: string;
    readonly selection: PackageMergeTypeSelection;
  }[];
  readonly pendingRequired: readonly Uml22AssemblyPending[];
  readonly sourceTypeReconstructions: readonly Uml22SourceTypeReconstruction[];
  readonly topologyChecked: true;
  readonly structuralTransformationsImplemented: true;
  readonly sourceSnapshotsRetained: true;
  readonly nativeModelAdmission: false;
  readonly fullPackageMergeSemantics: false;
  readonly fullNativeVersionConformance: false;
}
const key = (id: MetamodelSourceIdentity) => JSON.stringify([id.source, id.ref]);
const infrastructure = 'https://www.omg.org/spec/UML/20080501/Infrastructure.xmi';
const superstructure = 'https://www.omg.org/spec/UML/20080501/Superstructure.xmi';
/**
 * Each listed XMI omission has direct evidence in the UML 2.2
 * Infrastructure or Superstructure specification. The clause, exact
 * property identity and source digest stay with the reconstructed type.
 */
const sourceTypeReconstructions: readonly Uml22SourceTypeReconstruction[] = [
  ...[
    ['Core-Constructs-Operation-ownedParameter', 'Core-Constructs-Parameter', '11.8 Figure11.25'],
    ['Core-Constructs-Operation-raisedException', 'Core-Constructs-Type', '11.8.2'],
    ['Profiles-ExtensionEnd-lower', 'Core-PrimitiveTypes-Integer', '13.1.3'],
  ].map(([property, type, clause]) => ({
    property: { source: infrastructure, ref: property! },
    type: { source: infrastructure, ref: type! },
    clause: clause!,
    sourceUrl: 'https://www.omg.org/spec/UML/2.2/Infrastructure/PDF',
    sourceSha256: 'd2a34e95cd08174a6697150569a507f9fc40b7e081aa69712a55eb02876e3a01',
  })),
  {
    property: { source: superstructure, ref: 'Actions-IntermediateActions-SendObjectAction-request' },
    type: { source: superstructure, ref: 'Actions-BasicActions-InputPin' },
    clause: '11.3.44',
    sourceUrl: 'https://www.omg.org/spec/UML/2.2/Superstructure/PDF',
    sourceSha256: 'a40826d804fad054875bae5c061e27e55c55b5a2ef83c1181931572bc91a3626',
  },
];

/** UML 2.2 Infrastructure §11.9.3 Enumeration T1 preserves receiver order.
 * Common literals alone must occur in the same relative order (EnumerationC1). */
export function mergeUml22EnumerationLiterals(
  receiving: readonly string[],
  merged: readonly string[],
  spend: () => void = () => {},
): readonly string[] {
  const a = new Set(receiving),
    b = new Set(merged);
  for (const id of [...receiving, ...merged]) spend();
  if (
    a.size !== receiving.length ||
    b.size !== merged.length ||
    JSON.stringify(receiving.filter((id) => b.has(id))) !==
      JSON.stringify(merged.filter((id) => a.has(id)))
  )
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'invalid-model',
        code: 'native22-enumeration-order',
        path: '',
        message: 'Matching UML2.2Enumeration literals must have the same relative order.',
        hint: 'Preserve receiving order and append nonmatching merged literals.',
      },
    ]);
  return immutableData([...receiving, ...merged.filter((id) => !a.has(id))]);
}
interface Frame {
  readonly id: string;
  readonly tree: PackageMergeCopyNode;
  readonly parent?: Frame;
  readonly role?: string;
  children: Frame[];
  scope: Map<string, Frame[]>;
}
/** Assemble a structural candidate from the UML 2.2 source declarations.
 * Every unproved compatibility/characteristic obligation remains explicit. */
export function assembleUml22Metamodel(
  level: string,
  options: { readonly profile?: string; readonly maxSteps?: number; readonly maxNodes?: number } = {},
): Uml22MetamodelAssembly {
  return assembleUml22MetamodelWithWork(level, options, () => {});
}
/** Internal shared accounting for assembly followed by source-native checks. */
export function assembleUml22MetamodelWithWork(
  level: string,
  options: { readonly profile?: string; readonly maxSteps?: number; readonly maxNodes?: number },
  consumeWork: () => void,
): Uml22MetamodelAssembly {
  const c = getUml22SourceCatalog(),
    entry = c.levels.find((l) => l.level === level),
    maxSteps = options.maxSteps ?? 1000000,
    maxNodes = options.maxNodes ?? 20000;
  const fail = (
    code: string,
    message: string,
    id?: string,
    category: SemanticDiagnostic['category'] = 'unsupported-capability',
  ): never => {
    const d = id ? sources.get(id) : undefined;
    throw new SemanticDataError([
      {
        severity: 'error',
        category,
        code,
        message,
        path: d?.definition.sourcePath ?? '',
        resourceUri: d?.identity.source,
        elementId: d?.identity.ref,
        hint: 'Keep the original native2.2source and resolve this exact merge obligation;no partial candidate was published.',
      },
    ]);
  };
  const sources = new Map<string, MetamodelGraphEntry>(),
    owned = new Map<string, string[]>(),
    roles = new Map<string, string>(),
    pending: Uml22AssemblyPending[] = [];
  let steps = 0;
  if (options.profile !== undefined && options.profile !== uml22AssemblyProfile)
    fail('native22-assembly-profile', 'Select the exact native2.2assembly profile.');
  for (const [name, value] of Object.entries({ maxSteps, maxNodes }))
    if (!Number.isSafeInteger(value) || value < 1)
      fail(
        'native22-assembly-limit',
        name + ' must be a positive safe integer.',
        undefined,
        'malformed-transport',
      );
  if (!entry)
    fail('native22-assembly-level', 'Select L0,L1,L2,L3 or LM.', undefined, 'malformed-transport');
  const spend = (id?: string) => {
    consumeWork();
    if (++steps > maxSteps)
      fail('native22-assembly-budget', 'Native2.2assembly exceeded its work budget.', id, 'inconclusive');
  };
  for (const s of c.sources)
    for (const d of c.definitions(s.documentUri)) {
      const id = key(d.identity);
      sources.set(id, d);
      const role = /\/([^/\[]+)\[\d+\]$/.exec(d.definition.sourcePath)?.[1] ?? '';
      roles.set(id, role);
      if (d.definition.owner) {
        const parent = key({ source: d.identity.source, ref: d.definition.owner }),
          list = owned.get(parent) ?? [];
        list.push(id);
        owned.set(parent, list);
      }
    }
  const def = (id: string) => sources.get(id)!.definition,
    kind = (id: string) => def(id).kind,
    owner = (id: string) =>
      def(id).owner ? key({ source: sources.get(id)!.identity.source, ref: def(id).owner! }) : undefined;
  const refs = (id: string, field: string): string[] => {
    spend(id);
    const d = sources.get(id)!,
      raw = d.definition.references?.[field];
    return raw
      ? raw.map((r) => key(c.definition(r, d.identity.source).identity))
      : (owned.get(id) ?? []).filter((child) => roles.get(child) === field);
  };
  const recoveredTypes = new Map(sourceTypeReconstructions.map((r) => [key(r.property), r]));
  const typedRefs = (id: string, field: string) => {
    const raw = refs(id, field);
    if (field !== 'type' || raw.length) return raw;
    const recovery = recoveredTypes.get(id);
    return recovery ? [key(c.definition(recovery.type).identity)] : raw;
  };
  const scalar = (id: string, field: string): unknown => {
    const f = def(id).facts ?? {};
    if (field === 'direction') return f.direction ?? 'in';
    if (field === 'visibility') return f.visibility ?? 'public';
    return f[field];
  };
  const bool = (id: string, field: string, defaultValue = false) =>
    scalar(id, field) === undefined ? defaultValue : scalar(id, field) === 'true';
  const metadataProperty = (id: string) => c.propertyById(sources.get(id)!.identity);
  const traits = (id: string): PackageMergeTraits => {
    const p = metadataProperty(id);
    return {
      visibility: (scalar(id, 'visibility') ?? null) as PackageMergeTraits['visibility'],
      isDerived: p.derived,
      isStatic: bool(id, 'isStatic'),
      isUnique: p.unique,
      isReadOnly: p.readOnly,
      isOrdered: p.ordered,
      lower: String(p.lower),
      upper: String(p.upper),
    };
  };
  const topology = packageMergeOrder({
    packages: () => [...sources.keys()].filter((id) => kind(id) === 'Package'),
    parent: (id) => {
      let p = owner(id);
      while (p && kind(p) !== 'Package') p = owner(p);
      return p;
    },
    merges: (id) =>
      c.dependencies
        .filter((d) => d.kind === 'merge' && key(d.receiver) === id)
        .map((d) => ({ id: key(d.relationship), target: key(d.target) })),
    spend,
    issue: (code, id) =>
      new SemanticDataError([
        {
          severity: 'error',
          category: 'invalid-model',
          code,
          path: def(id).sourcePath,
          message: 'Native2.2merge topology violates ' + code + '.',
          hint: 'Repair the source package dependency graph.',
        },
      ]),
  });
  void topology;
  const notice = (code: string, rule: string, ids: readonly string[], message: string) => {
    pending.push({ code, rule, origins: ids.map((id) => sources.get(id)!.identity), message });
  };
  const recognized = new Set([
    'Package',
    'Class',
    'DataType',
    'PrimitiveType',
    'Enumeration',
    'EnumerationLiteral',
    'Property',
    'Operation',
    'Parameter',
    'Constraint',
    'Association',
  ]);
  const matchKeys = new Map<string, string | undefined>();
  const graph: PackageMergeExpansionGraph = {
    node(id) {
      const d = def(id);
      return {
        id,
        metatype: d.kind,
        ...(d.facts?.name === undefined ? {} : { name: d.facts.name }),
        children: (owned.get(id) ?? [])
          .filter((child) => kind(child) !== 'PackageMerge')
          .map((child) => ({ role: roles.get(child)!, target: child })),
        merges: c.dependencies
          .filter((r) => r.kind === 'merge' && key(r.receiver) === id)
          .map((r) => key(r.target)),
      };
    },
    matchKey(n) {
      const id = n.origins[0]!;
      if (matchKeys.has(id)) return matchKeys.get(id);
      let result: string | undefined;
      if (n.metatype === 'Operation') result = undefined;
      else if (n.metatype === 'Parameter') {
        const p = owner(id);
        result =
          p && kind(p) === 'Operation'
            ? JSON.stringify(['Parameter', refs(p, 'ownedParameter').indexOf(id)])
            : undefined;
      } else if (n.metatype === 'Association') result = undefined;
      else result = n.name ? JSON.stringify([n.metatype, n.name]) : undefined;
      matchKeys.set(id, result);
      return result;
    },
    combine(a, b, packageRoot) {
      spend(a.origins[0]!);
      if (a.metatype !== b.metatype)
        fail(
          'native22-merge-metatype',
          'Matching source metatypes differ.',
          a.origins[0],
          'invalid-model',
        );
      if (!packageRoot && !recognized.has(a.metatype))
        fail(
          'native22-nonmergeable-match',
          'Only exact-copy identity is defined for matching ' + a.metatype + '.',
          a.origins[0],
          'invalid-model',
        );
      const ids = [...new Set([...a.origins, ...b.origins])],
        first = ids[0]!;
      if (a.metatype === 'Property')
        for (const id of ids.slice(1))
          source22PackageMergeCharacteristics('property', traits(first), traits(id), () => spend(id));
      if (a.metatype === 'Parameter') {
        const attrs = (id: string) => ({
          lower: String(def(id).facts?.lower ?? '1'),
          upper: String(def(id).facts?.upper ?? '1'),
          isUnique: bool(id, 'isUnique', true),
          isOrdered: bool(id, 'isOrdered'),
        });
        for (const id of ids.slice(1))
          mergePackageMultiplicityTraits(attrs(first), attrs(id), () => spend(id));
      }
      if (a.metatype === 'Operation')
        for (const id of b.origins)
          if (bool(id, 'isQuery') && !bool(first, 'isQuery'))
            fail(
              'native22-query-receiving-required',
              'Receiving Operation must be a query.',
              first,
              'invalid-model',
            );
      // Association end matching/checking requires the resulting namespace.

      if (a.metatype === 'Constraint') {
        const same =
          new Set(ids.map((id) => JSON.stringify([def(id).languages ?? [], def(id).bodyHashes ?? []])))
            .size === 1;
        notice(
          'native22-constraint-compatibility-required',
          'ConstraintC1',
          ids,
          same
            ? 'Contributor documentation/specification hash vectors are identical;source equality does not prove complete logical compatibility.'
            : 'Contributor documentation/specification hash vectors differ;conjunctive logical compatibility remains unproved.',
        );
      }
      return [];
    },
    spend,
    issue: (code, id) =>
      new SemanticDataError([
        {
          severity: 'error',
          category:
            code.includes('budget') || code.includes('depth') ? 'inconclusive' : 'unsupported-capability',
          code,
          path: def(id).sourcePath,
          message: 'Native2.2copy planning requires ' + code + '.',
          hint: 'Preserve source increments and resolve the native correspondence.',
        },
      ]),
  };
  let tree = expandPackageMergeTree(graph, key(entry!.root));

  const endToken = (id: string, resolve: (id: string) => PackageMergeCopyNode | undefined) =>
    JSON.stringify([
      def(id).facts?.name ?? '',
      typedRefs(id, 'type').map((t) => {
        const n = resolve(t);
        return n ? [...n.origins].sort() : [t];
      }),
    ]);
  tree = normalizePackageMergeSpecifics(tree, graph, {
    is: (id, type) => kind(id) === type,
    scalar,
    refs: typedRefs,
    owner,
    spend,
    associationMatchKey: (n, resolve) => {
      const ends = refs(n.origins[0]!, 'memberEnd');
      return ends.length === 2
        ? JSON.stringify(['Association', n.name ?? '', ends.map((e) => endToken(e, resolve)).sort()])
        : undefined;
    },
    associationEndCorrespondence: (receiving, end, resolve) => {
      const token = endToken(end, resolve),
        matches = receiving.filter((id) => endToken(id, resolve) === token);
      return matches.length === 1 ? matches[0] : undefined;
    },
    checkAssociationEnd: (receiving, merged) => {
      if (metadataProperty(merged).composite && !metadataProperty(receiving).composite)
        fail(
          'native22-association-composition',
          'Receiving end must preserve merged composition.',
          receiving,
          'invalid-model',
        );
      if (
        owner(merged) &&
        kind(owner(merged)!) === 'Association' &&
        (!owner(receiving) || kind(owner(receiving)!) !== 'Association')
      )
        fail(
          'native22-association-ownership',
          'Receiving end must preserve Association ownership.',
          receiving,
          'invalid-model',
        );
    },
    issue: (code, id, _related, invalid) =>
      new SemanticDataError([
        {
          severity: 'error',
          category: invalid ? 'invalid-model' : 'unsupported-capability',
          code,
          path: def(id).sourcePath,
          message: 'Native2.2specific correspondence requires ' + code + '.',
          hint: 'Keep source identity and correct the selected native correspondence.',
        },
      ]),
  });

  const frames: Frame[] = [];
  const frame = (n: PackageMergeCopyNode, parent?: Frame, role?: string): Frame => {
    spend(n.origins[0]);
    if (frames.length >= maxNodes)
      fail(
        'native22-assembly-size',
        'Native2.2assembly exceeds its result-node budget.',
        n.origins[0],
        'inconclusive',
      );
    const f: Frame = { id: 'm' + frames.length, tree: n, parent, role, children: [], scope: new Map() };
    frames.push(f);
    f.children = n.children.map((e) => frame(e.node, f, e.role));
    for (const id of n.origins) f.scope.set(id, [f]);
    for (const child of f.children)
      for (const [id, list] of child.scope) f.scope.set(id, [...(f.scope.get(id) ?? []), ...list]);
    return f;
  };
  const root = frame(tree),
    byResult = new Map(frames.map((f) => [f.id, f]));
  const target = (id: string, f: Frame): Uml22AssemblyReference => {
    for (let s: Frame | undefined = f; s; s = s.parent) {
      spend(id);
      const matches = s.scope.get(id);
      if (matches?.length === 1) return { result: matches[0]!.id };
      if (matches && matches.length > 1)
        fail('native22-reference-context', 'Source reference has several resulting occurrences.', id);
    }
    return sources.get(id)!.identity;
  };
  const typeId = (r: Uml22AssemblyReference) => ('result' in r ? 'result:' + r.result : key(r));
  const typeParents = (id: string): string[] => {
    if (id.startsWith('result:')) {
      const f = byResult.get(id.slice(7))!;
      return [
        ...new Set(
          f.tree.origins.flatMap((origin) => refs(origin, 'superClass').map((p) => typeId(target(p, f)))),
        ),
      ];
    }
    return refs(id, 'superClass');
  };
  const typeKind = (id: string) => {
    const k = id.startsWith('result:') ? byResult.get(id.slice(7))!.tree.metatype : kind(id);
    return ['Class', 'DataType', 'PrimitiveType', 'Enumeration'].includes(k)
      ? ('class-or-datatype' as const)
      : ('other' as const);
  };
  const typeResolutions: Uml22MetamodelAssembly['typeResolutions'][number][] = [],
    output: Uml22AssemblyNode[] = [];
  for (const f of frames) {
    const ids = f.tree.origins,
      first = ids[0]!,
      facts = { ...def(first).facts },
      references: Record<string, Uml22AssemblyReference[]> = {},
      bodyHashes = [...new Set(ids.flatMap((id) => def(id).bodyHashes ?? []))];
    if (ids.length > 1) {
      facts.visibility = ids.every((id) => scalar(id, 'visibility') === 'private') ? 'private' : 'public';
      if (ids.some((id) => def(id).facts?.isDerived !== undefined))
        facts.isDerived = String(ids.some((id) => bool(id, 'isDerived')));
      if (f.tree.metatype === 'Property' && ids.some((id) => refs(id, 'association').length > 0))
        facts.isNavigable = String(
          ids.some(
            (id) =>
              bool(id, 'isNavigable') ||
              (owner(id) !== undefined && ['Class', 'DataType'].includes(kind(owner(id)!))),
          ),
        );
    }
    if (
      ids.length > 1 &&
      ['Class', 'DataType', 'PrimitiveType', 'Enumeration', 'Association'].includes(f.tree.metatype)
    ) {
      let result: PackageMergeTraits = {
        visibility: (scalar(first, 'visibility') ?? null) as PackageMergeTraits['visibility'],
        isAbstract: bool(first, 'isAbstract'),
      };
      for (const id of ids.slice(1))
        result = source22PackageMergeCharacteristics(
          'classifier',
          result,
          {
            visibility: (scalar(id, 'visibility') ?? null) as PackageMergeTraits['visibility'],
            isAbstract: bool(id, 'isAbstract'),
          },
          () => spend(id),
        );
      facts.visibility = result.visibility ?? 'public';
      facts.isAbstract = String(result.isAbstract);
    }
    if (ids.length > 1 && f.tree.metatype === 'Property') {
      let result = traits(first);
      for (const id of ids.slice(1))
        result = source22PackageMergeCharacteristics('property', result, traits(id), () => spend(id));
      for (const field of [
        'isDerived',
        'isStatic',
        'isUnique',
        'isReadOnly',
        'isOrdered',
        'lower',
        'upper',
      ] as const)
        facts[field] = String(result[field]);
      facts.visibility = result.visibility ?? 'public';
      for (const field of ['isComposite', 'isDerivedUnion', 'default'])
        if (
          new Set(ids.map((id) => def(id).facts?.[field] ?? (field === 'default' ? '(absent)' : 'false')))
            .size > 1
        )
          notice(
            'native22-characteristic-required',
            'PropertyT2',
            ids,
            'Differing ' + field + ' needs its native characteristic compatibility disposition.',
          );
    }
    if (ids.length > 1 && f.tree.metatype === 'Parameter') {
      let attrs = {
        lower: String(def(first).facts?.lower ?? '1'),
        upper: String(def(first).facts?.upper ?? '1'),
        isUnique: bool(first, 'isUnique', true),
        isOrdered: bool(first, 'isOrdered'),
      };
      for (const id of ids.slice(1))
        attrs = mergePackageMultiplicityTraits(
          attrs,
          {
            lower: String(def(id).facts?.lower ?? '1'),
            upper: String(def(id).facts?.upper ?? '1'),
            isUnique: bool(id, 'isUnique', true),
            isOrdered: bool(id, 'isOrdered'),
          },
          () => spend(id),
        );
      for (const [field, value] of Object.entries(attrs)) facts[field] = String(value);
    }
    for (const origin of ids)
      for (const [field, values] of Object.entries(def(origin).references ?? {}))
        for (const value of values) {
          spend(origin);
          const raw = key(c.definition(value, sources.get(origin)!.identity.source).identity);
          (references[field] ??= []).push(target(raw, f));
        }
    if (['Property', 'Parameter'].includes(f.tree.metatype))
      for (const origin of ids) {
        const recovery = recoveredTypes.get(origin);
        if (recovery && !refs(origin, 'type').length)
          (references.type ??= []).push(target(key(recovery.type), f));
      }
    for (const [field, values] of Object.entries(references))
      references[field] = [...new Map(values.map((v) => [JSON.stringify(v), v])).values()];
    if (ids.length > 1 && ['Property', 'Parameter'].includes(f.tree.metatype)) {
      const types = ids
        .map((id) => typedRefs(id, 'type')[0])
        .map((id) => (id === undefined ? undefined : typeId(target(id, f))));
      const selection = selectPackageMergeType(types, {
        kind: typeKind,
        parents: typeParents,
        spend: () => spend(first),
        issue: (code, _related, category) =>
          new SemanticDataError([
            {
              severity: 'error',
              category,
              code,
              path: def(first).sourcePath,
              message: 'Native2.2type conformance requires ' + code + '.',
              hint: 'Provide actual native type correspondence;no name-only type alias is inferred.',
            },
          ]),
      });
      references.type = [
        selection.selected.startsWith('result:')
          ? { result: selection.selected.slice(7) }
          : sources.get(selection.selected)!.identity,
      ];
      typeResolutions.push({ result: f.id, selection });
      const retained = (references.subsettedProperty ?? []).filter((r) => {
        if ('result' in r) {
          const p = byResult.get(r.result)!;
          return p.tree.origins.some((id) => bool(id, 'isDerivedUnion'));
        }
        return bool(key(r), 'isDerivedUnion');
      });
      references.subsettedProperty = retained;
      if ((references.redefinedProperty ?? []).length)
        notice(
          'native22-redefinition-compatibility-required',
          'PropertyC4',
          ids,
          'Conjunctive redefinitions are preserved;full source/result invariant compatibility remains required.',
        );
    }
    if (f.tree.metatype === 'Enumeration' && ids.length > 1) {
      let order: string[] = [];
      for (const id of ids) {
        const sequence = (owned.get(id) ?? [])
          .filter((x) => kind(x) === 'EnumerationLiteral')
          .map((x) => def(x).facts?.name ?? '');
        order = [...mergeUml22EnumerationLiterals(order, sequence, () => spend(id))];
      }
      references.ownedLiteral = order.map((name) => {
        const child = f.children.find(
          (child) => child.tree.metatype === 'EnumerationLiteral' && child.tree.name === name,
        );
        if (!child)
          fail('native22-enumeration-correspondence', 'A resulting native literal is missing.', first);
        return { result: child!.id };
      });
    }
    output.push({
      id: f.id,
      kind: f.tree.metatype,
      ...(f.tree.name === undefined ? {} : { name: f.tree.name }),
      ...(f.parent ? { owner: f.parent.id, role: f.role } : {}),
      origins: ids.map((id) => sources.get(id)!.identity),
      facts,
      references,
      bodyHashes,
    });
  }
  notice(
    'native22-complete-compatibility-required',
    'GeneralC5',
    tree.origins,
    'Construction is a structural candidate. Complete native constraint/redefinition/characteristic and receiving-reference compatibility is required before metamodel admission.',
  );
  return immutableData({
    format: 'inkstick.uml22-metamodel-assembly',
    version: 1,
    profile: uml22AssemblyProfile,
    nativeVersion: '2.2',
    level,
    root: root.id,
    status: 'constructed-partial-assembly',
    nodes: output,
    sourceToResult: frames.flatMap((f) =>
      f.tree.origins.map((id) => ({ source: sources.get(id)!.identity, result: f.id })),
    ),
    typeResolutions,
    pendingRequired: [...new Map(pending.map((p) => [JSON.stringify(p), p])).values()],
    sourceTypeReconstructions: sourceTypeReconstructions.filter((r) =>
      frames.some((f) => f.tree.origins.includes(key(r.property))),
    ),
    topologyChecked: true,
    structuralTransformationsImplemented: true,
    sourceSnapshotsRetained: true,
    nativeModelAdmission: false,
    fullPackageMergeSemantics: false,
    fullNativeVersionConformance: false,
  });
}
