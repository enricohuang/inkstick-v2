import { getUmlDiagramInterchangeCatalog, type UmlDiagramInterchangeCatalog } from './diagram-catalog.js';
import {
  MetamodelSourceGraphError,
  type MetamodelSourceIdentity,
  type MetamodelSourceReference,
  type QualifiedMetamodelProperty,
} from './metamodel-source-graph.js';
import { SemanticDataError, type SemanticDiagnostic } from './resources.js';
import { immutableData } from './immutable.js';
import { diagramXmiSourceBindings } from './diagram-xmi-pin.js';

export const umlDiagramXmiBindingProfile = 'uml-2.5.1-umldi-dd-1.1-xmi-2.5-ptc-2014-09-21-bindings' as const;
const U = 'http://www.omg.org/spec/UML/20161101/UMLDI.xmi',
  C = 'http://www.omg.org/spec/DD/20131001/DC.xmi';
const key = (v: MetamodelSourceIdentity) => v.source + '#' + v.ref;
const issue = (
  code: string,
  message: string,
  path = '',
  category: SemanticDiagnostic['category'] = 'unsupported-capability',
): never => {
  throw new SemanticDataError([
    {
      severity: 'error',
      category,
      code,
      path,
      message,
      hint: 'Select the exact native source/property and resolve published mapping limits explicitly;prefix changes cannot rename a native feature.',
    },
  ]);
};
export interface UmlDiagramXmiNamespace {
  readonly source: string;
  readonly namespace: string;
  readonly package: string;
  readonly packageName: string;
  readonly preferredPrefix: string;
  readonly prefix: string;
  readonly prefixBasis: 'source-tag' | 'package-name-default';
  readonly sourceSha256: string;
}
export interface UmlDiagramXmiClassifierName {
  readonly classifier: MetamodelSourceIdentity;
  readonly namespace: string;
  readonly localName: string;
  readonly prefix: string;
  readonly qname: string;
  readonly kind: string;
  readonly abstract: boolean;
  readonly objectIdentity: boolean;
  readonly schemaType?: string;
}
export interface UmlDiagramXmiFeatureBinding {
  readonly property: QualifiedMetamodelProperty;
  readonly localName: string;
  readonly serialized: boolean;
  readonly suppression?: 'derived-default';
  readonly valueKind: 'reference' | 'structured-data' | 'enumeration' | 'primitive' | 'unavailable';
  readonly schemaType?: string;
  readonly ambiguous: boolean;
  readonly conflictingProperties: readonly MetamodelSourceIdentity[];
}
export interface UmlDiagramXmiBindingReport {
  readonly format: 'inkstick.uml-diagram-xmi-bindings';
  readonly version: 1;
  readonly profile: typeof umlDiagramXmiBindingProfile;
  readonly namespaces: readonly UmlDiagramXmiNamespace[];
  readonly classifiers: readonly {
    readonly name: UmlDiagramXmiClassifierName;
    readonly features: readonly UmlDiagramXmiFeatureBinding[];
  }[];
  readonly collisions: readonly {
    readonly classifier: MetamodelSourceIdentity;
    readonly name: string;
    readonly properties: readonly MetamodelSourceIdentity[];
  }[];
  readonly sourceLimitations: readonly {
    readonly source: string;
    readonly tag: string;
    readonly reason: string;
  }[];
  readonly xmlIoImplemented: false;
  readonly fullDiagramInterchangeConformance: false;
  readonly fullModelValidation: false;
}

