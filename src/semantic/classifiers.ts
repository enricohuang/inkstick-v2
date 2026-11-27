import { nativeWorkConsumer } from './native-work.js';
import { nativeDefault } from './defaults.js';
import { getUmlMetamodelCatalog, type UmlMetamodelCatalog } from './catalog.js';
import { immutableData } from './immutable.js';
import { classifierAncestors, classifierInterfaceSet } from './interface-queries.js';
import type { UmlModelIdentity } from './ownership.js';
import { NativeReferenceRelations } from './relations.js';
import {
  SemanticDataError,
  SemanticReferenceIndex,
  type SemanticDiagnostic,
  type UmlModelDocument,
  type UmlModelElement,
  type UmlModelReference,
} from './resources.js';

interface Node {
  readonly identity: UmlModelIdentity;
  readonly element: UmlModelElement;
  readonly path: string;
}
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
type Work = (node: Node) => void;
interface MemberProjection {
  readonly members: ReadonlyMap<string, ReadonlySet<string>>;
  readonly excluded: ReadonlyMap<string, ReadonlySet<string>>;
}
export interface NativeClassifierFeatureReport {
  readonly status: 'pass-facet' | 'invalid' | 'inconclusive';
  readonly classifiers: number;
  readonly featureMemberships: number;
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly fullClassifierSemantics: false;
  readonly fullModelValidation: false;
}

/** Model Classifier queries from OMG UML 2.5.1 §§9.2.3.2–9.2.3.4 and 9.9.4.
 * Normative XMI: https://www.omg.org/spec/UML/20161101/UML.xmi */
