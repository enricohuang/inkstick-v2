import { NativeClassifierIndex } from './classifiers.js';
import { getUmlMetamodelCatalog } from './catalog.js';
import { NativeMultiplicityIndex, type NativeMultiplicity } from './multiplicity.js';
import {
  NativeValueSpecificationIndex,
  type NativeValueQueryValue,
  type NativeValueQueryResult,
  type NativeValueQueryName,
} from './value-specifications.js';
import {
  NativePrimitiveTypeIndex,
  type NativePrimitiveKind,
  type NativePrimitiveDomainBinding,
} from './primitive-types.js';
import { nativeRealValueKey } from './properties.js';
import { immutableData } from './immutable.js';
import { nativeWorkConsumer } from './native-work.js';

import { SemanticDataError, type SemanticDiagnostic, type UmlModelElement } from './resources.js';
import type { UmlModelIdentity } from './ownership.js';
interface Node {
  identity: UmlModelIdentity;
  element: UmlModelElement;
  path: string;
}
export interface NativePrimitiveSlotValue {
  readonly source: UmlModelIdentity;
  readonly kind: 'primitive' | 'no-value' | 'fresh-object' | 'unknown';
  readonly value?: NativeValueQueryValue;
  readonly query?: NativeValueQueryResult;
  readonly relatedInstance?: UmlModelIdentity;
}
export interface NativePrimitiveSlotTypeCheck {
  readonly source: UmlModelIdentity;
  readonly requiredType: UmlModelIdentity;
  readonly contract: 'feature' | 'value';
  readonly binding?: NativePrimitiveDomainBinding;
  readonly status: 'compatible' | 'incompatible' | 'inconclusive';
}
export interface NativePrimitiveSlotReport {
  readonly slot: UmlModelIdentity;
  readonly feature: UmlModelIdentity;
  readonly status: 'pass-facet' | 'invalid' | 'inconclusive';
  readonly values: readonly NativePrimitiveSlotValue[];
  readonly typeChecks: readonly NativePrimitiveSlotTypeCheck[];
  readonly cardinality?: string;
  readonly multiplicity?: NativeMultiplicity;
  readonly orderKnown: boolean;
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly fullPrimitiveSlotSemantics: false;
  readonly fullValueSemantics: false;
  readonly fullModelValidation: false;
}
export const isNativePrimitiveSlotValue = (metaclass: string): boolean =>
  [
    'LiteralBoolean',
    'LiteralInteger',
    'LiteralReal',
    'LiteralString',
    'LiteralUnlimitedNatural',
    'LiteralNull',
    'StringExpression',
  ].includes(metaclass);
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]),
  numeric = (kind: string) => ['integer', 'real', 'unlimitedNatural'].includes(kind);
