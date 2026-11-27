import {
  inspectNativePrimitiveSlots,
  isNativePrimitiveSlotValue,
  type NativePrimitiveSlotReport,
} from './primitive-slots.js';
import { getUmlMetamodelCatalog, type UmlMetamodelCatalog } from './catalog.js';
import { NativeClassifierIndex } from './classifiers.js';
import { nativeWorkConsumer } from './native-work.js';
import { immutableData } from './immutable.js';
import { NativeMultiplicityIndex } from './multiplicity.js';
import type { UmlModelIdentity } from './ownership.js';
import { NativeReferenceRelations } from './relations.js';
import {
  SemanticDataError,
  type SemanticDiagnostic,
  type UmlModelDocument,
  type UmlModelElement,
} from './resources.js';

export interface NativeInstanceReport {
  readonly status: 'pass-facet' | 'invalid' | 'inconclusive';
  readonly instances: number;
  readonly slots: number;
  readonly instanceValues: number;
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly primitiveSlots?: readonly NativePrimitiveSlotReport[];
  readonly fullModelValidation: false;
}
interface Node {
  readonly identity: UmlModelIdentity;
  readonly element: UmlModelElement;
  readonly path: string;
}
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);

/** Interpret InstanceSpecification and Slot facts from UML 2.5.1 §9.8.3. */
export class NativeInstanceIndex {
  readonly classifiers: NativeClassifierIndex;
  readonly document: UmlModelDocument;
  readonly capabilities = immutableData({
    slotFeatureChecks: true,
    instanceValueAssignment: true,
    knownSlotMultiplicity: true,
    primitiveSlotValues: true,
    primitiveCollectionChecks: true,
    arbitraryValueEvaluation: false,
    fullModelValidation: false,
  } as const);
  #catalog: UmlMetamodelCatalog;
  #nodes = new Map<string, Node>();
  #multiplicity: NativeMultiplicityIndex;
  #report?: NativeInstanceReport;
  #consumeWork?: () => void;
  constructor(
    input: UmlModelDocument | NativeReferenceRelations | NativeClassifierIndex,
    options: { readonly maxClassifierSteps?: number; readonly consumeWork?: () => void } = {},
  ) {
    this.#consumeWork = nativeWorkConsumer(options.consumeWork);
    this.classifiers =
      input instanceof NativeClassifierIndex && options.maxClassifierSteps === undefined
        ? input
        : new NativeClassifierIndex(input instanceof NativeClassifierIndex ? input.relations : input, {
            maxSteps: options.maxClassifierSteps,
            consumeWork: this.#consumeWork,
          });
    this.document = this.classifiers.document;
    this.#catalog = getUmlMetamodelCatalog(this.document.umlVersion);
    this.#multiplicity = new NativeMultiplicityIndex(this.document, { consumeWork: this.#consumeWork });
    for (const [ri, resource] of this.document.resources.entries())
      for (const [ei, element] of resource.elements.entries()) {
        this.#consumeWork?.();
        const identity = immutableData({ resource: resource.uri, ref: element.id });
        this.#nodes.set(key(identity), { identity, element, path: `/resources/${ri}/elements/${ei}` });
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
          ? 'Supply explicit classifier information or an implemented value/bound interpretation;opaque bodies remain passive.'
          : 'Use a slottable definingFeature and values conforming to its native type/multiplicity;do not infer types from captions.',
    };
  }
  inspect(): NativeInstanceReport {
    if (this.#report) return this.#report;
    const relations = this.classifiers.relations,
      diagnostics: SemanticDiagnostic[] = [];
    let instances = 0,
      slots = 0,
      instanceValues = 0;
    const primitiveRequests: { slot: UmlModelIdentity; feature: UmlModelIdentity }[] = [];
    let primitiveSlots: readonly NativePrimitiveSlotReport[] | undefined;
    for (const instance of this.#nodes.values()) {
      this.#consumeWork?.();
      if (!this.#catalog.isSubtypeOf(instance.element.metaclass, 'InstanceSpecification')) continue;
      instances++;
      // UML 2.5.1 §9.9.9.6 compares definingFeature identities across all
      // classifiers of this instance. allSlottableFeatures also checks inheritance.
      const types = relations.referenceSet(instance.identity, 'classifier'),
        allowed = new Set<string>(),
        seen = new Set<string>();
      for (const type of types) {
        this.#consumeWork?.();
        for (const feature of this.classifiers.allSlottableFeatures(type)) {
          this.#consumeWork?.();
          allowed.add(key(feature));
        }
      }
      for (const slotId of relations.referenceSet(instance.identity, 'slot')) {
        this.#consumeWork?.();
        slots++;
        const slot = this.#nodes.get(key(slotId))!,
          featureId = relations.referenceSet(slotId, 'definingFeature')[0]!,
          feature = this.#nodes.get(key(featureId))!;
        if (!allowed.has(key(featureId)))
          diagnostics.push(
            this.#issue(
              slot,
              'definingFeature',
              'InstanceSpecification-defining_feature',
              'The definingFeature is not slottable for any declared classifier of the owning InstanceSpecification.',
            ),
          );
        if (seen.has(key(featureId)))
          diagnostics.push(
            this.#issue(
              slot,
              'definingFeature',
              'InstanceSpecification-structural_feature',
              'Another Slot of this InstanceSpecification already has the same definingFeature identity.',
            ),
          );
        seen.add(key(featureId));
        const requiredTypes = relations.referenceSet(featureId, 'type'),
          values = relations.referenceSet(slotId, 'value');
        const primitive = values.some((id) => {
          this.#consumeWork?.();
          return isNativePrimitiveSlotValue(this.#nodes.get(key(id))!.element.metaclass);
        });
        if (primitive) primitiveRequests.push({ slot: slotId, feature: featureId });
        let countKnown = true;
        for (const valueId of values) {
          this.#consumeWork?.();
          const value = this.#nodes.get(key(valueId))!;
          if (value.element.metaclass !== 'InstanceValue') {
            countKnown = false;
            if (!primitive)
              diagnostics.push(
                this.#issue(
                  slot,
                  'value',
                  'slot-value-interpretation-inconclusive',
                  `Interpretation of '${value.element.metaclass}' in Slot values is not implemented.`,
                  'inconclusive',
                ),
              );
            continue;
          }
          instanceValues++;
          if (!requiredTypes.length) continue;
          const represented = relations.referenceSet(valueId, 'instance')[0]!,
            actual = relations.referenceSet(represented, 'classifier');
          if (!actual.length) {
            diagnostics.push(
              this.#issue(
                value,
                'instance',
                'instance-value-classification-inconclusive',
                'A typed Slot value has no declared instance classifier.',
                'inconclusive',
              ),
            );
            continue;
          }
          for (const required of requiredTypes) {
            this.#consumeWork?.();
            const target = this.#nodes.get(key(required))!;
            if (!this.#catalog.isSubtypeOf(target.element.metaclass, 'Classifier')) {
              diagnostics.push(
                this.#issue(
                  slot,
                  'value',
                  'slot-type-interpretation-inconclusive',
                  'The required Type has no implemented classifier interpretation.',
                  'inconclusive',
                ),
              );
              continue;
            }
            if (
              !actual.some((type) => {
                this.#consumeWork?.();
                return this.classifiers.conformsTo(type, required);
              })
            )
              diagnostics.push(
                this.#issue(
                  value,
                  'instance',
                  'slot-value-type',
                  'No declared value classifier conforms to the definingFeature type.',
                ),
              );
          }
        }
        // The primitive facet counts denotations, including mixed slots. A
        // stored LiteralNull references an element but denotes no Slot value.
        if (primitive) continue;
        const bounds = this.#multiplicity.inspect(featureId);
        diagnostics.push(...bounds.diagnostics);
        if (countKnown && bounds.status === 'computed') {
          const count = BigInt(values.length),
            m = bounds.multiplicity;
          if (count < BigInt(m.lower) || (m.upper !== '*' && count > BigInt(m.upper)))
            diagnostics.push(
              this.#issue(
                slot,
                'value',
                'slot-value-multiplicity',
                `The Slot has ${count} known values;the definingFeature requires ${m.lower}..${m.upper}.`,
              ),
            );
        }
      }
    }
    if (primitiveRequests.length)
      try {
        primitiveSlots = inspectNativePrimitiveSlots(this.classifiers, primitiveRequests, {
          consumeWork: this.#consumeWork,
        });
        diagnostics.push(...primitiveSlots.flatMap((r) => r.diagnostics));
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
      instances,
      slots,
      instanceValues,
      diagnostics,
      ...(primitiveSlots ? { primitiveSlots } : {}),
      fullModelValidation: false,
    }));
  }
  assertInstances(): void {
    const report = this.inspect();
    if (report.diagnostics.length) throw new SemanticDataError(report.diagnostics);
  }
}
