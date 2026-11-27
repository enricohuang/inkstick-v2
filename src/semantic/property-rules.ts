import { nativeWorkConsumer } from './native-work.js';
import {
  NativePropertySubsettingIndex,
  type NativeSubsettingContext,
  type NativePropertySubsettingReport,
} from './property-subsetting.js';
import { nativeDerivedUnionFlagFailures } from './property-derived-union.js';
import { getUmlMetamodelCatalog, type UmlMetamodelCatalog } from './catalog.js';
import { immutableData } from './immutable.js';
import { NativeMultiplicityIndex } from './multiplicity.js';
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
const key = (identity: UmlModelIdentity) => JSON.stringify([identity.resource, identity.ref]);
export interface NativePropertyReport {
  readonly status: 'pass-facet' | 'invalid' | 'inconclusive';
  readonly properties: number;
  readonly subsetting?: NativePropertySubsettingReport;
  readonly checkedCompositeAssociations: number;
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly fullModelValidation: false;
}

/** Selected Property rules and queries,independent of notation and drawing. */
export class NativePropertyIndex {
  readonly relations: NativeReferenceRelations;
  readonly document: UmlModelDocument;
  readonly maxSteps: number;
  readonly capabilities = immutableData({
    derivedUnionFlags: true,
    qualifiedAssociationEnd: true,
    compositeOppositeUpper: true,
    isComposite: true,
    opposite: true,
    typeOfOppositeEnd: true,
    classifierRole: true,
    subsettingContext: true,
    subsettingConstraints: true,
    fullPropertySemantics: false,
    fullModelValidation: false,
  } as const);
  #catalog: UmlMetamodelCatalog;
  #nodes = new Map<string, Node>();
  #references: SemanticReferenceIndex;
  #multiplicity: NativeMultiplicityIndex;
  #report?: NativePropertyReport;
  #subsettingQuery?: NativePropertySubsettingIndex;
  #consumeWork?: () => void;
  constructor(
    input: UmlModelDocument | NativeReferenceRelations,
    options: {
      readonly maxSteps?: number;
      readonly maxReferenceFacts?: number;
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
          code: 'invalid-property-work-budget',
          path: '',
          message: 'Property work budget must be a positive safe integer.',
          hint: 'Supply maxSteps as a positive finite work limit.',
        },
      ]);
    this.relations =
      input instanceof NativeReferenceRelations && options.maxReferenceFacts === undefined
        ? input
        : new NativeReferenceRelations(input instanceof NativeReferenceRelations ? input.document : input, {
            maxFacts: options.maxReferenceFacts,
            consumeWork: this.#consumeWork,
          });
    this.document = this.relations.document;
    this.#catalog = getUmlMetamodelCatalog(this.document.umlVersion);
    this.#references = new SemanticReferenceIndex(this.document);
    this.#multiplicity = new NativeMultiplicityIndex(this.document, { consumeWork: this.#consumeWork });
    for (const [ri, resource] of this.document.resources.entries())
      for (const [ei, element] of resource.elements.entries()) {
        this.#consumeWork?.();
        const identity = immutableData({ resource: resource.uri, ref: element.id });
        this.#nodes.set(key(identity), { identity, element, path: '/resources/' + ri + '/elements/' + ei });
      }
    Object.freeze(this);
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
      path: node.path + '/properties/' + field,
      resourceUri: node.identity.resource,
      elementId: node.identity.ref,
      hint:
        category === 'inconclusive'
          ? 'Supply an implemented native upper-bound interpretation or increase the explicit structural work budget;opaque code remains passive.'
          : 'Repair native Property flags,qualifier/Association roles,the opposite type or upper bound;captions and geometry do not supply these facts.',
    };
  }
  #property(reference: UmlModelReference, fromResourceUri?: string): Node {
    this.#consumeWork?.();
    const result = this.#references.resolve(reference, fromResourceUri);
    if (!result.ok) throw new SemanticDataError([result.diagnostic]);
    const node = this.#nodes.get(key(result.target))!;
    if (!this.#catalog.isSubtypeOf(node.element.metaclass, 'Property'))
      throw new SemanticDataError([
        this.#issue(
          node,
          '',
          'not-a-native-property',
          "'" + node.element.metaclass + "' is not a native Property.",
        ),
      ]);
    return node;
  }
  #composite(node: Node): boolean {
    return node.element.properties.aggregation?.[0] === 'composite';
  }
  isComposite(reference: UmlModelReference, fromResourceUri?: string): boolean {
    return this.#composite(this.#property(reference, fromResourceUri));
  }
  opposite(reference: UmlModelReference, fromResourceUri?: string): UmlModelIdentity | undefined {
    const node = this.#property(reference, fromResourceUri);
    return this.relations.referenceSet(node.identity, 'opposite')[0];
  }
  classifier(reference: UmlModelReference, fromResourceUri?: string): UmlModelIdentity | undefined {
    const node = this.#property(reference, fromResourceUri);
    return this.relations.associationEndSet(node.identity, 'A_attribute_classifier-classifier')[0];
  }
  subsettingContext(reference: UmlModelReference, fromResourceUri?: string): NativeSubsettingContext {
    const n = this.#property(reference, fromResourceUri);
    return (this.#subsettingQuery ??= new NativePropertySubsettingIndex(this.relations, {
      maxSteps: this.maxSteps,
      consumeWork: () => this.#consumeWork?.(),
    })).subsettingContext(n.identity);
  }
  inspect(): NativePropertyReport {
    if (this.#report) return this.#report;
    const properties = [...this.#nodes.values()].filter((node) =>
        this.#catalog.isSubtypeOf(node.element.metaclass, 'Property'),
      ),
      diagnostics: SemanticDiagnostic[] = [];
    let steps = 0,
      checkedCompositeAssociations = 0,
      exhausted = false;
    const subsetSubjects: UmlModelIdentity[] = [];
    let subsetting: NativePropertySubsettingReport | undefined;
    for (const node of properties) {
      this.#consumeWork?.();
      if (++steps > this.maxSteps) {
        diagnostics.push(
          this.#issue(
            node,
            '',
            'property-work-budget-exhausted',
            'Property analysis exceeded its ' + this.maxSteps + '-step budget.',
            'inconclusive',
          ),
        );
        exhausted = true;
        break;
      }
      if (this.relations.referenceSet(node.identity, 'subsettedProperty').length)
        subsetSubjects.push(node.identity);
      for (const failure of nativeDerivedUnionFlagFailures(node.element))
        diagnostics.push(this.#issue(node, failure.field, failure.code, failure.message));
      const associations = this.relations.referenceSet(node.identity, 'association');
      if (this.relations.referenceSet(node.identity, 'qualifier').length && !associations.length)
        diagnostics.push(
          this.#issue(
            node,
            'qualifier',
            'Property-qualified_is_association_end',
            'A qualified Property must be an Association end.',
          ),
        );
      const composite = this.#composite(node),
        stored = node.element.properties.isComposite;
      if (stored !== undefined && stored[0] !== composite)
        diagnostics.push(
          this.#issue(
            node,
            'isComposite',
            'Property-isComposite.1-spec',
            'Stored isComposite disagrees with the aggregation-derived value.',
          ),
        );
      // UML 2.5.1 §9.9.17.8 requires a Classifier-held end's opposite Type
      // to equal its Classifier identity. A subtype is a different end Type.
      const opposite = this.opposite(node.identity);
      if (opposite && !this.relations.referenceSet(node.identity, 'owningAssociation').length)
        try {
          const classifier = this.classifier(node.identity),
            oppositeType = this.relations.referenceSet(opposite, 'type')[0];
          if (
            (classifier === undefined) !== (oppositeType === undefined) ||
            (classifier && oppositeType && key(classifier) !== key(oppositeType))
          )
            diagnostics.push(
              this.#issue(
                node,
                'opposite',
                'Property-type_of_opposite_end',
                'The classifier association end of ' +
                  node.identity.ref +
                  ' must be the exact type of opposite ' +
                  opposite.resource +
                  '#' +
                  opposite.ref +
                  ';subtyping or ownership names do not replace identity.',
              ),
            );
        } catch (error) {
          if (!(error instanceof SemanticDataError)) throw error;
          diagnostics.push(...error.diagnostics);
        }
      if (!composite || !associations.length) continue;
      checkedCompositeAssociations++;
      if (!opposite) {
        diagnostics.push(
          this.#issue(
            node,
            'association',
            'composite-opposite-inconclusive',
            'The composite end has no binary opposite for the required upper-bound query.',
            'inconclusive',
          ),
        );
        continue;
      }
      try {
        // The multiplicity_of_composite constraint limits the opposite end.
        // The composite Property's own multiplicity can remain unbounded.
        const upper = this.#multiplicity.upperBound(opposite);
        if (upper === '*' || BigInt(upper) > 1n)
          diagnostics.push(
            this.#issue(
              node,
              'association',
              'Property-multiplicity_of_composite',
              'The composing opposite end must have an upper bound at most one.',
            ),
          );
      } catch (error) {
        if (!(error instanceof SemanticDataError)) throw error;
        diagnostics.push(...error.diagnostics);
      }
    }
    if (subsetSubjects.length && !exhausted)
      try {
        subsetting = new NativePropertySubsettingIndex(this.relations, {
          maxSteps: this.maxSteps,
          consumeWork: (id) => {
            this.#consumeWork?.();
            if (++steps > this.maxSteps) {
              const n = this.#nodes.get(key(id))!;
              throw new SemanticDataError([
                {
                  ...this.#issue(
                    n,
                    'subsettedProperty',
                    'property-work-budget-exhausted',
                    'Property and subsetting analysis exceeded the shared ' + this.maxSteps + '-step budget.',
                    'inconclusive',
                  ),
                  path: n.path,
                },
              ]);
            }
          },
        }).inspectReferences(subsetSubjects);
        diagnostics.push(...subsetting.diagnostics);
      } catch (error) {
        if (!(error instanceof SemanticDataError)) throw error;
        diagnostics.push(...error.diagnostics);
      }
    return (this.#report = immutableData({
      status: diagnostics.some((d) => d.category === 'invalid-model')
        ? 'invalid'
        : diagnostics.length
          ? 'inconclusive'
          : 'pass-facet',
      properties: properties.length,
      ...(subsetting ? { subsetting } : {}),
      checkedCompositeAssociations,
      diagnostics,
      fullModelValidation: false,
    }));
  }
  assertProperties(): void {
    const report = this.inspect();
    if (report.diagnostics.length) throw new SemanticDataError(report.diagnostics);
  }
}