/** Check denotations and collections for the Slot contract in UML 2.5.1 §9.8.3. */
export function inspectNativePrimitiveSlots(
  classifiers: NativeClassifierIndex,
  requests: readonly { slot: UmlModelIdentity; feature: UmlModelIdentity }[],
  options: { readonly consumeWork?: () => void } = {},
): readonly NativePrimitiveSlotReport[] {
  const consumeWork = nativeWorkConsumer(options.consumeWork);
  const document = classifiers.document,
    relations = classifiers.relations,
    catalog = getUmlMetamodelCatalog(document.umlVersion),
    nodes = new Map<string, Node>(),
    maxSteps = classifiers.maxSteps;
  let steps = 0;
  for (const [ri, r] of document.resources.entries())
    for (const [ei, e] of r.elements.entries()) {
      consumeWork?.();
      const identity = immutableData({ resource: r.uri, ref: e.id });
      nodes.set(key(identity), { identity, element: e, path: '/resources/' + ri + '/elements/' + ei });
    }
  const issue = (
    n: Node,
    code: string,
    message: string,
    category: SemanticDiagnostic['category'] = 'inconclusive',
    relatedElements: readonly UmlModelIdentity[] = [],
  ): SemanticDiagnostic => ({
    severity: 'error',
    category,
    code,
    path: n.path,
    resourceUri: n.identity.resource,
    elementId: n.identity.ref,
    relatedElements,
    message,
    hint:
      category === 'invalid-model'
        ? 'Repair the exact native value,known standard Type,multiplicity or collection flags;captions do not establish compatibility.'
        : 'Load the selected standard primitive library or provide evaluable ordered values;unimplemented conversions/equality remain explicit and opaque code stays passive.',
  });
  const spend = (id: UmlModelIdentity) => {
    consumeWork?.();
    if (++steps > maxSteps)
      throw new SemanticDataError([
        issue(
          nodes.get(key(id))!,
          'primitive-slot-work-budget-exhausted',
          'Primitive Slot checks exceeded the shared ' + maxSteps + '-step budget.',
        ),
      ]);
  };
  const primitives = new NativePrimitiveTypeIndex(relations, { consumeWork }),
    values = new NativeValueSpecificationIndex(relations, {
      maxSteps,
      consumeWork: spend,
      consumeIndexWork: consumeWork,
    }),
    bounds = new NativeMultiplicityIndex(document, { consumeWork }),
    reports: NativePrimitiveSlotReport[] = [];
  for (const request of requests) {
    const slot = nodes.get(key(request.slot))!,
      feature = nodes.get(key(request.feature))!,
      diagnostics: SemanticDiagnostic[] = [],
      denotations: NativePrimitiveSlotValue[] = [],
      typeChecks: NativePrimitiveSlotTypeCheck[] = [];
    let countKnown = true,
      count = 0n;
    spend(slot.identity);
    // UML 2.5.1 §9.9.20.4 orders Slot::value. Keep stored sequence
    // and distinguish it from unordered membership recovered by the relation index.
    const ids = relations.referenceSet(slot.identity, 'value'),
      stored = slot.element.properties.value,
      orderedIds = stored
        ? stored.map((r) => {
            const ref = r as UmlModelIdentity;
            return { resource: ref.resource ?? slot.identity.resource, ref: ref.ref };
          })
        : ids;
    const compatibility = (
      source: Node,
      value: NativeValueQueryValue,
      required: UmlModelIdentity,
      contract: 'feature' | 'value',
    ) => {
      spend(source.identity);
      const binding = primitives.lookup(required),
        kind = value.kind;
      let status: NativePrimitiveSlotTypeCheck['status'] = 'inconclusive';
      if (binding) {
        if (binding.kind === kind) status = 'compatible';
        else if (!numeric(binding.kind) || !numeric(kind)) status = 'incompatible';
        else if (
          (binding.kind === 'unlimitedNatural' &&
            kind === 'integer' &&
            BigInt((value as { value: string }).value) < 0n) ||
          (kind === 'unlimitedNatural' && (value as { value: string }).value === '*')
        )
          status = 'incompatible';
      }
      typeChecks.push({
        source: source.identity,
        requiredType: required,
        contract,
        ...(binding ? { binding } : {}),
        status,
      });
      if (status !== 'compatible')
        diagnostics.push(
          issue(
            source,
            status === 'incompatible' ? 'slot-primitive-type' : 'slot-primitive-type-inconclusive',
            status === 'incompatible'
              ? 'A known primitive value does not conform to this disjoint standard primitive domain.'
              : 'The required domain or cross-numeric assignment has no implemented interpretation.',
            status === 'incompatible' ? 'invalid-model' : 'inconclusive',
            [slot.identity, required],
          ),
        );
    };
    for (const id of orderedIds) {
      spend(id);
      const n = nodes.get(key(id))!,
        type = n.element.metaclass;
      if (type === 'InstanceValue') {
        const represented = relations.referenceSet(id, 'instance')[0]!,
          specifications = relations.referenceSet(represented, 'specification'),
          types = relations.referenceSet(represented, 'classifier');
        const fresh =
          !specifications.length &&
          types.length > 0 &&
          types.every((t) => catalog.isSubtypeOf(nodes.get(key(t))!.element.metaclass, 'Class'));
        if (specifications.length) {
          countKnown = false;
          diagnostics.push(
            issue(
              n,
              'slot-instance-value-evaluation-inconclusive',
              'An InstanceValue specification needs its own complete value evaluation.',
            ),
          );
        } else count++;
        denotations.push({
          source: id,
          kind: fresh ? 'fresh-object' : 'unknown',
          relatedInstance: represented,
        });
        continue;
      }
      if (!isNativePrimitiveSlotValue(type)) {
        countKnown = false;
        denotations.push({ source: id, kind: 'unknown' });
        diagnostics.push(
          issue(
            n,
            'slot-value-interpretation-inconclusive',
            'The Slot value has no implemented primitive denotation.',
          ),
        );
        continue;
      }
      const query: NativeValueQueryName =
        type === 'LiteralNull'
          ? 'isNull'
          : (
              {
                LiteralBoolean: 'booleanValue',
                LiteralInteger: 'integerValue',
                LiteralReal: 'realValue',
                LiteralString: 'stringValue',
                LiteralUnlimitedNatural: 'unlimitedValue',
                StringExpression: 'stringValue',
              } as Record<string, NativeValueQueryName>
            )[type]!;
      let result: NativeValueQueryResult;
      try {
        result = values.query(id, query);
      } catch (error) {
        if (!(error instanceof SemanticDataError)) throw error;
        if (error.diagnostics.some((d) => d.code.includes('budget-exhausted'))) throw error;
        diagnostics.push(...error.diagnostics);
        countKnown = false;
        denotations.push({ source: id, kind: 'unknown' });
        continue;
      }
      // UML 2.5.1 §8.2.3 defines LiteralNull as an absence of value.
      if (type === 'LiteralNull') {
        denotations.push({ source: id, kind: 'no-value', query: result });
        continue;
      }
      if (result.value.kind === 'null') {
        countKnown = false;
        denotations.push({ source: id, kind: 'unknown', query: result });
        diagnostics.push(
          issue(
            n,
            'slot-primitive-value-inconclusive',
            'An absent non-null literal value has no known primitive denotation.',
          ),
        );
        continue;
      }
      count++;
      denotations.push({ source: id, kind: 'primitive', value: result.value, query: result });
      for (const required of relations.referenceSet(feature.identity, 'type'))
        compatibility(n, result.value, required, 'feature');
      for (const required of relations.referenceSet(n.identity, 'type'))
        compatibility(n, result.value, required, 'value');
    }
    const interval = bounds.inspect(feature.identity);
    diagnostics.push(...interval.diagnostics);
    let multiplicity: NativeMultiplicity | undefined,
      orderKnown = true;
    if (interval.status === 'computed') {
      multiplicity = interval.multiplicity;
      orderKnown = !multiplicity.isOrdered || orderedIds.length <= 1 || stored !== undefined;
      if (!orderKnown)
        diagnostics.push(
          issue(
            slot,
            'primitive-slot-order-inconclusive',
            'Native ordered Slot values have known membership without an established sequence.',
          ),
        );
      if (
        countKnown &&
        (count < BigInt(multiplicity.lower) ||
          (multiplicity.upper !== '*' && count > BigInt(multiplicity.upper)))
      )
        diagnostics.push(
          issue(
            slot,
            'slot-value-multiplicity',
            'The Slot denotes ' +
              count +
              ' known values;the definingFeature requires ' +
              multiplicity.lower +
              '..' +
              multiplicity.upper +
              '.',
            'invalid-model',
          ),
        );
      if (multiplicity.isUnique && (multiplicity.upper === '*' || BigInt(multiplicity.upper) > 1n)) {
        const seen = new Map<string, UmlModelIdentity>();
        let unknownEquality = denotations.some((d) => d.kind === 'unknown'),
          primitiveKinds = new Set<string>();
        for (const d of denotations) {
          spend(d.source);
          if (d.kind === 'no-value') continue;
          let identity: string | undefined;
          if (d.kind === 'fresh-object') identity = 'fresh:' + key(d.source);
          // Compare typed denotations before enforcing isUnique. Normalize
          // Real and Integer atoms exactly, without JavaScript Number rounding.
          if (d.kind === 'primitive' && d.value) {
            const v = d.value;
            primitiveKinds.add(v.kind);
            identity = JSON.stringify([
              v.kind,
              v.kind === 'real'
                ? nativeRealValueKey(v.value)
                : v.kind === 'integer'
                  ? BigInt(v.value).toString()
                  : 'value' in v
                    ? v.value
                    : null,
            ]);
          }
          if (identity !== undefined) {
            const previous = seen.get(identity);
            if (previous)
              diagnostics.push(
                issue(
                  slot,
                  'slot-value-uniqueness',
                  'Distinct ValueSpecifications denote equal values in a unique multivalued collection.',
                  'invalid-model',
                  [previous, d.source],
                ),
              );
            else seen.set(identity, d.source);
          }
        }
        if ([...primitiveKinds].filter(numeric).length > 1) unknownEquality = true;
        if (unknownEquality && denotations.filter((d) => d.kind !== 'no-value').length > 1)
          diagnostics.push(
            issue(
              slot,
              'slot-value-equality-inconclusive',
              'Unique collection equality is not fully known for these mixed/unevaluated values.',
            ),
          );
      }
    }
    reports.push({
      slot: slot.identity,
      feature: feature.identity,
      status: diagnostics.some((d) => d.category === 'invalid-model')
        ? 'invalid'
        : diagnostics.length
          ? 'inconclusive'
          : 'pass-facet',
      values: denotations,
      typeChecks,
      ...(countKnown ? { cardinality: count.toString() } : {}),
      ...(multiplicity ? { multiplicity } : {}),
      orderKnown,
      diagnostics,
      fullPrimitiveSlotSemantics: false,
      fullValueSemantics: false,
      fullModelValidation: false,
    });
  }
  return immutableData(reports);
}
