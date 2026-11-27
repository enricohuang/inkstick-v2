import { nativeIndexWorkConsumer } from './native-work.js';
import { getUmlMetamodelCatalog } from './catalog.js';
import { NativeClassifierIndex } from './classifiers.js';
import { nativeDefault } from './defaults.js';
import { immutableData } from './immutable.js';
import { NativeOwnershipIndex, type UmlModelIdentity } from './ownership.js';
import { NativeRedefinitionIndex, type NativeRedefinitionDecision } from './redefinitions.js';
import { NativeReferenceRelations } from './relations.js';
import {
  parseUmlModelJson,
  SemanticDataError,
  type SemanticDiagnostic,
  type UmlModelDocument,
  type UmlModelElement,
} from './resources.js';

const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
const ordered = (ids: readonly UmlModelIdentity[]) => [...ids].sort((a, b) => key(a).localeCompare(key(b)));
interface Node {
  readonly identity: UmlModelIdentity;
  readonly element: UmlModelElement;
  readonly path: string;
}
export interface NativeStereotypeInheritance {
  readonly stereotype: UmlModelIdentity;
  readonly isAbstract: boolean;
  readonly generalizations: readonly UmlModelIdentity[];
  readonly parents: readonly UmlModelIdentity[];
  readonly ancestors: readonly UmlModelIdentity[];
  readonly declaredAttributes: readonly UmlModelIdentity[];
  readonly attributes: readonly {
    readonly property: UmlModelIdentity;
    readonly declaringStereotype: UmlModelIdentity;
  }[];
  readonly redefinitions: readonly NativeRedefinitionDecision[];
}

/** Collect Stereotype parents, effective Properties and their declaring owners. */
export class NativeStereotypeInheritanceIndex {
  readonly document: UmlModelDocument;
  readonly relations: NativeReferenceRelations;
  readonly classifiers: NativeClassifierIndex;
  readonly ownership: NativeOwnershipIndex;
  readonly #consumeIndexWork?: () => void;
  readonly #rows: readonly NativeStereotypeInheritance[];