/** Default instance and feature names from XMI 2.5 PTC ptc/2014-09-21 §§7.8.1, 7.11. */
export class UmlDiagramXmiBindingIndex {
  readonly profile = umlDiagramXmiBindingProfile;
  readonly catalog: UmlDiagramInterchangeCatalog;
  readonly maxSteps: number;
  readonly namespaces: readonly UmlDiagramXmiNamespace[];
  readonly sourceLimitations: UmlDiagramXmiBindingReport['sourceLimitations'];
  #steps = 0;
  #features = new Map<string, readonly UmlDiagramXmiFeatureBinding[]>();
  #report?: UmlDiagramXmiBindingReport;
  constructor(options: { readonly profile?: string; readonly maxSteps?: number } = {}) {
    if (options.profile !== undefined && options.profile !== this.profile)
      issue(
        'diagram-xmi-profile-unavailable',
        'Select the exact UML251/DD1.1/XMI2.5PTC default-binding profile.',
        '/profile',
      );
    this.maxSteps = options.maxSteps ?? 100000;
    if (!Number.isSafeInteger(this.maxSteps) || this.maxSteps <= 0)
      issue(
        'invalid-diagram-xmi-binding-budget',
        'maxSteps must be a positive safe integer.',
        '/maxSteps',
        'malformed-transport',
      );
    this.catalog = getUmlDiagramInterchangeCatalog();
    const used = new Set<string>(),
      namespaces: UmlDiagramXmiNamespace[] = [],
      limits: { source: string; tag: string; reason: string }[] = [];
    for (const b of diagramXmiSourceBindings) {
      this.#spend();
      const source = this.catalog.sources.find((s) => s.documentUri === b.source),
        root = this.catalog.definition({ source: b.source, ref: b.package }).definition;
      if (
        source?.sha256 !== b.sourceSha256 ||
        root.kind !== 'Package' ||
        root.facts?.URI !== b.namespace ||
        root.facts?.name !== b.packageName
      )
        issue(
          'diagram-xmi-source-mismatch',
          'The pinned namespace source facts no longer match the selected metamodel.',
        );
      // XML prefixes are document-local. The namespace URI identifies the
      // source package even when an allocated prefix differs from its tag.
      let prefix: string = b.preferredPrefix;
      for (let n = 2; used.has(prefix); n++) prefix = b.preferredPrefix + n;
      used.add(prefix);
      namespaces.push({
        source: b.source,
        namespace: b.namespace,
        package: b.package,
        packageName: b.packageName,
        preferredPrefix: b.preferredPrefix,
        prefix,
        prefixBasis: b.prefixBasis,
        sourceSha256: b.sourceSha256,
      });
      for (const tag of b.tags)
        if (
          tag.name === 'org.omg.xmi.nsPrefix' &&
          (!(tag.elements as readonly string[]).includes(b.package) || tag.value === null)
        )
          limits.push({
            source: b.source,
            tag: tag.id,
            reason:
              'Published nsPrefix tag has no usable value/target binding;Package::name supplies the standard default. Namespace URI is unaffected.',
          });
    }
    this.namespaces = immutableData(namespaces);
    this.sourceLimitations = immutableData(limits);
    Object.freeze(this);
  }
  #spend(path = '') {
    if (++this.#steps > this.maxSteps)
      issue(
        'diagram-xmi-binding-budget-exhausted',
        'The shared XMI binding work budget is exhausted.',
        path,
        'inconclusive',
      );
  }
  #definition(ref: MetamodelSourceReference) {
    this.#spend();
    try {
      return this.catalog.definition(ref);
    } catch (e) {
      if (!(e instanceof MetamodelSourceGraphError)) throw e;
      return issue('diagram-xmi-declaration-unavailable', e.message);
    }
  }
  #schema(type: MetamodelSourceIdentity): string | undefined {
    const b = diagramXmiSourceBindings.find((b) => b.source === type.source);
    return (
      b?.tags.find(
        (t) => t.name === 'org.omg.xmi.schemaType' && (t.elements as readonly string[]).includes(type.ref),
      )?.value ?? undefined
    );
  }
  classifierName(ref: MetamodelSourceReference): UmlDiagramXmiClassifierName {
    const d = this.#definition(ref),
      b = this.namespaces.find((b) => b.source === d.identity.source),
      kind = d.definition.kind;
    if (!b || !['Class', 'DataType', 'PrimitiveType', 'Enumeration'].includes(kind))
      return issue(
        'diagram-xmi-classifier-unavailable',
        'Only selected classifier declarations have a wire type name.',
      );
    const localName = d.definition.facts?.name;
    if (!localName || !/^[A-Za-z_][A-Za-z_0-9.-]*$/.test(localName))
      return issue('diagram-xmi-name-unavailable', 'The selected declaration has no XML NCName.');
    const schemaType = this.#schema(d.identity);
    return immutableData({
      classifier: d.identity,
      namespace: b.namespace,
      localName,
      prefix: b.prefix,
      qname: b.prefix + ':' + localName,
      kind,
      abstract: d.definition.facts?.isAbstract === 'true',
      objectIdentity: kind === 'Class',
      ...(schemaType ? { schemaType } : {}),
    });
  }
  resolveClassifier(namespace: string, localName: string): MetamodelSourceIdentity {
    this.#spend();
    const b = this.namespaces.find((b) => b.namespace === namespace);
    if (!b)
      return issue(
        'diagram-xmi-namespace-unavailable',
        'The expanded type namespace has no exact selected source.',
      );
    const matches = this.catalog.classifiers(b.source).filter((d) => d.definition.facts?.name === localName);
    if (matches.length !== 1)
      return issue(
        'diagram-xmi-type-name-unavailable',
        'The expanded XML name does not select exactly one native classifier.',
      );
    return this.classifierName(matches[0]!.identity).classifier;
  }
  features(ref: MetamodelSourceReference): readonly UmlDiagramXmiFeatureBinding[] {
    const name = this.classifierName(ref),
      k = key(name.classifier);
    let cached = this.#features.get(k);
    if (cached) return cached;
    const properties = this.catalog.properties(name.classifier),
      names = new Map<string, MetamodelSourceIdentity[]>();
    // XMI §7.8.10 and Table 7.1 omit derived properties by default. Keep
    // the others grouped by native short name so collisions stay explicit.
    for (const p of properties) {
      this.#spend(key(p.identity));
      if (!p.derived) {
        const rows = names.get(p.name) ?? [];
        rows.push(p.identity);
        names.set(p.name, rows);
      }
    }
    cached = immutableData(
      properties.map((property) => {
        this.#spend(key(property.identity));
        const type = property.type ? this.#definition(property.type) : undefined,
          kind = type?.definition.kind,
          valueKind: UmlDiagramXmiFeatureBinding['valueKind'] =
            kind === 'Class'
              ? 'reference'
              : kind === 'DataType'
                ? 'structured-data'
                : kind === 'PrimitiveType'
                  ? 'primitive'
                  : kind === 'Enumeration'
                    ? 'enumeration'
                    : 'unavailable',
          conflicts = property.derived ? [] : (names.get(property.name) ?? []),
          schemaType = property.type ? this.#schema(property.type) : undefined;
        return {
          property,
          localName: property.name,
          serialized: !property.derived,
          ...(property.derived ? { suppression: 'derived-default' as const } : {}),
          valueKind,
          ...(schemaType ? { schemaType } : {}),
          ambiguous: conflicts.length > 1,
          conflictingProperties: conflicts.length > 1 ? conflicts : [],
        };
      }),
    );
    this.#features.set(k, cached);
    return cached;
  }
  feature(ref: MetamodelSourceReference, property: MetamodelSourceReference): UmlDiagramXmiFeatureBinding {
    this.#spend();
    let p: QualifiedMetamodelProperty;
    try {
      p = this.catalog.propertyById(property);
    } catch (e) {
      if (!(e instanceof MetamodelSourceGraphError)) throw e;
      return issue('diagram-xmi-declaration-unavailable', e.message);
    }
    const found = this.features(ref).find((f) => key(f.property.identity) === key(p.identity));
    if (!found)
      return issue(
        'diagram-xmi-feature-not-applicable',
        'The native field is hidden,redefined or is not a declared classifier feature.',
        key(p.identity),
      );
    if (found.ambiguous)
      return issue(
        'diagram-xmi-feature-name-ambiguous',
        'Default XMI short name ' +
          found.localName +
          ' selects several distinct native properties;no alias was invented.',
        key(p.identity),
      );
    return found;
  }
  resolveFeature(ref: MetamodelSourceReference, localName: string): MetamodelSourceIdentity {
    const matches = this.features(ref).filter((f) => f.serialized && f.localName === localName);
    if (matches.length > 1)
      return issue(
        'diagram-xmi-feature-name-ambiguous',
        'Default XMI short name ' + localName + ' is ambiguous.',
      );
    if (matches.length !== 1)
      return issue(
        'diagram-xmi-feature-name-unavailable',
        'The XML property name has no unique default-serializable declared field.',
      );
    return matches[0]!.property.identity;
  }
  inspect(): UmlDiagramXmiBindingReport {
    if (this.#report) return this.#report;
    const types = [
        ...this.catalog.metaclasses(U),
        ...this.catalog.classifiers(C).filter((d) => d.definition.kind === 'DataType'),
      ],
      classifiers = types.map((t) => ({
        name: this.classifierName(t.identity),
        features: this.features(t.identity),
      })),
      collisions: UmlDiagramXmiBindingReport['collisions'][number][] = [];
    for (const c of classifiers) {
      const seen = new Set<string>();
      for (const f of c.features)
        if (f.ambiguous && !seen.has(f.localName)) {
          seen.add(f.localName);
          collisions.push({
            classifier: c.name.classifier,
            name: f.localName,
            properties: f.conflictingProperties,
          });
        }
    }
    return (this.#report = immutableData({
      format: 'inkstick.uml-diagram-xmi-bindings',
      version: 1,
      profile: this.profile,
      namespaces: this.namespaces,
      classifiers,
      collisions,
      sourceLimitations: this.sourceLimitations,
      xmlIoImplemented: false,
      fullDiagramInterchangeConformance: false,
      fullModelValidation: false,
    }));
  }
}
export const getUmlDiagramXmiBindings = (
  options: { readonly profile?: string; readonly maxSteps?: number } = {},
) => new UmlDiagramXmiBindingIndex(options).inspect();
