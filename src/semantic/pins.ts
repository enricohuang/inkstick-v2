import {
  nativeNodeQueryNames,
  parseNativeNodeQueryRequests,
  nodeQueryProblem,
  type NativeNodeQueryName,
  type NativeNodeQueryResult,
} from './node-query-requests.js';
import { nativeActionAllActions } from './action-node-queries.js';
import {
  nativeStructuredBoundaryRules,
  nativeStructuredBoundaryRule,
  nativeStructuredBoundaryNodes,
  nativeActivitySourceNodes,
} from './structured-node-rules.js';
import { getUmlMetamodelCatalog, type MetamodelDefinition, type UmlMetamodelCatalog } from './catalog.js';
import { nativeDefault } from './defaults.js';
import { immutableData } from './immutable.js';
import { NativeReferenceRelations } from './relations.js';
import { NativeStoredPropertyIndex } from './properties.js';
import { nativePinRules, nativePinRule, nativeActionAllOwnedNodes, type PinRuleGraph } from './pin-rules.js';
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
export interface NativePinQuerySource {
  readonly operation: string;
  readonly sourceOwner: string;
  readonly sourcePath: string;
}
export interface NativePinReport {
  readonly status: 'pass-facet' | 'invalid' | 'inconclusive';
  readonly decisions: readonly NativeActivityDecision[];
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly rules: readonly string[];
  readonly queries: readonly NativePinQuerySource[];
  readonly fullLoopNodeValidation: false;
  readonly fullStructuredActivityValidation: false;
  readonly fullPinValidation: false;
  readonly fullModelValidation: false;
}
/** Inspect selected UML 2.5.1 §§16.14.24, 16.14.32, 16.14.33 and 16.14.55 facts. */
export class NativePinIndex {
  readonly document: UmlModelDocument;
  readonly relations: NativeReferenceRelations;
  readonly maxSteps: number;
  #catalog: UmlMetamodelCatalog;
  #references: SemanticReferenceIndex;
  #nodes = new Map<string, Node>();
  #rules: readonly MetamodelDefinition[];
  #report?: NativePinReport;
  #consumeWork?: (identity: UmlModelIdentity) => void;
  constructor(
    input: UmlModelDocument | NativeReferenceRelations,
    options: {
      readonly maxSteps?: number;
      readonly maxReferenceFacts?: number;
      readonly consumeWork?: (identity: UmlModelIdentity) => void;
    } = {},
  ) {
    if (options.consumeWork !== undefined && typeof options.consumeWork !== 'function')
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'invalid-pin-work-consumer',
          path: '/options/consumeWork',
          message: 'consumeWork must be a trusted host function.',
          hint: 'Keep callbacks outside model data.',
        },
      ]);
    this.#consumeWork = options.consumeWork;
    this.maxSteps = options.maxSteps ?? 100000;
    if (!Number.isSafeInteger(this.maxSteps) || this.maxSteps < 1)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'invalid-pin-work-budget',
          path: '/options/maxSteps',
          message: 'Pin analysis needs a positive safe-integer work budget.',
          hint: 'Supply a finite positive maxSteps.',
        },
      ]);
    this.document = input instanceof NativeReferenceRelations ? input.document : parseUmlModelJson(input);
    if (!['2.5', '2.5.1'].includes(this.document.umlVersion))
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'unsupported-capability',
          code: 'native-pin-profile-unavailable',
          path: '/umlVersion',
          message: 'The selected Pin policy requires native UML2.5or2.5.1.',
          hint: 'Retain the declared edition;no fallback is applied.',
        },
      ]);
    this.relations =
      input instanceof NativeReferenceRelations
        ? input
        : new NativeReferenceRelations(this.document, { maxFacts: options.maxReferenceFacts });
    new NativeStoredPropertyIndex(this.document).assertStoredProperties();
    this.#catalog = getUmlMetamodelCatalog(this.document.umlVersion);
    this.#references = new SemanticReferenceIndex(this.document);
    this.#rules = Object.entries({ ...nativePinRules, ...nativeStructuredBoundaryRules }).flatMap(
      ([owner, names]) => names.map((name) => this.#catalog.definition(owner + '-' + name)),
    );
    for (const [ri, r] of this.document.resources.entries())
      for (const [ei, e] of r.elements.entries()) {
        const identity = immutableData({ resource: r.uri, ref: e.id });
        this.#nodes.set(key(identity), {
          identity,
          element: e,
          path: '/resources/' + ri + '/elements/' + ei,
        });
      }
    Object.freeze(this);
  }
  #node(r: UmlModelReference, from?: string, path?: string): Node {
    const resolved = this.#references.resolve(
      r,
      from,
      path === undefined ? undefined : { path, elementId: r.ref },
    );
    if (!resolved.ok) throw new SemanticDataError([resolved.diagnostic]);
    return this.#nodes.get(key(resolved.target))!;
  }
  #issue(
    n: Node,
    code: string,
    message: string,
    category: SemanticDiagnostic['category'] = 'invalid-model',
    related: readonly string[] = [],
  ): SemanticDiagnostic {
    return {
      severity: 'error',
      category,
      code,
      path: n.path,
      resourceUri: n.identity.resource,
      elementId: n.identity.ref,
      message,
      ...(related.length ? { relatedElements: related.map((id) => this.#nodes.get(id)!.identity) } : {}),
      hint:
        category === 'inconclusive'
          ? 'Increase the explicit Pin work budget;no complete result was inferred.'
          : 'Use isUnique=false,consistent control flags,and the actual StructuredActivityNode boundaries and exact edge scope. sourceNodes/targetNodes follow native direct-child projections and the Loop source specialization;allOwnedNodes follows the native recursive Action query.',
    };
  }
  #graph(): PinRuleGraph {
    let steps = 0;
    const cache = new Map<string, readonly string[]>(),
      boundaryCache = new Map<string, readonly string[]>(),
      actionsCache = new Map<string, readonly string[]>(),
      spend = (id: string) => {
        this.#consumeWork?.(this.#nodes.get(id)!.identity);
        if (++steps > this.maxSteps)
          throw new SemanticDataError([
            this.#issue(
              this.#nodes.get(id)!,
              'pin-work-budget-exhausted',
              'Pin rules and queries exceeded the shared ' + this.maxSteps + '-step budget.',
              'inconclusive',
            ),
          ]);
      };
    const refs = (id: string, values: readonly UmlModelReference[]) =>
      values.map((r) => {
        spend(id);
        return key(this.#node(r).identity);
      });
    const graph: PinRuleGraph = {
      spend,
      is: (id, type) => this.#catalog.isSubtypeOf(this.#nodes.get(id)!.element.metaclass, type),
      refs: (id, field) => {
        spend(id);
        return refs(id, this.relations.referenceSet(this.#nodes.get(id)!.identity, field));
      },
      scalar: (id, field) => {
        spend(id);
        const n = this.#nodes.get(id)!;
        return (
          n.element.properties[field]?.[0] ??
          nativeDefault(this.#catalog.property(n.element.metaclass, field), this.#catalog)
        );
      },
      issue: (code, id, related) =>
        new SemanticDataError([
          this.#issue(
            this.#nodes.get(id)!,
            code,
            code.startsWith('action-actions-')
              ? 'Native allActions needs an Action receiver and acyclic traversed structures;Loop/Conditional receivers stop traversal.'
              : 'The native Action owned-node query needs a valid Action/StructuredActivityNode receiver and acyclic structured containment.',
            'invalid-model',
            related,
          ),
        ]),
      action: (id) => {
        spend(id);
        const end = graph.is(id, 'InputPin') ? 'A_input_action-action' : 'A_output_action-action';
        return refs(id, this.relations.associationEndSet(this.#nodes.get(id)!.identity, end));
      },
      allActions: (id) => {
        spend(id);
        let value = actionsCache.get(id);
        if (value === undefined) {
          value = nativeActionAllActions(id, graph);
          actionsCache.set(id, value);
        }
        return value;
      },
      allOwnedNodes: (id) => {
        spend(id);
        let value = cache.get(id);
        if (value === undefined) {
          value = nativeActionAllOwnedNodes(id, graph);
          cache.set(id, value);
        }
        return value;
      },
      sourceNodes: (id) => boundary(id, 'source'),
      targetNodes: (id) => boundary(id, 'target'),
    };
    const boundary = (id: string, role: 'source' | 'target') => {
      spend(id);
      const k = role + id;
      let value = boundaryCache.get(k);
      if (value === undefined) {
        value =
          role === 'source'
            ? nativeActivitySourceNodes(id, graph)
            : nativeStructuredBoundaryNodes(id, role, graph);
        boundaryCache.set(k, value);
      }
      return value;
    };
    return graph;
  }
  allActions(reference: UmlModelReference, from?: string): readonly UmlModelIdentity[] {
    const n = this.#node(reference, from);
    return immutableData(
      this.#graph()
        .allActions(key(n.identity))
        .map((id) => this.#nodes.get(id)!.identity),
    );
  }
  allOwnedNodes(reference: UmlModelReference, from?: string): readonly UmlModelIdentity[] {
    const n = this.#node(reference, from),
      ids = this.#graph().allOwnedNodes(key(n.identity));
    return immutableData(ids.map((id) => this.#nodes.get(id)!.identity));
  }
  sourceNodes(reference: UmlModelReference, from?: string): readonly UmlModelIdentity[] {
    const n = this.#node(reference, from);
    return immutableData(
      this.#graph()
        .sourceNodes(key(n.identity))
        .map((id) => this.#nodes.get(id)!.identity),
    );
  }
  targetNodes(reference: UmlModelReference, from?: string): readonly UmlModelIdentity[] {
    const n = this.#node(reference, from);
    return immutableData(
      this.#graph()
        .targetNodes(key(n.identity))
        .map((id) => this.#nodes.get(id)!.identity),
    );
  }
  queryMany(input: unknown): readonly NativeNodeQueryResult[] {
    const requests = parseNativeNodeQueryRequests(input),
      graph = this.#graph(),
      complete: NativeNodeQueryResult[] = [];
    for (const [i, request] of requests.entries()) {
      const path = '/options/nodeQueries/' + i;
      if (!(nativeNodeQueryNames as readonly string[]).includes(request.query))
        throw nodeQueryProblem(
          'native-node-query-unavailable',
          'This node-query surface does not implement ' + request.query + '.',
          path + '/query',
          'unsupported-capability',
        );
      const query = request.query as NativeNodeQueryName,
        n = this.#node(
          request.node,
          this.document.resources.length === 1 ? this.document.resources[0]!.uri : undefined,
          path + '/node',
        ),
        id = key(n.identity);
      try {
        const ids = graph[query](id),
          owner =
            query === 'allActions'
              ? graph.is(id, 'LoopNode')
                ? 'LoopNode'
                : graph.is(id, 'ConditionalNode')
                  ? 'ConditionalNode'
                  : graph.is(id, 'StructuredActivityNode')
                    ? 'StructuredActivityNode'
                    : 'Action'
              : query === 'sourceNodes' && graph.is(id, 'LoopNode')
                ? 'LoopNode'
                : query === 'allOwnedNodes' && !graph.is(id, 'StructuredActivityNode')
                  ? 'Action'
                  : 'StructuredActivityNode',
          definition = this.#catalog.definition(owner + '-' + query),
          nodes = ids.map((target) => {
            graph.spend(target);
            return this.#nodes.get(target)!.identity;
          });
        complete.push({
          status: 'computed',
          source: n.identity,
          query,
          nativeOperation: definition.id,
          sourceOwner: definition.owner!,
          sourcePath: definition.sourcePath,
          nodes,
          fullModelValidation: false,
        });
      } catch (error) {
        if (!(error instanceof SemanticDataError)) throw error;
        throw new SemanticDataError(
          error.diagnostics.map((d) => ({
            ...d,
            hint: d.hint + ' Query request ' + i + ' at ' + path + '.',
          })),
        );
      }
    }
    return immutableData(complete);
  }
  inspect(): NativePinReport {
    return (this.#report ??= this.#inspect());
  }
  #inspect(): NativePinReport {
    const graph = this.#graph(),
      decisions: NativeActivityDecision[] = [],
      diagnostics: SemanticDiagnostic[] = [];
    try {
      for (const n of this.#nodes.values())
        for (const rule of this.#rules) {
          const id = key(n.identity);
          graph.spend(id);
          if (!this.#catalog.isSubtypeOf(n.element.metaclass, rule.owner!)) continue;
          let value: boolean | undefined;
          try {
            value =
              rule.owner === 'StructuredActivityNode'
                ? nativeStructuredBoundaryRule(id, rule.facts!.name!, graph)
                : nativePinRule(id, rule.owner!, rule.facts!.name!, graph);
            if (!value)
              diagnostics.push(this.#issue(n, rule.id, 'The native ' + rule.id + ' predicate is false.'));
          } catch (error) {
            if (!(error instanceof SemanticDataError)) throw error;
            if (error.diagnostics.some((d) => d.category === 'inconclusive')) throw error;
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
    } catch (error) {
      if (!(error instanceof SemanticDataError)) throw error;
      diagnostics.push(...error.diagnostics);
    }
    const queries = [
      'Action-allOwnedNodes',
      'StructuredActivityNode-allOwnedNodes',
      'StructuredActivityNode-sourceNodes',
      'StructuredActivityNode-targetNodes',
      'LoopNode-sourceNodes',
      'Action-allActions',
      'StructuredActivityNode-allActions',
      'LoopNode-allActions',
      'ConditionalNode-allActions',
    ].map((id) => {
      const d = this.#catalog.definition(id);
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
      rules: this.#rules.map((r) => r.id),
      queries,
      fullLoopNodeValidation: false,
      fullStructuredActivityValidation: false,
      fullPinValidation: false,
      fullModelValidation: false,
    });
  }
}