  constructor(
    input: UmlModelDocument,
    options: {
      readonly maxSteps?: number;
      readonly maxReferenceFacts?: number;
      readonly consumeWork?: (identity: UmlModelIdentity) => void;
      readonly consumeIndexWork?: () => void;
    } = {},
  ) {
    const consumeIndexWork = nativeIndexWorkConsumer(options.consumeIndexWork);
    this.#consumeIndexWork = consumeIndexWork;
    const document = parseUmlModelJson(input),
      maxSteps = options.maxSteps ?? 100000,
      nodes = new Map<string, Node>();
    const fail = (
      node: Node | undefined,
      field: string,
      code: string,
      message: string,
      category: SemanticDiagnostic['category'] = 'invalid-model',
    ): never => {
      throw new SemanticDataError([
        {
          severity: 'error',
          category,
          code,
          message,
          path: node ? node.path + '/properties/' + field : '/options/' + field,
          resourceUri: node?.identity.resource,
          elementId: node?.identity.ref,
          hint:
            category === 'inconclusive'
              ? 'Increase the explicit shared work limit;no complete inheritance result was established.'
              : 'Repair the located native Generalization,attribute or scalar;names do not establish ancestry.',
        },
      ]);
    };
    if (!Number.isSafeInteger(maxSteps) || maxSteps < 1)
      fail(
        undefined,
        'maxSteps',
        'stereotype-inheritance-options',
        'Use a positive safe-integer work limit.',
        'malformed-transport',
      );
    if (options.consumeWork !== undefined && typeof options.consumeWork !== 'function')
      fail(
        undefined,
        'consumeWork',
        'stereotype-inheritance-options',
        'The outer work consumer must be trusted host code.',
        'malformed-transport',
      );
    if (document.umlVersion !== '2.5.1')
      fail(
        undefined,
        'umlVersion',
        'stereotype-inheritance-version',
        'This explicit inheritance facet requires native UML2.5.1.',
        'unsupported-capability',
      );
    let steps = 0;
    const spend = (identity: UmlModelIdentity | undefined = nodes.values().next().value?.identity) => {
      consumeIndexWork?.();
      const node = identity ? nodes.get(key(identity)) : undefined;
      if (++steps > maxSteps)
        fail(
          node,
          'generalization',
          'stereotype-inheritance-budget',
          'The shared inheritance request exhausted its declared work limit.',
          'inconclusive',
        );
      if (identity) options.consumeWork?.(identity);
    };
    for (const [ri, resource] of document.resources.entries())
      for (const [ei, element] of resource.elements.entries()) {
        const identity = { resource: resource.uri, ref: element.id };
        nodes.set(key(identity), {
          identity,
          element,
          path: `/resources/${ri}/elements/${ei}`,
        });
        spend(identity);
        for (const values of Object.values(element.properties)) for (const _ of values) spend(identity);
      }
    const catalog = getUmlMetamodelCatalog(document.umlVersion);
    this.relations = new NativeReferenceRelations(document, {
      maxFacts: options.maxReferenceFacts,
      consumeWork: consumeIndexWork,
    });
    this.document = this.relations.document;
    this.ownership = new NativeOwnershipIndex(this.document, { consumeWork: consumeIndexWork });
    this.classifiers = new NativeClassifierIndex(this.relations, {
      maxSteps,
      initializeWork: () => spend(),
      consumeWork: consumeIndexWork,
    });
    // UML 2.5.1 §12.4.9.6 constrains both directions of Stereotype Generalization.
    // A forbidden transitive boundary necessarily contains a forbidden direct edge.
    for (const node of nodes.values()) {
      if (!catalog.isSubtypeOf(node.element.metaclass, 'Classifier')) continue;
      spend(node.identity);
      for (const parent of this.classifiers.parents(node.identity)) {
        spend(node.identity);
        const general = nodes.get(key(parent))!;
        if ((node.element.metaclass === 'Stereotype') !== (general.element.metaclass === 'Stereotype'))
          fail(
            node,
            'generalization',
            'Stereotype-generalize',
            'Stereotypes may generalize or specialize only Stereotypes.',
          );
        const final =
          general.element.properties.isFinalSpecialization?.[0] ??
          nativeDefault(catalog.property(general.element.metaclass, 'isFinalSpecialization'), catalog);
        if (final === true)
          fail(
            node,
            'generalization',
            'Classifier-non_final_parents',
            'A final native Classifier cannot be specialized.',
          );
      }
    }
    let redefinitions: NativeRedefinitionIndex | undefined;
    const rows: NativeStereotypeInheritance[] = [];
    for (const node of nodes.values()) {
      if (node.element.metaclass !== 'Stereotype') continue;
      spend(node.identity);
      const isAbstract =
        node.element.properties.isAbstract?.[0] ??
        nativeDefault(catalog.property('Stereotype', 'isAbstract'), catalog);
      if (typeof isAbstract !== 'boolean')
        fail(
          node,
          'isAbstract',
          'stereotype-abstract-inconclusive',
          'Native abstractness must establish one Boolean value.',
          'inconclusive',
        );
      const declared = this.relations.referenceSet(node.identity, 'ownedAttribute');
      for (const attribute of declared) spend(attribute);
      const features = this.classifiers.allFeatures(node.identity, undefined, () => spend(node.identity));
      const attributes = ordered(
        features.filter((id) => catalog.isSubtypeOf(nodes.get(key(id))!.element.metaclass, 'Property')),
      ).map((property) => {
        spend(property);
        const owner = this.ownership.ownerOf(property);
        if (!owner || nodes.get(key(owner))?.element.metaclass !== 'Stereotype')
          fail(
            node,
            'ownedAttribute',
            'stereotype-attribute-owner',
            'A selected inherited attribute must retain its native declaring Stereotype.',
          );
        return { property, declaringStereotype: owner! };
      });
      const selected = declared.filter((attribute) => {
        spend(attribute);
        return this.relations.referenceSet(attribute, 'redefinedProperty').length > 0;
      });
      let decisions: readonly NativeRedefinitionDecision[] = [];
      if (selected.length) {
        redefinitions ??= new NativeRedefinitionIndex(this.relations, {
          maxSteps,
          consumeWork: spend,
          consumeIndexWork,
        });
        const report = redefinitions.inspectReferences(ordered(selected));
        if (report.diagnostics.length) throw new SemanticDataError(report.diagnostics);
        decisions = [...report.decisions].sort(
          (a, b) =>
            key(a.redefining).localeCompare(key(b.redefining)) ||
            key(a.redefined).localeCompare(key(b.redefined)),
        );
      }
      rows.push({
        stereotype: node.identity,
        isAbstract: isAbstract as boolean,
        generalizations: ordered(this.relations.referenceSet(node.identity, 'generalization')),
        parents: ordered(this.classifiers.parents(node.identity)),
        ancestors: ordered(this.classifiers.allParents(node.identity, undefined, () => spend(node.identity))),
        declaredAttributes: ordered(declared),
        attributes,
        redefinitions: decisions,
      });
    }
    this.#rows = immutableData(rows.sort((a, b) => key(a.stereotype).localeCompare(key(b.stereotype))));
    Object.freeze(this);
  }

  stereotypes(): readonly NativeStereotypeInheritance[] {
    this.#consumeIndexWork?.();
    return this.#rows;
  }
}
