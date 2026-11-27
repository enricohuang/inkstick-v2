import {
  cmofSuperclassReferences,
  cmofMetadataBound,
  cmofDeclaredDefault,
  type MetamodelSourceDialect,
} from './source-metadata-dialect.js';
import type { MetamodelDefinition, MetamodelLiteral } from './catalog.js';
import { immutableData } from './immutable.js';

export interface MetamodelSourceIdentity {
  readonly source: string;
  readonly ref: string;
}
export type MetamodelSourceReference = string | MetamodelSourceIdentity;
export interface MetamodelGraphArtifact {
  readonly name: string;
  readonly url: string;
  readonly documentUri: string;
  readonly sha256: string;
  readonly sourceDialect?: MetamodelSourceDialect;
  readonly records: readonly MetamodelDefinition[];
}
export interface MetamodelGraphEntry {
  readonly identity: MetamodelSourceIdentity;
  readonly definition: MetamodelDefinition;
}
export interface QualifiedMetamodelLiteral extends Omit<MetamodelLiteral, 'references'> {
  readonly references: Readonly<Record<string, readonly MetamodelSourceIdentity[]>>;
}
export interface QualifiedMetamodelProperty {
  readonly identity: MetamodelSourceIdentity;
  readonly definition: MetamodelDefinition;
  readonly name: string;
  readonly type?: MetamodelSourceIdentity;
  readonly lower: number;
  readonly upper: number | '*';
  readonly ordered: boolean;
  readonly unique: boolean;
  readonly readOnly: boolean;
  readonly derived: boolean;
  readonly derivedUnion: boolean;
  readonly composite: boolean;
  readonly subsets: readonly MetamodelSourceIdentity[];
  readonly redefines: readonly MetamodelSourceIdentity[];
  readonly opposites: readonly MetamodelSourceIdentity[];
  readonly declaredDefault?: QualifiedMetamodelLiteral;
}
export type MetamodelSourceGraphErrorCode =
  | 'unknown-source'
  | 'unknown-definition'
  | 'ambiguous-definition'
  | 'wrong-definition-kind'
  | 'abstract-metaclass'
  | 'invalid-reference'
  | 'invalid-budget'
  | 'invalid-source-metadata'
  | 'metadata-budget-exhausted'
  | 'ambiguous-property'
  | 'unsupported-profile'
  | 'catalog-integrity';
export class MetamodelSourceGraphError extends Error {
  readonly category: 'unavailable-metadata' | 'invalid-request' | 'invalid-source-metadata' | 'inconclusive';
  constructor(
    readonly code: MetamodelSourceGraphErrorCode,
    message: string,
    readonly identities: readonly MetamodelSourceIdentity[] = [],
    readonly sourcePaths: readonly string[] = [],
  ) {
    super(message);
    this.name = 'MetamodelSourceGraphError';
    this.category =
      code === 'metadata-budget-exhausted'
        ? 'inconclusive'
        : code === 'invalid-source-metadata' || code === 'catalog-integrity'
          ? 'invalid-source-metadata'
          : ['unknown-source', 'unknown-definition', 'ambiguous-definition', 'unsupported-profile'].includes(
                code,
              )
            ? 'unavailable-metadata'
            : 'invalid-request';
    immutableData(identities);
    immutableData(sourcePaths);
  }
}
const key = (id: MetamodelSourceIdentity) => JSON.stringify([id.source, id.ref]);
const classifierKinds = new Set([
  'Class',
  'DataType',
  'Enumeration',
  'PrimitiveType',
  'Association',
  'AssociationClass',
  'Stereotype',
]);
interface Work {
  steps: number;
}