export class NativeClassifierIndex {
  readonly relations: NativeReferenceRelations;
  readonly document: UmlModelDocument;
  readonly maxSteps: number;
  readonly capabilities = immutableData({
    classifierAncestry: true,
    structuralSlottableFeatures: true,
    allFeatures: true,
    featureMembershipAssertions: true,
    classifierInterfaceQueries: true,
    explicitSubstitutionQuery: true,
    fullNamespaceSemantics: false,
    fullClassifierSemantics: false,
    fullModelValidation: false,
  } as const);
  #catalog: UmlMetamodelCatalog;
  #references: SemanticReferenceIndex;
  #nodes = new Map<string, Node>();
  #parents = new Map<string, readonly string[]>();
  #order: string[] = [];
  #subtypes = new Map<string, boolean>();
  #importIntersections = new Map<string, boolean>();
  #featureReport?: NativeClassifierFeatureReport;
  #consumeWork?: () => void;
  constructor(
    input: UmlModelDocument | NativeReferenceRelations,
    options: {
      readonly maxSteps?: number;
      readonly initializeWork?: () => void;
      readonly consumeWork?: () => void;
    } = {},
  ) {
    this.#consumeWork = nativeWorkConsumer(options.consumeWork);
    this.maxSteps = options.maxSteps ?? 100000;
    if (!Number.isSafeInteger(this.maxSteps) || this.maxSteps < 1)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'invalid-classifier-work-budget',
          message: 'Classifier work budget must be a positive safe integer.',
          path: '',
          hint: 'Supply maxSteps as a positive finite work limit.',
        },
      ]);
    this.relations =
      input instanceof NativeReferenceRelations
        ? input
        : new NativeReferenceRelations(input, { consumeWork: this.#consumeWork });
    this.document = this.relations.document;
    this.#catalog = getUmlMetamodelCatalog(this.document.umlVersion);
    this.#references = new SemanticReferenceIndex(this.document);
    for (const [ri, resource] of this.document.resources.entries())
      for (const [ei, element] of resource.elements.entries()) {
        this.#consumeWork?.();
        const identity = immutableData({ resource: resource.uri, ref: element.id });
        this.#nodes.set(key(identity), { identity, element, path: `/resources/${ri}/elements/${ei}` });
      }
    const local = this.#work(),
      spend: Work = (n) => {
        options.initializeWork?.();
        local(n);
      },
      children = new Map<string, string[]>(),
      remaining = new Map<string, number>();
    for (const [id, node] of this.#nodes)
      if (this.#is(node, 'Classifier')) {
        spend(node);
        const parents = new Set<string>();
        for (const gen of this.relations.referenceSet(node.identity, 'generalization'))
          for (const general of this.relations.referenceSet(gen, 'general')) {
            spend(node);
            parents.add(key(general));
          }
        this.#parents.set(id, immutableData([...parents]));
        remaining.set(id, parents.size);
        for (const parent of parents) {
          const list = children.get(parent) ?? [];
          list.push(id);
          children.set(parent, list);
        }
      }
    // Project members in Generalization order so every parent has an
    // evaluated Feature set before a child filters its inherited members.
    const queue = [...remaining].filter(([, n]) => n === 0).map(([id]) => id);
    for (let at = 0; at < queue.length; at++) {
      const id = queue[at]!;
      this.#order.push(id);
      for (const child of children.get(id) ?? []) {
        spend(this.#nodes.get(child)!);
        const n = remaining.get(child)! - 1;
        remaining.set(child, n);
        if (n === 0) queue.push(child);
      }
    }
    if (this.#order.length !== this.#parents.size) {
      let at = [...remaining].find(([, n]) => n > 0)![0];
      const seen = new Set<string>();
      while (!seen.has(at)) {
        seen.add(at);
        spend(this.#nodes.get(at)!);
        at = this.#parents.get(at)!.find((p) => remaining.get(p)! > 0)!;
      }
      throw new SemanticDataError([
        this.#issue(
          this.#nodes.get(at)!,
          'generalization',
          'Classifier-no_cycles_in_generalization',
          'A model Classifier is one of its own transitive general classifiers.',
        ),
      ]);
    }
    for (const [id, node] of this.#nodes)
      if (this.#parents.has(id) && node.element.properties.general !== undefined) {
        const asserted = (node.element.properties.general as readonly UmlModelReference[]).map((r) =>
            key(this.#resolve(r, node.identity.resource).identity),
          ),
          expected = new Set(this.#parents.get(id));
        if (asserted.length !== expected.size || asserted.some((p) => !expected.has(p)))
          throw new SemanticDataError([
            this.#issue(
              node,
              'general',
              'Classifier-general',
              'Stored general assertions disagree with generalization.general.',
            ),
          ]);
      }
    Object.freeze(this);
  }
  #is(node: Node, type: string): boolean {
    const id = JSON.stringify([node.element.metaclass, type]);
    let result = this.#subtypes.get(id);
    if (result === undefined) {
      result = this.#catalog.isSubtypeOf(node.element.metaclass, type);
      this.#subtypes.set(id, result);
    }
    return result;
  }
  #issue(
    node: Node,
    field: string,
    code: string,
    message: string,
    category: SemanticDiagnostic['category'] = 'invalid-model',
  ): SemanticDiagnostic {
    return {
      severity: 'error',
      category,
      code,
      message,
      path: node.path + (field ? '/properties/' + field : '/metaclass'),
      resourceUri: node.identity.resource,
      elementId: node.identity.ref,
      hint:
        category === 'inconclusive'
          ? 'Increase the explicit classifier work budget;no complete query result was returned.'
          : 'Repair native classifier/feature references;names and metaclass inheritance do not establish model-level conformance.',
    };
  }
  #work(field = 'generalization'): Work {
    let steps = 0;
    return (node) => {
      this.#consumeWork?.();
      if (++steps > this.maxSteps)
        throw new SemanticDataError([
          this.#issue(
            node,
            field,
            'classifier-work-budget-exhausted',
            `Classifier analysis exceeded its ${this.maxSteps}-step budget.`,
            'inconclusive',
          ),
        ]);
    };
  }
  #resolve(reference: UmlModelReference, fromResourceUri?: string): Node {
    this.#consumeWork?.();
    const result = this.#references.resolve(reference, fromResourceUri);
    if (!result.ok) throw new SemanticDataError([result.diagnostic]);
    return this.#nodes.get(key(result.target))!;
  }
  #classifier(reference: UmlModelReference, fromResourceUri?: string): Node {
    const node = this.#resolve(reference, fromResourceUri);
    if (!this.#is(node, 'Classifier'))
      throw new SemanticDataError([
        this.#issue(
          node,
          '',
          'not-a-model-classifier',
          `'${node.element.metaclass}' is not a model Classifier.`,
        ),
      ]);
    return node;
  }
  #ancestors(node: Node, spend: Work): Set<string> {
    return classifierAncestors(key(node.identity), {
      parents: (id) => this.#parents.get(id)!,
      spend: (id) => spend(this.#nodes.get(id)!),
      cycle: (id) =>
        new SemanticDataError([
          this.#issue(
            this.#nodes.get(id)!,
            'generalization',
            'Classifier-no_cycles_in_generalization',
            'A model Classifier is one of its own transitive general classifiers.',
          ),
        ]),
    });
  }
  parents(reference: UmlModelReference, fromResourceUri?: string): readonly UmlModelIdentity[] {
    const node = this.#classifier(reference, fromResourceUri),
      spend = this.#work();
    return immutableData(
      this.#parents.get(key(node.identity))!.map((id) => {
        spend(node);
        return this.#nodes.get(id)!.identity;
      }),
    );
  }
  allParents(
    reference: UmlModelReference,
    fromResourceUri?: string,
    consumeWork?: () => void,
  ): readonly UmlModelIdentity[] {
    const node = this.#classifier(reference, fromResourceUri),
      local = this.#work(),
      spend: Work = (n) => {
        consumeWork?.();
        local(n);
      };
    return immutableData([...this.#ancestors(node, spend)].map((id) => this.#nodes.get(id)!.identity));
  }
  conformsTo(
    reference: UmlModelReference,
    other: UmlModelReference,
    fromResourceUri?: string,
    consumeWork?: () => void,
  ): boolean {
    const node = this.#classifier(reference, fromResourceUri),
      target = this.#classifier(other, fromResourceUri),
      local = this.#work(),
      spend: Work = (n) => {
        consumeWork?.();
        local(n);
      };
    return (
      key(node.identity) === key(target.identity) || this.#ancestors(node, spend).has(key(target.identity))
    );
  }
  /** UML 2.5.1 Classifier-maySpecializeType evaluates native metaclass kind. */
  maySpecializeType(
    reference: UmlModelReference,
    other: UmlModelReference,
    fromResourceUri?: string,
  ): boolean {
    const node = this.#classifier(reference, fromResourceUri),
      target = this.#classifier(other, fromResourceUri);
    return this.#catalog.isSubtypeOf(node.element.metaclass, target.element.metaclass);
  }
  /** UML 2.5.1 Classifier-isSubstitutableFor follows substitution.contract. */
  isSubstitutableFor(
    reference: UmlModelReference,
    contract: UmlModelReference,
    fromResourceUri?: string,
    consumeWork?: () => void,
  ): boolean {
    const node = this.#classifier(reference, fromResourceUri),
      target = this.#classifier(contract, fromResourceUri),
      local = this.#work('substitution'),
      spend: Work = (n) => {
        consumeWork?.();
        local(n);
      };
    spend(node);
    for (const r of this.relations.referenceSet(node.identity, 'substitution')) {
      const sub = this.#resolve(r);
      spend(node);
      for (const c of this.relations.referenceSet(sub.identity, 'contract')) {
        spend(node);
        if (key(c) === key(target.identity)) return true;
      }
    }
    return false;
  }
  #interfaces(
    reference: UmlModelReference,
    used: boolean,
    inherited: boolean,
    fromResourceUri?: string,
    consumeWork?: () => void,
  ): readonly UmlModelIdentity[] {
    const node = this.#classifier(reference, fromResourceUri),
      local = this.#work(),
      spend: Work = (n) => {
        consumeWork?.();
        local(n);
      };
    // UML 2.5.1 §9.9.4, Classifier-directlyUsedInterfaces. Usage is selected
    // through supplierDependency and collects Interface clients. Realization
    // follows clientDependency and collects Interface suppliers.
    const result = classifierInterfaceSet(key(node.identity), used, inherited, {
      is: (id, type) => this.#is(this.#nodes.get(id)!, type),
      parents: (id) => this.#parents.get(id)!,
      dependencies: (id, used) =>
        (used
          ? this.relations.associationEndSet(
              this.#nodes.get(id)!.identity,
              'A_supplier_supplierDependency-supplierDependency',
            )
          : this.relations.referenceSet(this.#nodes.get(id)!.identity, 'clientDependency')
        ).map(key),
      endpoints: (id, used) =>
        this.relations.referenceSet(this.#nodes.get(id)!.identity, used ? 'client' : 'supplier').map(key),
      spend: (id) => spend(this.#nodes.get(id)!),
      cycle: (id) =>
        new SemanticDataError([
          this.#issue(
            this.#nodes.get(id)!,
            'generalization',
            'Classifier-no_cycles_in_generalization',
            'A model Classifier is one of its own transitive general classifiers.',
          ),
        ]),
    });
    return immutableData([...result].map((id) => this.#nodes.get(id)!.identity));
  }
  directlyRealizedInterfaces(
    reference: UmlModelReference,
    fromResourceUri?: string,
    consumeWork?: () => void,
  ): readonly UmlModelIdentity[] {
    return this.#interfaces(reference, false, false, fromResourceUri, consumeWork);
  }
  directlyUsedInterfaces(
    reference: UmlModelReference,
    fromResourceUri?: string,
    consumeWork?: () => void,
  ): readonly UmlModelIdentity[] {
    return this.#interfaces(reference, true, false, fromResourceUri, consumeWork);
  }
  allRealizedInterfaces(
    reference: UmlModelReference,
    fromResourceUri?: string,
    consumeWork?: () => void,
  ): readonly UmlModelIdentity[] {
    return this.#interfaces(reference, false, true, fromResourceUri, consumeWork);
  }
  allUsedInterfaces(
    reference: UmlModelReference,
    fromResourceUri?: string,
    consumeWork?: () => void,
  ): readonly UmlModelIdentity[] {
    return this.#interfaces(reference, true, true, fromResourceUri, consumeWork);
  }
  #projectMembers(
    kind: 'Feature' | 'StructuralFeature',
    needed: ReadonlySet<string>,
    spend: Work,
  ): MemberProjection {
    let imported = this.#importIntersections.get(kind);
    if (imported === undefined) {
      imported = this.#catalog
        .metaclasses()
        .some(
          (c) =>
            this.#catalog.isSubtypeOf(c.id, kind) && this.#catalog.isSubtypeOf(c.id, 'PackageableElement'),
        );
      this.#importIntersections.set(kind, imported);
    }
    if (imported)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'unsupported-capability',
          code: 'feature-import-policy-unavailable',
          path: '',
          message:
            'The native catalog permits imported ' +
            kind +
            ' members,whose import projection requires a reviewed policy.',
          hint: 'Do not infer complete Feature membership from owned members alone.',
        },
      ]);
    const members = new Map<string, Set<string>>(),
      excluded = new Map<string, Set<string>>();
    for (const id of this.#order)
      if (needed.has(id)) {
        const current = this.#nodes.get(id)!;
        spend(current);
        const owned = this.relations.referenceSet(current.identity, 'ownedMember'),
          direct = new Set<string>(),
          redefined = new Set<string>();
        for (const member of owned) {
          const child = this.#nodes.get(key(member))!;
          spend(current);
          if (this.#is(child, kind)) direct.add(key(member));
          if (this.#is(child, 'RedefinableElement'))
            for (const original of this.relations.referenceSet(member, 'redefinedElement')) {
              spend(current);
              redefined.add(key(original));
            }
        }
        // The normative Namespace-member union contributes ownedMember,
        // feature, memberEnd, role, importedMember and inheritedMember.
        // The catalog proves the Feature/PackageableElement intersection is
        // empty, so importedMember contributes no Features to this projection.
        const directRoles = [
          'feature',
          ...(this.#is(current, 'Association') ? ['memberEnd'] : []),
          ...(this.#is(current, 'StructuredClassifier') ? ['role'] : []),
        ];
        for (const role of directRoles)
          for (const feature of this.relations.referenceSet(current.identity, role)) {
            spend(current);
            if (this.#is(this.#nodes.get(key(feature))!, kind)) direct.add(key(feature));
          }
        const inherited = new Set<string>();
        for (const parent of this.#parents.get(id)!)
          for (const member of members.get(parent)!) {
            spend(current);
            if (
              this.#nodes.get(member)!.element.properties.visibility?.[0] !== 'private' &&
              !redefined.has(member)
            )
              inherited.add(member);
          }
        for (const member of inherited) direct.add(member);
        for (const name of ['member', 'inheritedMember'])
          if (current.element.properties[name] !== undefined) {
            const asserted = (current.element.properties[name] as readonly UmlModelReference[])
              .map((r) => this.#resolve(r, current.identity.resource))
              .filter((n) => this.#is(n, kind))
              .map((n) => key(n.identity));
            const expected = name === 'member' ? direct : inherited;
            if (asserted.length !== expected.size || asserted.some((m) => !expected.has(m)))
              throw new SemanticDataError([
                this.#issue(
                  current,
                  name,
                  kind === 'Feature'
                    ? 'classifier-feature-member-assertion'
                    : 'classifier-structural-member-assertion',
                  'Stored ' + kind + ' member assertions disagree with native ownership/inheritance.',
                ),
              ]);
          }
        members.set(id, direct);
        excluded.set(id, redefined);
      }
    return { members, excluded };
  }
  /** Complete Feature projection;other Namespace member kinds remain separate. */
  allFeatures(
    reference: UmlModelReference,
    fromResourceUri?: string,
    consumeWork?: () => void,
  ): readonly UmlModelIdentity[] {
    const node = this.#classifier(reference, fromResourceUri),
      local = this.#work(),
      spend: Work = (n) => {
        consumeWork?.();
        local(n);
      },
      ancestors = this.#ancestors(node, spend);
    const projection = this.#projectMembers('Feature', new Set([...ancestors, key(node.identity)]), spend);
    return immutableData(
      [...projection.members.get(key(node.identity))!].map((id) => this.#nodes.get(id)!.identity),
    );
  }
  inspectFeatures(): NativeClassifierFeatureReport {
    if (this.#featureReport) return this.#featureReport;
    let classifiers = 0,
      featureMemberships = 0;
    const diagnostics: SemanticDiagnostic[] = [];
    try {
      const spend = this.#work();
      for (const id of this.#order) {
        const child = this.#nodes.get(id)!;
        for (const parentId of this.#parents.get(id)!) {
          spend(child);
          const parent = this.#nodes.get(parentId)!;
          if (!this.#catalog.isSubtypeOf(child.element.metaclass, parent.element.metaclass))
            diagnostics.push({
              ...this.#issue(
                child,
                'generalization',
                'Classifier-specialize_type',
                'A Classifier may specialize only a parent whose native metaclass kind it conforms to.',
              ),
              relatedElements: [parent.identity],
            });
          const final =
            parent.element.properties.isFinalSpecialization?.[0] ??
            nativeDefault(
              this.#catalog.property(parent.element.metaclass, 'isFinalSpecialization'),
              this.#catalog,
            );
          if (typeof final !== 'boolean')
            diagnostics.push(
              this.#issue(
                parent,
                'isFinalSpecialization',
                'classifier-finality-boolean-required',
                'Native finality must have a Boolean value.',
              ),
            );
          else if (final)
            diagnostics.push({
              ...this.#issue(
                child,
                'generalization',
                'Classifier-non_final_parents',
                'A Classifier cannot specialize final parent ' +
                  parent.identity.resource +
                  '#' +
                  parent.identity.ref +
                  '.',
              ),
              relatedElements: [parent.identity],
            });
        }
      }
      const projection = this.#projectMembers('Feature', new Set(this.#order), spend);
      classifiers = projection.members.size;
      for (const members of projection.members.values()) featureMemberships += members.size;
    } catch (error) {
      if (!(error instanceof SemanticDataError)) throw error;
      diagnostics.push(...error.diagnostics);
    }
    return (this.#featureReport = immutableData({
      status: diagnostics.some((d) => d.category === 'invalid-model')
        ? 'invalid'
        : diagnostics.length
          ? 'inconclusive'
          : 'pass-facet',
      classifiers,
      featureMemberships,
      diagnostics,
      fullClassifierSemantics: false,
      fullModelValidation: false,
    }));
  }
  assertFeatures(): void {
    const report = this.inspectFeatures();
    if (report.diagnostics.length) throw new SemanticDataError(report.diagnostics);
  }
  allSlottableFeatures(
    reference: UmlModelReference,
    fromResourceUri?: string,
    consumeWork?: () => void,
  ): readonly UmlModelIdentity[] {
    const node = this.#classifier(reference, fromResourceUri),
      local = this.#work(),
      spend: Work = (n) => {
        consumeWork?.();
        local(n);
      },
      ancestors = this.#ancestors(node, spend),
      needed = new Set([...ancestors, key(node.identity)]);
    const projection = this.#projectMembers('StructuralFeature', needed, spend),
      result = new Set(projection.members.get(key(node.identity))!);
    // UML 2.5.1 §9.9.4, Classifier-allSlottableFeatures also includes private
    // ancestor attributes. The receiving classifier's owned redefinitions
    // exclude their original attributes by resource-qualified identity.
    for (const ancestor of ancestors)
      for (const attribute of this.relations.referenceSet(this.#nodes.get(ancestor)!.identity, 'attribute')) {
        spend(node);
        if (!projection.excluded.get(key(node.identity))!.has(key(attribute))) result.add(key(attribute));
      }
    return immutableData([...result].map((id) => this.#nodes.get(id)!.identity));
  }
}
