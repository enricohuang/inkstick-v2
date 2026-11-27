import { nativeWorkConsumer } from './native-work.js';
import { getUmlMetamodelCatalog, type UmlMetamodelCatalog } from './catalog.js';
import { NativeClassifierIndex } from './classifiers.js';
import { immutableData } from './immutable.js';
import type { UmlModelIdentity } from './ownership.js';
import { NativeReferenceRelations } from './relations.js';
import {
  SemanticDataError,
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
export interface NativeAssociationReport {
  readonly status: 'pass-facet' | 'invalid' | 'inconclusive';
  readonly associations: number;
  readonly checkedSpecializations: number;
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly fullModelValidation: false;
}

/** Association validation from OMG UML 2.5.1 §§11.5.3.1 and 11.8.1.
 * Constraint IDs come from https://www.omg.org/spec/UML/20161101/UML.xmi. */
export class NativeAssociationIndex {
  readonly classifiers: NativeClassifierIndex;
  readonly document: UmlModelDocument;
  readonly maxSteps: number;
  readonly capabilities = immutableData({
    endTyping: true,
    naryOwnership: true,
    binaryAggregation: true,
    directSpecialization: true,
    explicitMemberEndOrder: true,
    fullModelValidation: false,
  } as const);
  #catalog: UmlMetamodelCatalog;
  #nodes = new Map<string, Node>();
  #report?: NativeAssociationReport;
  #consumeWork?: () => void;
  constructor(
    input: UmlModelDocument | NativeReferenceRelations | NativeClassifierIndex,
    options: {
      readonly maxSteps?: number;
      readonly maxClassifierSteps?: number;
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
          code: 'invalid-association-work-budget',
          path: '',
          message: 'Association work budget must be a positive safe integer.',
          hint: 'Supply maxSteps as a positive explicit work limit.',
        },
      ]);
    this.classifiers =
      input instanceof NativeClassifierIndex && options.maxClassifierSteps === undefined
        ? input
        : new NativeClassifierIndex(input instanceof NativeClassifierIndex ? input.relations : input, {
            maxSteps: options.maxClassifierSteps,
            consumeWork: this.#consumeWork,
          });
    this.document = this.classifiers.document;
    this.#catalog = getUmlMetamodelCatalog(this.document.umlVersion);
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
          ? 'Supply explicit ordered memberEnd references or increase the declared Classifier/Association work budget;no complete result was established.'
          : 'Repair native Association end/type/ownership/aggregation or direct specialization facts;drawing layout and labels do not establish these semantics.',
    };
  }
  #isAssociation(node: Node): boolean {
    return this.#catalog.isSubtypeOf(node.element.metaclass, 'Association');
  }
  #order(node: Node): readonly UmlModelIdentity[] | undefined {
    // Association-specialized_end_types pairs memberEnd values by position.
    // The reference closure supplies membership sets. Only an explicit
    // memberEnd array establishes the order for this comparison.
    const values = node.element.properties.memberEnd;
    if (values === undefined) return undefined;
    return values.map((value) => {
      const ref = value as UmlModelReference;
      return { resource: ref.resource ?? node.identity.resource, ref: ref.ref };
    });
  }
  endTypes(reference: UmlModelReference, fromResourceUri?: string): readonly UmlModelIdentity[] {
    this.#consumeWork?.();
    return this.classifiers.relations.referenceSet(reference, 'endType', fromResourceUri);
  }
  inspect(): NativeAssociationReport {
    if (this.#report) return this.#report;
    const relations = this.classifiers.relations,
      diagnostics: SemanticDiagnostic[] = [];
    const associations = [...this.#nodes.values()].filter((node) => this.#isAssociation(node));
    let steps = 0,
      checkedSpecializations = 0;
    const spend = (node: Node) => {
      this.#consumeWork?.();
      if (++steps > this.maxSteps)
        throw new SemanticDataError([
          this.#issue(
            node,
            'memberEnd',
            'association-work-budget-exhausted',
            'Association analysis exceeded its ' + this.maxSteps + '-step budget.',
            'inconclusive',
          ),
        ]);
    };
    try {
      for (const node of associations) {
        spend(node);
        const ends = relations.referenceSet(node.identity, 'memberEnd');
        const owned = new Set(relations.referenceSet(node.identity, 'ownedEnd').map(key));
        // Association-association_ends distinguishes memberEnd from ownedEnd.
        // A binary association can have classifier-owned member ends.
        const aggregations: string[] = [];
        for (const end of ends) {
          spend(node);
          const property = this.#nodes.get(key(end))!;
          if (!relations.referenceSet(end, 'type').length)
            diagnostics.push(
              this.#issue(
                property,
                'type',
                'Association-ends_must_be_typed',
                'Every Association memberEnd must have a native Type.',
              ),
            );
          aggregations.push((property.element.properties.aggregation?.[0] as string) ?? 'none');
        }
        if (ends.length > 2 && ends.some((end) => !owned.has(key(end))))
          diagnostics.push(
            this.#issue(
              node,
              'ownedEnd',
              'Association-association_ends',
              'An Association with more than two ends must own every memberEnd.',
            ),
          );
        if (
          aggregations.some((value) => value !== 'none') &&
          (ends.length !== 2 || !aggregations.includes('none'))
        )
          diagnostics.push(
            this.#issue(
              node,
              'memberEnd',
              'Association-binary_associations',
              'Aggregation requires exactly two ends and at least one end with aggregation none.',
            ),
          );
        for (const parentId of this.classifiers.parents(node.identity)) {
          spend(node);
          const parent = this.#nodes.get(key(parentId))!;
          if (!this.#isAssociation(parent)) continue;
          checkedSpecializations++;
          const parentEnds = relations.referenceSet(parentId, 'memberEnd');
          if (parentEnds.length !== ends.length) {
            diagnostics.push(
              this.#issue(
                node,
                'memberEnd',
                'Association-specialized_end_number',
                'An Association and each direct Association parent must have the same number of ends.',
              ),
            );
            continue;
          }
          const ordered = this.#order(node),
            parentOrder = this.#order(parent);
          if (!ordered || !parentOrder) {
            diagnostics.push(
              this.#issue(
                node,
                'memberEnd',
                'association-end-order-inconclusive',
                'Positional end-type specialization requires explicit memberEnd order on both Associations.',
                'inconclusive',
              ),
            );
            continue;
          }
          for (let index = 0; index < ordered.length; index++) {
            spend(node);
            const specific = relations.referenceSet(ordered[index]!, 'type')[0],
              general = relations.referenceSet(parentOrder[index]!, 'type')[0];
            // The separate typing invariant diagnoses absent required Types.
            if (!specific || !general) continue;
            if (
              !this.#catalog.isSubtypeOf(this.#nodes.get(key(specific))!.element.metaclass, 'Classifier') ||
              !this.#catalog.isSubtypeOf(this.#nodes.get(key(general))!.element.metaclass, 'Classifier')
            ) {
              diagnostics.push(
                this.#issue(
                  node,
                  'memberEnd',
                  'association-type-conformance-inconclusive',
                  'This Type has no implemented Classifier conformance interpretation.',
                  'inconclusive',
                ),
              );
              continue;
            }
            if (!this.classifiers.conformsTo(specific, general))
              diagnostics.push(
                this.#issue(
                  node,
                  'memberEnd',
                  'Association-specialized_end_types',
                  'End ' +
                    (index + 1) +
                    ' does not reach the same Type or a subtype of its corresponding direct-parent end.',
                ),
              );
          }
        }
      }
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
      associations: associations.length,
      checkedSpecializations,
      diagnostics,
      fullModelValidation: false,
    }));
  }
  assertAssociations(): void {
    const report = this.inspect();
    if (report.diagnostics.length) throw new SemanticDataError(report.diagnostics);
  }
}
