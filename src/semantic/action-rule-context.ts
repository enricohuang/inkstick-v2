import { nativeDefault } from './defaults.js';
import { getUmlMetamodelCatalog, type UmlMetamodelCatalog, type MetamodelDefinition } from './catalog.js';
import { immutableData } from './immutable.js';
import { NativeReferenceRelations } from './relations.js';
import { NativeStoredPropertyIndex } from './properties.js';
import { NativePinIndex, type NativePinQuerySource } from './pins.js';
import { NativeClassifierIndex } from './classifiers.js';
import { NativePrimitiveTypeIndex } from './primitive-types.js';
import { NativeMultiplicityIndex, type NativeMultiplicity } from './multiplicity.js';
import { orderedNativeSubset } from './ordered.js';
import type { LoopRuleGraph } from './loop-rules.js';
import {
  SemanticReferenceIndex,
  SemanticDataError,
  parseUmlModelJson,
  type UmlModelDocument,
  type UmlModelElement,
  type UmlModelReference,
  type SemanticDiagnostic,
} from './resources.js';
import type { UmlModelIdentity } from './ownership.js';
import type { NativeActivityDecision } from './activities.js';
interface Node {
  identity: UmlModelIdentity;
  element: UmlModelElement;
  path: string;
}
const key = (r: UmlModelIdentity) => JSON.stringify([r.resource, r.ref]);
export interface ActionRuleGraph extends LoopRuleGraph {
  booleanType(pin: string): boolean;
}
export interface ActionRuleReport {
  readonly status: 'pass-facet' | 'invalid' | 'inconclusive';
  readonly decisions: readonly NativeActivityDecision[];
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly rules: readonly string[];
  readonly queries: readonly NativePinQuerySource[];
  readonly fullModelValidation: false;
}
/** Shared native Action rule host. Every consumer supplies its own source rules. */
export class NativeActionRuleContext {
  readonly document: UmlModelDocument;
  readonly relations: NativeReferenceRelations;
  readonly maxSteps: number;
  readonly catalog: UmlMetamodelCatalog;
  readonly nodes = new Map<string, Node>();
  readonly family: 'loop' | 'conditional';
  #references: SemanticReferenceIndex;
  #multiplicity: NativeMultiplicityIndex;
  constructor(
    input: UmlModelDocument | NativeReferenceRelations,
    family: 'loop' | 'conditional',
    options: { readonly maxSteps?: number; readonly maxReferenceFacts?: number } = {},
  ) {
    this.family = family;
    const label = family === 'loop' ? 'Loop' : 'Conditional';
    this.maxSteps = options.maxSteps ?? 100000;
    if (!Number.isSafeInteger(this.maxSteps) || this.maxSteps < 1)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'invalid-' + family + '-work-budget',
          path: '/options/maxSteps',
          message: label + ' analysis needs a positive safe-integer work budget.',
          hint: 'Supply finite positive maxSteps.',
        },
      ]);
    this.document = input instanceof NativeReferenceRelations ? input.document : parseUmlModelJson(input);
    if (!['2.5', '2.5.1'].includes(this.document.umlVersion))
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'unsupported-capability',
          code: 'native-' + family + '-profile-unavailable',
          path: '/umlVersion',
          message: 'Native ' + label + ' rules require UML2.5or2.5.1.',
          hint: 'Keep the declared edition;no fallback is applied.',
        },
      ]);
    this.relations =
      input instanceof NativeReferenceRelations
        ? input
        : new NativeReferenceRelations(this.document, { maxFacts: options.maxReferenceFacts });
    new NativeStoredPropertyIndex(this.document).assertStoredProperties();
    this.catalog = getUmlMetamodelCatalog(this.document.umlVersion);
    this.#references = new SemanticReferenceIndex(this.document);
    this.#multiplicity = new NativeMultiplicityIndex(this.document);
    for (const [ri, r] of this.document.resources.entries())
      for (const [ei, e] of r.elements.entries()) {
        const identity = immutableData({ resource: r.uri, ref: e.id });
        this.nodes.set(key(identity), { identity, element: e, path: '/resources/' + ri + '/elements/' + ei });
      }
    Object.freeze(this);
  }
  #resolve(r: UmlModelReference, from?: string): Node {
    const value = this.#references.resolve(r, from);
    if (!value.ok) throw new SemanticDataError([value.diagnostic]);
    return this.nodes.get(key(value.target))!;
  }
  issue(
    id: string,
    code: string,
    message: string,
    category: SemanticDiagnostic['category'] = 'invalid-model',
  ): SemanticDiagnostic {
    const n = this.nodes.get(id)!,
      label = this.family === 'loop' ? 'Loop' : 'Conditional';
    return {
      severity: 'error',
      category,
      code,
      message,
      path: n.path,
      resourceUri: n.identity.resource,
      elementId: n.identity.ref,
      hint:
        category === 'inconclusive'
          ? 'Supply explicit native sequences,Types,evaluable bounds or a larger finite budget;no complete ' +
            label +
            ' interpretation was inferred.'
          : 'Repair native ' +
            label +
            ' partitions,Pin signatures and edge roles;these checks do not execute the ' +
            (this.family === 'loop' ? 'loop' : 'conditional') +
            '.',
    };
  }
  inspect(
    rules: readonly MetamodelDefinition[],
    predicate: (id: string, rule: MetamodelDefinition, g: ActionRuleGraph) => boolean,
  ): ActionRuleReport {
    let steps = 0,
      current = this.nodes.keys().next().value!;
    const family = this.family,
      label = family === 'loop' ? 'Loop' : 'Conditional';
    const spend = (id: string) => {
      if (++steps > this.maxSteps)
        throw new SemanticDataError([
          this.issue(
            id,
            family + '-work-budget-exhausted',
            label + ' rules and reused analyses exceeded the shared ' + this.maxSteps + '-step budget.',
            'inconclusive',
          ),
        ]);
    };
    const topology = new NativePinIndex(this.relations, {
        maxSteps: this.maxSteps,
        consumeWork: (identity) => spend(key(identity)),
      }),
      queries = new Map<string, readonly string[]>(),
      multiplicities = new Map<string, NativeMultiplicity>();
    let classifiers: NativeClassifierIndex | undefined, primitives: NativePrimitiveTypeIndex | undefined;
    const refs = (id: string, field: string) => {
      spend(id);
      return this.relations.referenceSet(this.nodes.get(id)!.identity, field).map((r) => {
        spend(id);
        return key(r);
      });
    };
    const traverse = (id: string, query: 'allActions' | 'allOwnedNodes') => {
      spend(id);
      const k = query + id;
      let out = queries.get(k);
      if (out === undefined) {
        out = topology
          .queryMany([{ node: this.nodes.get(id)!.identity, query }])[0]!
          .nodes.map((r) => key(r));
        queries.set(k, out);
      }
      return out;
    };
    const graph: ActionRuleGraph = {
      spend,
      refs,
      is: (id, type) => this.catalog.isSubtypeOf(this.nodes.get(id)!.element.metaclass, type),
      type: (id) => refs(id, 'type')[0],
      flag: (id, field) => {
        spend(id);
        const n = this.nodes.get(id)!,
          value =
            n.element.properties[field]?.[0] ??
            nativeDefault(this.catalog.property(n.element.metaclass, field), this.catalog);
        if (typeof value !== 'boolean')
          throw graph.unknown(
            id,
            family + '-pin-flag-inconclusive',
            'A native Pin Boolean flag has no established value.',
          );
        return value;
      },
      allActions: (id) => traverse(id, 'allActions'),
      allOwnedNodes: (id) => traverse(id, 'allOwnedNodes'),
      // Reference closure supplies membership. Only stored order establishes the
      // positional pairing used by UML 2.5.1 §§16.14.15 and 16.14.30.
      ordered: (id, field) => {
        const n = this.nodes.get(id)!,
          members = refs(id, field).map((k) => this.nodes.get(k)!.identity);
        return orderedNativeSubset({
          members,
          stored: n.element.properties[field],
          resolve: (atom) => {
            spend(id);
            if (typeof atom !== 'object' || !('ref' in atom))
              throw graph.unknown(
                id,
                family + '-pin-order-inconclusive',
                'An ordered native Pin role needs reference values.',
              );
            return this.#resolve(atom, n.identity.resource).identity;
          },
          spend: () => spend(id),
          missingOrder: () =>
            new SemanticDataError([
              this.issue(
                id,
                family + '-pin-order-inconclusive',
                'Multiple ordered Pin members have no established stored ' + field + ' sequence.',
                'inconclusive',
              ),
            ]),
        }).map(key);
      },
      multiplicity: (id) => {
        spend(id);
        let m = multiplicities.get(id);
        if (m === undefined) {
          for (const field of ['lowerValue', 'upperValue']) for (const bound of refs(id, field)) spend(bound);
          m = this.#multiplicity.multiplicity(this.nodes.get(id)!.identity);
          multiplicities.set(id, m);
        }
        return m;
      },
      includes: (a, b) => {
        spend(a);
        spend(b);
        return this.#multiplicity.includesMultiplicity(
          this.nodes.get(a)!.identity,
          this.nodes.get(b)!.identity,
        );
      },
      conforms: (a, b) => {
        spend(a);
        spend(b);
        if (a === b) return true;
        if (!graph.is(a, 'Classifier') || !graph.is(b, 'Classifier'))
          throw graph.unknown(
            a,
            family + '-type-conformance-inconclusive',
            'This Type context has no implemented classifier conformance interpretation.',
          );
        classifiers ??= new NativeClassifierIndex(this.relations, {
          maxSteps: this.maxSteps,
          initializeWork: () => spend(current),
        });
        return classifiers.conformsTo(
          this.nodes.get(a)!.identity,
          this.nodes.get(b)!.identity,
          undefined,
          () => spend(current),
        );
      },
      // Clause::decider must use the native Boolean identity in UML 2.5.1
      // §16.14.11. A local classifier with the same name is a different Type.
      booleanType: (pin) => {
        const type = graph.type(pin);
        if (type === undefined) return false;
        if (!primitives) {
          for (const [id, n] of this.nodes) {
            spend(id);
            for (const values of Object.values(n.element.properties)) for (const _ of values) spend(id);
          }
          primitives = new NativePrimitiveTypeIndex(this.relations);
        }
        spend(type);
        return primitives.lookup(this.nodes.get(type)!.identity)?.kind === 'boolean';
      },
      unknown: (id, code, message) => new SemanticDataError([this.issue(id, code, message, 'inconclusive')]),
    };
    const decisions: NativeActivityDecision[] = [],
      diagnostics: SemanticDiagnostic[] = [];
    try {
      for (const [id, n] of this.nodes) {
        current = id;
        spend(id);
        for (const rule of rules) {
          if (!graph.is(id, rule.owner!)) continue;
          let value: boolean | undefined;
          try {
            value = predicate(id, rule, graph);
            if (!value)
              diagnostics.push(this.issue(id, rule.id, 'The native ' + rule.id + ' predicate is false.'));
          } catch (error) {
            if (!(error instanceof SemanticDataError)) throw error;
            if (error.diagnostics.some((d) => d.code === family + '-work-budget-exhausted')) throw error;
            diagnostics.push(
              ...error.diagnostics.map((d) => ({ ...d, message: rule.id + ': ' + d.message })),
            );
          }
          decisions.push({
            element: n.identity,
            rule: rule.id,
            sourceOwner: rule.owner!,
            sourcePath: rule.sourcePath,
            ...(value === undefined ? {} : { value }),
          });
        }
      }
    } catch (error) {
      if (!(error instanceof SemanticDataError)) throw error;
      diagnostics.push(...error.diagnostics);
    }
    const sources = [
      'Action-allActions',
      'StructuredActivityNode-allActions',
      'LoopNode-allActions',
      'ConditionalNode-allActions',
      'Action-allOwnedNodes',
      'StructuredActivityNode-allOwnedNodes',
    ].map((id) => {
      const d = this.catalog.definition(id);
      return { operation: id, sourceOwner: d.owner!, sourcePath: d.sourcePath };
    });
    return immutableData({
      status: diagnostics.some((d) => d.category === 'invalid-model' || d.category === 'unresolved-resource')
        ? 'invalid'
        : diagnostics.length
          ? 'inconclusive'
          : 'pass-facet',
      decisions,
      diagnostics,
      rules: rules.map((r) => r.id),
      queries: sources,
      fullModelValidation: false,
    });
  }
}
/** OCL conjunction preserves false even when a different operand is unknown. */
export function everyNativeRule(checks: readonly (() => boolean)[]): boolean {
  let pending: SemanticDataError | undefined;
  for (const check of checks)
    try {
      if (!check()) return false;
    } catch (error) {
      if (
        !(error instanceof SemanticDataError) ||
        error.diagnostics.some((d) => d.code.endsWith('work-budget-exhausted'))
      )
        throw error;
      pending ??= error;
    }
  if (pending) throw pending;
  return true;
}