/** Qualified source metadata,independent of modeled UML values or diagram geometry. */
export class MetamodelSourceGraph {
  readonly sources: readonly Omit<MetamodelGraphArtifact, 'records'>[];
  readonly issues: readonly {
    readonly identity: MetamodelSourceIdentity;
    readonly sourcePaths: readonly string[];
  }[];
  readonly defaultSource: string;
  readonly maxSteps: number;
  readonly capabilities = immutableData({
    metadata: true,
    modelValidation: false,
    semanticInterpretation: false,
    diagramStorage: false,
    diagramInterchange: false,
    execution: false,
  } as const);
  #dialects = new Map<string, MetamodelSourceDialect>();
  #entries = new Map<string, readonly MetamodelGraphEntry[]>();
  #bySource = new Map<string, readonly MetamodelGraphEntry[]>();
  #owned = new Map<string, readonly MetamodelGraphEntry[]>();
  #aliases = new Map<string, string>();
  constructor(
    artifacts: readonly MetamodelGraphArtifact[],
    options: {
      readonly defaultSource: string;
      readonly maxSteps?: number;
      readonly artifactDocumentAliases?: boolean;
      readonly sourceBindings?: readonly {
        readonly referenceDocumentUri: string;
        readonly artifactDocumentUri: string;
      }[];
    },
  ) {
    this.maxSteps = options.maxSteps ?? 100000;
    if (!Number.isSafeInteger(this.maxSteps) || this.maxSteps <= 0)
      throw new MetamodelSourceGraphError('invalid-budget', 'maxSteps must be a positive safe integer.');
    const data = immutableData(structuredClone(artifacts)),
      entries = new Map<string, MetamodelGraphEntry[]>(),
      owned = new Map<string, MetamodelGraphEntry[]>(),
      issues: { identity: MetamodelSourceIdentity; sourcePaths: string[] }[] = [];
    for (const a of data) {
      if (this.#bySource.has(a.documentUri))
        throw new MetamodelSourceGraphError(
          'invalid-source-metadata',
          'Duplicate canonical source document ' + a.documentUri + '.',
        );
      const dialect = a.sourceDialect ?? 'uml-xmi';
      if (!['uml-xmi', 'cmof-2.0-xmi2.1'].includes(dialect))
        throw new MetamodelSourceGraphError('invalid-source-metadata', 'Unknown native source dialect.');
      this.#dialects.set(a.documentUri, dialect);
      this.#aliases.set(a.documentUri, a.documentUri);
      const list: MetamodelGraphEntry[] = [];
      for (const definition of a.records) {
        const identity = immutableData({ source: a.documentUri, ref: definition.id }),
          entry = immutableData({ identity, definition }),
          id = key(identity),
          same = entries.get(id) ?? [];
        same.push(entry);
        entries.set(id, same);
        list.push(entry);
        if (definition.owner !== null) {
          const ownerKey = key({ source: a.documentUri, ref: definition.owner }),
            children = owned.get(ownerKey) ?? [];
          children.push(entry);
          owned.set(ownerKey, children);
        }
      }
      this.#bySource.set(a.documentUri, immutableData(list));
    }
    // Fragment references use the source declaration's document URI as
    // their base. Accept only aliases supplied with the pinned artifacts.
    for (const binding of options.sourceBindings ?? []) {
      const byUrl = data.filter((a) => a.url === binding.artifactDocumentUri),
        candidates = byUrl.length ? byUrl : data.filter((a) => a.documentUri === binding.artifactDocumentUri);
      if (candidates.length > 1)
        throw new MetamodelSourceGraphError(
          'invalid-source-metadata',
          'Ambiguous bound artifact ' + binding.artifactDocumentUri + '.',
        );
      const target = candidates[0]?.documentUri;
      if (!target)
        throw new MetamodelSourceGraphError(
          'invalid-source-metadata',
          'Binding targets an unavailable source ' + binding.artifactDocumentUri + '.',
        );
      for (const alias of [
        binding.referenceDocumentUri,
        ...(options.artifactDocumentAliases === false ? [] : [binding.artifactDocumentUri]),
      ]) {
        const previous = this.#aliases.get(alias);
        if (previous && previous !== target)
          throw new MetamodelSourceGraphError(
            'invalid-source-metadata',
            'Conflicting source binding ' + alias + '.',
          );
        this.#aliases.set(alias, target);
      }
    }
    for (const [id, list] of entries) {
      this.#entries.set(id, immutableData(list));
      if (list.length > 1)
        issues.push({ identity: list[0]!.identity, sourcePaths: list.map((e) => e.definition.sourcePath) });
    }
    for (const [id, list] of owned) this.#owned.set(id, immutableData(list));
    this.defaultSource = this.#source(options.defaultSource);
    this.sources = immutableData(data.map(({ records, ...source }) => source));
    this.issues = immutableData(issues);
    Object.freeze(this);
  }
  #source(source: string): string {
    const canonical = this.#aliases.get(source);
    if (!canonical)
      throw new MetamodelSourceGraphError(
        'unknown-source',
        'Source document ' + source + ' is outside this pinned graph.',
      );
    return canonical;
  }
  identity(reference: MetamodelSourceReference, from = this.defaultSource): MetamodelSourceIdentity {
    if (typeof reference === 'object' && reference !== null) {
      if (typeof reference.source !== 'string' || typeof reference.ref !== 'string' || !reference.ref)
        throw new MetamodelSourceGraphError('invalid-reference', 'Use a complete source/ref identity.');
      return immutableData({ source: this.#source(reference.source), ref: reference.ref });
    }
    if (typeof reference !== 'string' || !reference)
      throw new MetamodelSourceGraphError(
        'invalid-reference',
        'Use a native ID,fragment URI or complete source/ref identity.',
      );
    const source = this.#source(from);
    if (!reference.includes('#')) {
      if (/^[A-Za-z][A-Za-z0-9+.-]*:/u.test(reference))
        throw new MetamodelSourceGraphError(
          'invalid-reference',
          'A source URI reference requires a native fragment.',
        );
      return immutableData({ source, ref: reference });
    }
    let url: URL, ref: string;
    try {
      url = new URL(reference, source);
      ref = decodeURIComponent(url.hash.slice(1));
    } catch {
      throw new MetamodelSourceGraphError('invalid-reference', 'Malformed source fragment URI.');
    }
    if (!ref)
      throw new MetamodelSourceGraphError(
        'invalid-reference',
        'A source URI reference requires a nonempty native fragment.',
      );
    url.hash = '';
    return immutableData({ source: this.#source(url.href), ref });
  }
  definitions(source = this.defaultSource): readonly MetamodelGraphEntry[] {
    return this.#bySource.get(this.#source(source))!;
  }
  definition(reference: MetamodelSourceReference, from = this.defaultSource): MetamodelGraphEntry {
    const identity = this.identity(reference, from),
      entries = this.#entries.get(key(identity)) ?? [];
    if (!entries.length)
      throw new MetamodelSourceGraphError(
        'unknown-definition',
        'No declaration for ' + identity.source + '#' + identity.ref + '.',
        [identity],
      );
    if (entries.length !== 1)
      throw new MetamodelSourceGraphError(
        'ambiguous-definition',
        'Native source fragment ' + identity.ref + ' has multiple declarations.',
        [identity],
        entries.map((e) => e.definition.sourcePath),
      );
    return entries[0]!;
  }
  metaclasses(source = this.defaultSource): readonly MetamodelGraphEntry[] {
    return immutableData(this.definitions(source).filter((e) => e.definition.kind === 'Class'));
  }
  classifiers(source = this.defaultSource): readonly MetamodelGraphEntry[] {
    return immutableData(this.definitions(source).filter((e) => classifierKinds.has(e.definition.kind)));
  }
  metaclass(reference: MetamodelSourceReference, from = this.defaultSource): MetamodelGraphEntry {
    const entry = this.definition(reference, from);
    if (entry.definition.kind !== 'Class')
      throw new MetamodelSourceGraphError(
        'wrong-definition-kind',
        'Expected a metamodel Class declaration.',
        [entry.identity],
        [entry.definition.sourcePath],
      );
    return entry;
  }
  requireConcreteMetaclass(
    reference: MetamodelSourceReference,
    from = this.defaultSource,
  ): MetamodelGraphEntry {
    const entry = this.metaclass(reference, from);
    if (entry.definition.facts?.isAbstract === 'true')
      throw new MetamodelSourceGraphError(
        'abstract-metaclass',
        'Choose a concrete diagram metaclass.',
        [entry.identity],
        [entry.definition.sourcePath],
      );
    return entry;
  }
  #spend(work: Work, identity: MetamodelSourceIdentity) {
    if (++work.steps > this.maxSteps)
      throw new MetamodelSourceGraphError(
        'metadata-budget-exhausted',
        'Source metadata traversal exceeded the ' +
          this.maxSteps +
          '-step budget;no partial result is returned.',
        [identity],
      );
  }
  #classifier(reference: MetamodelSourceReference, from: string): MetamodelGraphEntry {
    const entry = this.definition(reference, from);
    if (!classifierKinds.has(entry.definition.kind))
      throw new MetamodelSourceGraphError(
        'wrong-definition-kind',
        'Expected a metamodel Classifier declaration.',
        [entry.identity],
        [entry.definition.sourcePath],
      );
    return entry;
  }
  #refs(entry: MetamodelGraphEntry, field: string, work: Work): MetamodelSourceIdentity[] {
    return (entry.definition.references?.[field] ?? []).map((ref) => {
      this.#spend(work, entry.identity);
      return this.definition(ref, entry.identity.source).identity;
    });
  }
  #parents(entry: MetamodelGraphEntry, work: Work): MetamodelSourceIdentity[] {
    const result: MetamodelSourceIdentity[] = [];
    this.#spend(work, entry.identity);
    if (this.#dialects.get(entry.identity.source) === 'cmof-2.0-xmi2.1')
      return cmofSuperclassReferences(entry.definition).map((ref) => {
        this.#spend(work, entry.identity);
        return this.definition(ref, entry.identity.source).identity;
      });
    for (const child of this.#owned.get(key(entry.identity)) ?? [])
      if (child.definition.kind === 'Generalization') result.push(...this.#refs(child, 'general', work));
    return result;
  }
  directParents(
    reference: MetamodelSourceReference,
    from = this.defaultSource,
  ): readonly MetamodelSourceIdentity[] {
    return immutableData(this.#parents(this.#classifier(reference, from), { steps: 0 }));
  }
  #ancestors(entry: MetamodelGraphEntry, work: Work): MetamodelSourceIdentity[] {
    const result: MetamodelSourceIdentity[] = [],
      seen = new Set<string>(),
      active = new Set<string>(),
      stack = [{ identity: entry.identity, exit: false }];
    while (stack.length) {
      const { identity, exit } = stack.pop()!,
        id = key(identity);
      this.#spend(work, identity);
      if (exit) {
        active.delete(id);
        continue;
      }
      if (active.has(id))
        throw new MetamodelSourceGraphError(
          'invalid-source-metadata',
          'Cyclic metaclass generalization in the source graph.',
          [identity],
        );
      if (seen.has(id)) continue;
      seen.add(id);
      active.add(id);
      if (id !== key(entry.identity)) result.push(identity);
      stack.push({ identity, exit: true });
      const parents = this.#parents(this.#classifier(identity, identity.source), work);
      for (const p of [...parents].reverse()) stack.push({ identity: p, exit: false });
    }
    return result;
  }
  allParents(
    reference: MetamodelSourceReference,
    from = this.defaultSource,
  ): readonly MetamodelSourceIdentity[] {
    return immutableData(this.#ancestors(this.#classifier(reference, from), { steps: 0 }));
  }
  isSubtypeOf(
    reference: MetamodelSourceReference,
    ancestor: MetamodelSourceReference,
    from = this.defaultSource,
  ): boolean {
    const child = this.#classifier(reference, from),
      parent = this.#classifier(ancestor, from);
    return (
      key(child.identity) === key(parent.identity) ||
      this.#ancestors(child, { steps: 0 }).some((id) => key(id) === key(parent.identity))
    );
  }
  #bound(entry: MetamodelGraphEntry, field: 'lowerValue' | 'upperValue'): number | '*' {
    const literal = entry.definition.literals?.find((l) => l.field === field);
    if (!literal) return 1;
    if (!['LiteralInteger', 'LiteralUnlimitedNatural'].includes(literal.kind ?? ''))
      throw new MetamodelSourceGraphError(
        'invalid-source-metadata',
        'Noninteger source multiplicity literal.',
        [entry.identity],
      );
    if (field === 'upperValue' && literal.value === '*') return '*';
    const value = literal.value === null ? 0 : Number(literal.value);
    if (!Number.isSafeInteger(value) || value < 0)
      throw new MetamodelSourceGraphError(
        'invalid-source-metadata',
        'Nonliteral or invalid source multiplicity.',
        [entry.identity],
      );
    return value;
  }
  #property(entry: MetamodelGraphEntry, work: Work): QualifiedMetamodelProperty {
    this.#spend(work, entry.identity);
    if (entry.definition.kind !== 'Property')
      throw new MetamodelSourceGraphError(
        'wrong-definition-kind',
        'Expected a metamodel Property declaration.',
        [entry.identity],
        [entry.definition.sourcePath],
      );
    const cmof = this.#dialects.get(entry.identity.source) === 'cmof-2.0-xmi2.1',
      bound = (field: 'lowerValue' | 'upperValue') =>
        cmof
          ? cmofMetadataBound(entry.definition, field, (message) => {
              throw new MetamodelSourceGraphError('invalid-source-metadata', message, [entry.identity]);
            })
          : this.#bound(entry, field),
      facts = entry.definition.facts ?? {},
      lower = bound('lowerValue');
    if (lower === '*')
      throw new MetamodelSourceGraphError('invalid-source-metadata', 'Unlimited source lower bound.', [
        entry.identity,
      ]);
    let opposites = this.#refs(entry, 'opposite', work);
    const association = this.#refs(entry, 'association', work)[0];
    if (!opposites.length && association) {
      const ends = this.#refs(this.definition(association), 'memberEnd', work);
      if (ends.length === 2) opposites = ends.filter((id) => key(id) !== key(entry.identity));
    }
    const literal = cmof
      ? cmofDeclaredDefault(entry.definition)
      : entry.definition.literals?.find((l) => l.field === 'defaultValue');
    let declaredDefault: QualifiedMetamodelLiteral | undefined;
    if (literal) {
      const references: Record<string, MetamodelSourceIdentity[]> = {};
      for (const [field, refs] of Object.entries(literal.references))
        references[field] = refs.map((ref) => {
          this.#spend(work, entry.identity);
          return this.definition(ref, entry.identity.source).identity;
        });
      declaredDefault = { ...literal, references };
    }
    const type = this.#refs(entry, 'type', work)[0];
    return immutableData({
      identity: entry.identity,
      definition: entry.definition,
      name: facts.name ?? '',
      ...(type ? { type } : {}),
      lower,
      upper: bound('upperValue'),
      ordered: facts.isOrdered === 'true',
      unique: facts.isUnique !== 'false',
      readOnly: facts.isReadOnly === 'true',
      derived: facts.isDerived === 'true',
      derivedUnion: facts.isDerivedUnion === 'true',
      composite: cmof ? facts.isComposite === 'true' : facts.aggregation === 'composite',
      subsets: this.#refs(entry, 'subsettedProperty', work),
      redefines: this.#refs(entry, 'redefinedProperty', work),
      opposites,
      ...(declaredDefault ? { declaredDefault } : {}),
    });
  }
  propertyById(reference: MetamodelSourceReference, from = this.defaultSource): QualifiedMetamodelProperty {
    return this.#property(this.definition(reference, from), { steps: 0 });
  }
  #visible(entries: readonly MetamodelGraphEntry[], work: Work): MetamodelGraphEntry[] {
    const hidden = new Set<string>(),
      active = new Set<string>();
    for (const entry of entries) {
      const stack = this.#refs(entry, 'redefinedProperty', work).map((identity) => ({
        identity,
        exit: false,
      }));
      while (stack.length) {
        const { identity, exit } = stack.pop()!,
          id = key(identity);
        this.#spend(work, identity);
        if (exit) {
          active.delete(id);
          continue;
        }
        if (active.has(id))
          throw new MetamodelSourceGraphError(
            'invalid-source-metadata',
            'Cyclic source Property redefinition.',
            [identity],
          );
        if (hidden.has(id)) continue;
        hidden.add(id);
        active.add(id);
        stack.push({ identity, exit: true });
        for (const parent of this.#refs(this.definition(identity), 'redefinedProperty', work))
          stack.push({ identity: parent, exit: false });
      }
    }
    return entries.filter((e) => !hidden.has(key(e.identity)));
  }
  properties(
    reference: MetamodelSourceReference,
    from = this.defaultSource,
  ): readonly QualifiedMetamodelProperty[] {
    const work = { steps: 0 },
      entry = this.#classifier(reference, from),
      owners = [entry.identity, ...this.#ancestors(entry, work)],
      entries = owners
        .flatMap((id) => this.#owned.get(key(id)) ?? [])
        .filter((e) => e.definition.kind === 'Property');
    return immutableData(this.#visible(entries, work).map((e) => this.#property(e, work)));
  }
  property(
    reference: MetamodelSourceReference,
    name: string,
    from = this.defaultSource,
  ): QualifiedMetamodelProperty {
    const entries = this.properties(reference, from).filter((p) => p.name === name);
    if (!entries.length)
      throw new MetamodelSourceGraphError(
        'unknown-definition',
        'No applicable source Property named ' + name + '.',
        [this.identity(reference, from)],
      );
    if (entries.length !== 1)
      throw new MetamodelSourceGraphError(
        'ambiguous-property',
        'Multiple applicable Properties named ' + name + ';use propertyById.',
        entries.map((p) => p.identity),
      );
    return entries[0]!;
  }
  associationEnds(
    reference: MetamodelSourceReference,
    from = this.defaultSource,
  ): readonly QualifiedMetamodelProperty[] {
    const work = { steps: 0 },
      entry = this.#classifier(reference, from),
      owners = new Set([entry.identity, ...this.#ancestors(entry, work)].map(key)),
      applicable: MetamodelGraphEntry[] = [];
    for (const entries of this.#bySource.values())
      for (const e of entries) {
        if (e.definition.kind !== 'Property' || !e.definition.references?.association?.length) continue;
        this.#spend(work, e.identity);
        const association = this.#refs(e, 'association', work)[0]!,
          ends = this.#refs(this.definition(association), 'memberEnd', work);
        if (
          ends.some(
            (id) =>
              key(id) !== key(e.identity) &&
              this.#refs(this.definition(id), 'type', work).some((type) => owners.has(key(type))),
          )
        )
          applicable.push(e);
      }
    return immutableData(this.#visible(applicable, work).map((e) => this.#property(e, work)));
  }
}
