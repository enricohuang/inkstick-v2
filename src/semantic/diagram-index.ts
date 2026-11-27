import {
  UmlDiagramRuleIndex,
  sourceLimitedUmlDiRules,
  dependencyLimitedUmlDiRules,
  type UmlDiRuleHost,
  type UmlDiRuleProperty,
  type UmlDiagramRuleReport,
} from './diagram-rules.js';
import { getUmlDiagramInterchangeCatalog, type UmlDiagramInterchangeCatalog } from './diagram-catalog.js';
import {
  MetamodelSourceGraphError,
  type MetamodelSourceIdentity,
  type MetamodelSourceReference,
  type QualifiedMetamodelProperty,
} from './metamodel-source-graph.js';
import {
  parseUmlDiagramJson,
  diagramPropertyKey,
  diagramPointer,
  type UmlDiagramDocument,
  type UmlDiagramAtom,
  type UmlDiagramElement,
} from './diagram-resources.js';
import { DiagramValueCodec, diagramDefaultValue, type DiagramValueContext } from './diagram-values.js';
import { immutableData } from './immutable.js';
import {
  SemanticDataError,
  type SemanticDiagnostic,
  type UmlModelReference,
  type UmlModelElement,
} from './resources.js';
import type { UmlModelIdentity } from './ownership.js';
const U = 'http://www.omg.org/spec/UML/20161101/UMLDI.xmi',
  M = 'http://www.omg.org/spec/UML/20161101/UML.xmi',
  D = 'http://www.omg.org/spec/DD/20131001/DI.xmi';
const idKey = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]),
  metaKey = diagramPropertyKey;
interface Node {
  identity: UmlModelIdentity;
  meta: MetamodelSourceIdentity;
  element: UmlDiagramElement | UmlModelElement;
  properties: Readonly<Record<string, readonly UmlDiagramAtom[]>>;
  path: string;
  diagram: boolean;
}
export interface UmlDiagramOptions {
  readonly sourceName?: string;
  readonly maxSteps?: number;
  readonly maxFacts?: number;
  readonly maxDataDepth?: number;
  readonly checkRules?: boolean;
}
export interface UmlDiagramStyleValue {
  readonly value: UmlDiagramAtom;
  readonly style: UmlModelIdentity;
  readonly element: UmlModelIdentity;
  readonly via: 'local' | 'shared' | 'owner';
}
export interface UmlDiagramOccurrence {
  readonly element: UmlModelIdentity;
  readonly metaclass: MetamodelSourceIdentity;
  readonly parent?: UmlModelIdentity;
  readonly models: readonly {
    readonly element: UmlModelIdentity;
    readonly metaclass: MetamodelSourceIdentity;
    readonly kind: 'model' | 'diagram';
  }[];
  readonly bounds?: UmlDiagramAtom;
  readonly waypoints?: readonly UmlDiagramAtom[];
  readonly style: Readonly<Record<string, UmlDiagramStyleValue>>;
}
export interface UmlDiagramView {
  readonly diagram: UmlModelIdentity;
  readonly occurrences: readonly UmlDiagramOccurrence[];
}
export interface UmlDiagramInspection {
  readonly format: 'inkstick.uml-diagram-inspection';
  readonly version: 1;
  readonly status: 'partial' | 'rejected' | 'inconclusive';
  readonly nativeConformance: 'unverified';
  readonly fullModelValidation: false;
  readonly fullDiagramInterchangeConformance: false;
  readonly facets: readonly {
    readonly id: string;
    readonly status: 'pass-facet' | 'rejected' | 'inconclusive' | 'not-run';
  }[];
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly modelValidation: 'transport-and-reference-contracts-only';
  readonly ruleChecks?: UmlDiagramRuleReport;
  readonly unverifiedUmlDiRules: readonly MetamodelSourceIdentity[];
  readonly views?: readonly UmlDiagramView[];
  readonly counts?: {
    readonly resources: number;
    readonly diagramElements: number;
    readonly semanticElements: number;
    readonly referenceFacts: number;
  };
}
interface Fact {
  source: UmlModelIdentity;
  property: MetamodelSourceIdentity;
  target: UmlModelIdentity;
}
/** Typed storage/reference/view facets,not complete UMLDI/model validity or wire IO. */
export class UmlDiagramIndex {
  readonly document: UmlDiagramDocument;
  readonly catalog: UmlDiagramInterchangeCatalog;
  readonly maxSteps: number;
  readonly maxFacts: number;
  readonly maxDataDepth: number;
  readonly capabilities = immutableData({
    typedDiagramResources: true,
    combinedModelReferences: true,
    dcDataValues: true,
    storedGeometry: true,
    styleCascade: true,
    umlDiRuleChecks: true,
    umlDiRules: false,
    umlDiagramInterchange: false,
    fullModelValidation: false,
  } as const);
  #nodes = new Map<string, Node>();
  #fields = new Map<
    string,
    ReadonlyMap<
      string,
      { property: QualifiedMetamodelProperty; values: readonly UmlDiagramAtom[]; path: string }
    >
  >();
  #facts: Fact[] = [];
  #factKeys = new Set<string>();
  #byField = new Map<string, Map<string, UmlModelIdentity>>();
  #owners = new Map<string, UmlModelIdentity>();
  #codec: DiagramValueCodec;
  #diagnostics: SemanticDiagnostic[] = [];
  #steps = 0;
  #checkRulesRequested: boolean;
  #ruleIndex?: UmlDiagramRuleIndex;
  #report?: UmlDiagramInspection;
  constructor(input: unknown, options: UmlDiagramOptions = {}) {
    this.#checkRulesRequested = options.checkRules ?? false;
    if (typeof this.#checkRulesRequested !== 'boolean')
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'invalid-diagram-rule-option',
          path: '/options/checkRules',
          message: 'checkRules must be a Boolean.',
          hint: 'Use true for the explicit native predicate report.',
        },
      ]);
    this.maxSteps = options.maxSteps ?? 100000;
    this.maxFacts = options.maxFacts ?? 100000;
    this.maxDataDepth = options.maxDataDepth ?? 64;
    for (const [name, v] of Object.entries({
      maxSteps: this.maxSteps,
      maxFacts: this.maxFacts,
      maxDataDepth: this.maxDataDepth,
    }))
      if (!Number.isSafeInteger(v) || v <= 0)
        throw new SemanticDataError([
          {
            severity: 'error',
            category: 'malformed-transport',
            code: 'invalid-diagram-budget',
            path: '/options/' + name,
            message: name + ' must be a positive safe integer.',
            hint: 'Supply a positive finite analysis limit.',
          },
        ]);
    this.document = parseUmlDiagramJson(input, options);
    this.catalog = getUmlDiagramInterchangeCatalog();
    this.#codec = new DiagramValueCodec(this.catalog);
    for (const [ri, r] of this.document.model.resources.entries())
      for (const [ei, e] of r.elements.entries())
        this.#node(r.uri, e, '/model/resources/' + ri + '/elements/' + ei, false);
    for (const [ri, r] of this.document.resources.entries())
      for (const [ei, e] of r.elements.entries())
        this.#node(r.uri, e, '/resources/' + ri + '/elements/' + ei, true);
    for (const node of this.#nodes.values()) this.#stored(node);
    this.#infer();
    this.#checkAssertions();
    this.#ownership();
    Object.freeze(this);
  }
  #spend(path: string) {
    if (++this.#steps > this.maxSteps)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'inconclusive',
          code: 'diagram-work-budget-exhausted',
          path,
          message: 'Diagram work exceeded the shared ' + this.maxSteps + '-step budget.',
          hint: 'Increase the positive work budget;no partial proof arrays are returned.',
        },
      ]);
  }
  #issue(
    node: Node | undefined,
    code: string,
    message: string,
    path: string,
    category: SemanticDiagnostic['category'] = 'invalid-model',
  ) {
    this.#diagnostics.push({
      severity: 'error',
      category,
      code,
      message,
      path,
      ...(node ? { resourceUri: node.identity.resource, elementId: node.identity.ref } : {}),
      hint:
        category === 'unsupported-capability'
          ? 'Use an implemented exact native metaclass/property/profile;unimplemented UMLDI rules remain required.'
          : 'Repair the exact stored Type,value,reference or ownership assertion;layout never supplies semantic identity.',
    });
  }
  #graphError(e: MetamodelSourceGraphError, node: Node | undefined, path: string) {
    if (e.category === 'inconclusive')
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'inconclusive',
          code: e.code,
          message: e.message,
          path,
          hint: 'Increase the positive metadata work budget.',
        },
      ]);
    this.#issue(
      node,
      e.code,
      e.message,
      path,
      e.code === 'abstract-metaclass' ? 'invalid-model' : 'unsupported-capability',
    );
  }
  #node(resource: string, e: UmlDiagramElement | UmlModelElement, path: string, diagram: boolean) {
    this.#spend(path);
    const identity = immutableData({ resource, ref: e.id });
    let meta: MetamodelSourceIdentity;
    try {
      meta = this.catalog.requireConcreteMetaclass(
        diagram ? (e as UmlDiagramElement).metaclass : { source: M, ref: (e as UmlModelElement).metaclass },
      ).identity;
      if (diagram && meta.source !== U)
        throw new MetamodelSourceGraphError(
          'wrong-definition-kind',
          'Diagram records require concrete UMLDI Classes.',
        );
    } catch (error) {
      if (!(error instanceof MetamodelSourceGraphError)) throw error;
      this.#graphError(error, undefined, path + '/metaclass');
      return;
    }
    let properties = e.properties as Readonly<Record<string, readonly UmlDiagramAtom[]>>;
    if (!diagram) {
      const fields = this.#codec.fields(meta),
        entries: [string, readonly UmlDiagramAtom[]][] = [];
      for (const [name, values] of Object.entries(properties)) {
        if (name.includes('#')) {
          entries.push([name, values]);
          continue;
        }
        const matches = this.#codec.namedFields(meta, name);
        if (matches.length !== 1) {
          this.#issue(
            undefined,
            'model-property-unavailable',
            'The selected combined profile cannot resolve native field ' + name + '.',
            path + '/properties/' + diagramPointer(name),
            'unsupported-capability',
          );
          continue;
        }
        entries.push([metaKey(matches[0]!.identity), values]);
      }
      properties = Object.fromEntries(entries);
    }
    this.#nodes.set(idKey(identity), { identity, meta, element: e, properties, path, diagram });
  }
  #context(node?: Node): DiagramValueContext {
    return {
      maxDepth: this.maxDataDepth,
      spend: (path) => this.#spend(path),
      issue: (code, message, path, category) => this.#issue(node, code, message, path, category),
      reference: (ref, type, path) => {
        const target = this.#resolve(ref, node?.identity.resource, path, node);
        if (!target) return;
        if (!this.catalog.isSubtypeOf(target.meta, type)) {
          this.#issue(
            node,
            'diagram-reference-type',
            'The referenced metaclass does not conform to ' + metaKey(type) + '.',
            path,
          );
          return;
        }
        return idKey(target.identity);
      },
    };
  }
  #resolve(ref: UmlModelReference, from: string | undefined, path: string, node?: Node): Node | undefined {
    const resource = ref.resource ?? from,
      target = resource === undefined ? undefined : this.#nodes.get(idKey({ resource, ref: ref.ref }));
    if (!target)
      this.#issue(
        node,
        'diagram-reference-unresolved',
        'No combined model/diagram element resolves ' + String(resource) + '#' + ref.ref + '.',
        path,
        'unresolved-resource',
      );
    return target;
  }
  #stored(node: Node) {
    const ctx = this.#context(node),
      stored = this.#codec.stored(node.meta, node.properties, node.path + '/properties', ctx);
    this.#fields.set(idKey(node.identity), stored);
    for (const field of stored.values()) {
      const p = field.property,
        isReference = p.type && this.catalog.definition(p.type).definition.kind === 'Class';
      if (!node.diagram && !isReference) continue;
      const keys = this.#codec.collection(p, field.values, field.path, ctx, 0, !isReference);
      if (isReference)
        for (const [i, value] of field.values.entries())
          if (keys[i] !== undefined && value && typeof value === 'object' && 'ref' in value) {
            const target = this.#nodes.get(keys[i]!)!;
            this.#add({ source: node.identity, property: p.identity, target: target.identity }, field.path);
          }
    }
    if (node.diagram)
      for (const p of this.#codec.fields(node.meta)) {
        if (stored.has(metaKey(p.identity)) || p.readOnly || p.derived) continue;
        const isReference = p.type && this.catalog.definition(p.type).definition.kind === 'Class';
        if (!isReference)
          this.#codec.collection(
            p,
            diagramDefaultValue(p, this.catalog) ?? [],
            node.path + '/properties/' + diagramPointer(metaKey(p.identity)),
            ctx,
          );
      }
  }
  #add(fact: Fact, path: string) {
    this.#spend(path);
    const fk = JSON.stringify([idKey(fact.source), metaKey(fact.property), idKey(fact.target)]);
    if (this.#factKeys.has(fk)) return;
    if (this.#facts.length >= this.maxFacts)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'inconclusive',
          code: 'diagram-reference-budget-exhausted',
          path,
          message: 'Diagram reference inference reached ' + this.maxFacts + ' facts.',
          hint: 'Increase the positive reference fact budget;no partial proof arrays return.',
        },
      ]);
    this.#factKeys.add(fk);
    this.#facts.push(immutableData(fact));
    const field = idKey(fact.source) + '|' + metaKey(fact.property),
      values = this.#byField.get(field) ?? new Map();
    values.set(idKey(fact.target), fact.target);
    this.#byField.set(field, values);
  }
  // UML 2.5.1 §B.2.2 redefines the DI owning and model-element associations.
  // Follow the exact source property's subset, redefinition and opposite
  // links to a fixed point, then compare this closure with stored assertions.
  #infer() {
    for (let i = 0; i < this.#facts.length; i++) {
      const f = this.#facts[i]!,
        p = this.catalog.propertyById(f.property),
        path = this.#nodes.get(idKey(f.source))!.path;
      for (const parent of [...p.subsets, ...p.redefines]) this.#add({ ...f, property: parent }, path);
      for (const opposite of p.opposites)
        this.#add({ source: f.target, property: opposite, target: f.source }, path);
    }
  }
  #references(node: Node, property: MetamodelSourceIdentity): readonly UmlModelIdentity[] {
    return [...(this.#byField.get(idKey(node.identity) + '|' + metaKey(property))?.values() ?? [])];
  }
  #checkAssertions() {
    for (const node of this.#nodes.values())
      for (const p of this.#codec.fields(node.meta)) {
        if (!p.type || this.catalog.definition(p.type).definition.kind !== 'Class') continue;
        this.#spend(node.path);
        const field = this.#fields.get(idKey(node.identity))!.get(metaKey(p.identity)),
          values = this.#references(node, p.identity),
          at = field?.path ?? node.path + '/properties/' + diagramPointer(metaKey(p.identity));
        // Membership from inverses cannot establish the ordered ownedElement
        // sequence that supplies diagram stacking order in UML 2.5.1 §B.2.2.
        if (node.diagram && p.ordered && values.length > 1 && !field)
          throw new SemanticDataError([
            {
              severity: 'error',
              category: 'inconclusive',
              code: 'diagram-reference-order-inconclusive',
              path: at,
              resourceUri: node.identity.resource,
              elementId: node.identity.ref,
              message: 'Inverse references establish membership without the native ordered sequence.',
              hint: 'Store the exact ordered collection to establish z-order;resource array order is not diagram order.',
            },
          ]);
        if (node.diagram || field) {
          if (values.length < p.lower || (p.upper !== '*' && values.length > p.upper))
            this.#issue(
              node,
              'diagram-property-cardinality',
              'The inferred native reference collection requires ' +
                p.lower +
                '..' +
                p.upper +
                ' values;found ' +
                values.length +
                '.',
              at,
            );
        }
        if (field) {
          const explicit = new Set(
            field.values
              .filter((v): v is UmlModelReference => !!v && typeof v === 'object' && 'ref' in v)
              .map((v) => idKey({ resource: v.resource ?? node.identity.resource, ref: v.ref })),
          );
          if (values.some((v) => !explicit.has(idKey(v))))
            this.#issue(
              node,
              'diagram-reference-assertion-conflict',
              'Stored references contradict facts required by an opposite,subset or redefinition.',
              at,
            );
        }
      }
  }
  #ownership() {
    const parents = new Map<string, Map<string, UmlModelIdentity>>();
    for (const fact of this.#facts) {
      this.#spend('');
      if (!this.catalog.propertyById(fact.property).composite) continue;
      const target = idKey(fact.target),
        owners = parents.get(target) ?? new Map();
      owners.set(idKey(fact.source), fact.source);
      parents.set(target, owners);
    }
    for (const [target, owners] of parents) {
      const node = this.#nodes.get(target)!;
      if (owners.size > 1)
        this.#issue(
          node,
          'diagram-multiple-composite-owners',
          'A combined model/diagram element has multiple composite owners.',
          node.path,
        );
      else this.#owners.set(target, [...owners.values()][0]!);
    }
    const done = new Set<string>();
    for (const start of this.#nodes.keys()) {
      let at: string | undefined = start;
      const active = new Set<string>();
      while (at && !done.has(at)) {
        this.#spend(this.#nodes.get(at)!.path);
        if (active.has(at)) {
          this.#issue(
            this.#nodes.get(at),
            'diagram-composite-cycle',
            'Composite ownership contains a cycle.',
            this.#nodes.get(at)!.path,
          );
          break;
        }
        active.add(at);
        const owner = this.#owners.get(at);
        at = owner ? idKey(owner) : undefined;
      }
      for (const id of active) done.add(id);
    }
  }
  #required(ref: UmlModelReference, from?: string): Node {
    const node = this.#nodes.get(idKey({ resource: ref.resource ?? from ?? '', ref: ref.ref }));
    if (!node)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'unresolved-resource',
          code: 'diagram-element-not-found',
          path: '',
          message: 'Select a complete existing model/diagram identity.',
          hint: 'Use resource plus ref.',
        },
      ]);
    return node;
  }
  referenceSet(ref: UmlModelReference, property: MetamodelSourceReference): readonly UmlModelIdentity[] {
    const node = this.#required(ref),
      p =
        typeof property === 'string' && !property.includes('#')
          ? this.#codec.namedFields(node.meta, property)
          : [this.catalog.propertyById(property)];
    if (p.length !== 1)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'unsupported-capability',
          code: 'diagram-property-name-ambiguous',
          path: node.path,
          message: 'Select an exact native reference property identity.',
          hint: 'Use a complete property URI.',
        },
      ]);
    return immutableData([...this.#references(node, p[0]!.identity)]);
  }
  ownerOf(ref: UmlModelReference): UmlModelIdentity | undefined {
    return this.#owners.get(idKey(this.#required(ref).identity));
  }
  #values(node: Node, id: MetamodelSourceIdentity): readonly UmlDiagramAtom[] {
    const p = this.catalog.propertyById(id),
      stored = this.#fields.get(idKey(node.identity))!.get(metaKey(id));
    if (p.type && this.catalog.definition(p.type).definition.kind === 'Class') {
      const facts = this.#references(node, id);
      if (!stored) return facts;
      const result = stored.values
          .filter((v) => v && typeof v === 'object' && 'ref' in v)
          .map((v) => {
            const r = v as UmlModelReference;
            return { resource: r.resource ?? node.identity.resource, ref: r.ref };
          }),
        seen = new Set(result.map(idKey));
      return [...result, ...facts.filter((f) => !seen.has(idKey(f)))];
    }
    return stored?.values ?? diagramDefaultValue(p, this.catalog) ?? [];
  }
  // OMG DD 1.1 §9.3.5 resolves each style property from local style, then
  // shared style, then the owning element. UML 2.5.1 §B.2.7 adds UMLStyle.
  effectiveStyle(ref: UmlModelReference): Readonly<Record<string, UmlDiagramStyleValue>> {
    let current = this.#required(ref);
    const result: Record<string, UmlDiagramStyleValue> = {},
      seen = new Set<string>();
    const origin = current.identity;
    while (!seen.has(idKey(current.identity))) {
      this.#spend(current.path);
      seen.add(idKey(current.identity));
      for (const [slot, via] of [
        ['UMLDiagramElement-localStyle', 'local'],
        ['UMLDiagramElement-sharedStyle', 'shared'],
      ] as const) {
        const styleId = this.#references(current, { source: U, ref: slot })[0],
          style = styleId ? this.#nodes.get(idKey(styleId)) : undefined;
        if (!style) continue;
        for (const name of ['fontName', 'fontSize']) {
          if (result[name]) continue;
          const value = this.#values(style, { source: U, ref: 'UMLStyle-' + name })[0];
          if (value !== undefined)
            result[name] = {
              value,
              style: style.identity,
              element: current.identity,
              via: idKey(origin) === idKey(current.identity) ? via : 'owner',
            };
        }
      }
      const parent = this.#references(current, { source: U, ref: 'UMLDiagramElement-owningElement' })[0];
      if (!parent) break;
      current = this.#nodes.get(idKey(parent))!;
    }
    return immutableData(result);
  }
  projectBindings(ref: UmlModelReference): UmlDiagramView {
    const root = this.#required(ref);
    if (!this.catalog.isSubtypeOf(root.meta, { source: U, ref: 'UMLDiagram' }))
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'invalid-model',
          code: 'diagram-view-required',
          path: root.path,
          message: 'Select a UMLDiagram specialization.',
          hint: 'Use the identity of a diagram root.',
        },
      ]);
    const queue = [root],
      seen = new Set<string>(),
      occurrences: UmlDiagramOccurrence[] = [];
    for (const node of queue) {
      this.#spend(node.path);
      if (seen.has(idKey(node.identity))) continue;
      seen.add(idKey(node.identity));
      const parent = this.#references(node, { source: U, ref: 'UMLDiagramElement-owningElement' })[0],
        models = this.#references(node, { source: U, ref: 'UMLDiagramElement-modelElement' }).map((id) => {
          const target = this.#nodes.get(idKey(id))!;
          return {
            element: id,
            metaclass: target.meta,
            kind: target.diagram ? ('diagram' as const) : ('model' as const),
          };
        }),
        bounds = this.catalog.isSubtypeOf(node.meta, { source: U, ref: 'UMLShape' })
          ? this.#values(node, { source: D, ref: 'Shape-bounds' })[0]
          : undefined,
        waypoints = this.catalog.isSubtypeOf(node.meta, { source: U, ref: 'UMLEdge' })
          ? this.#values(node, { source: D, ref: 'Edge-waypoint' })
          : undefined;
      occurrences.push({
        element: node.identity,
        metaclass: node.meta,
        ...(parent ? { parent } : {}),
        models,
        ...(bounds === undefined ? {} : { bounds }),
        ...(waypoints ? { waypoints } : {}),
        style: this.effectiveStyle(node.identity),
      });
      for (const id of this.#references(node, { source: U, ref: 'UMLDiagramElement-ownedElement' })) {
        const child = this.#nodes.get(idKey(id));
        if (child) queue.push(child);
      }
    }
    return immutableData({ diagram: root.identity, occurrences });
  }
  #ruleHost(): UmlDiRuleHost {
    const property = (id: UmlModelIdentity, name: string | MetamodelSourceIdentity): UmlDiRuleProperty => {
      const node = this.#required(id),
        matches =
          typeof name === 'string'
            ? this.#codec.namedFields(node.meta, name)
            : [this.catalog.propertyById(name)];
      if (matches.length !== 1)
        throw new SemanticDataError([
          {
            severity: 'error',
            category: 'inconclusive',
            code: 'uml-di-rule-property-unavailable',
            path: node.path,
            message: 'A native rule property is ambiguous or unavailable: ' + String(name) + '.',
            hint: 'Keep the required source/context query explicit;do not guess a field.',
          },
        ]);
      const p = matches[0]!,
        stored = this.#fields.get(idKey(node.identity))!.has(metaKey(p.identity)),
        values = this.#values(node, p.identity);
      return immutableData({
        property: p,
        values,
        stored,
        orderKnown: !p.ordered || values.length <= 1 || stored,
      });
    };
    return immutableData({
      catalog: this.catalog,
      elements: () =>
        immutableData(
          [...this.#nodes.values()].map((n) => ({
            identity: n.identity,
            metaclass: n.meta,
            diagram: n.diagram,
            path: n.path,
          })),
        ),
      element: (id: UmlModelIdentity) => {
        const n = this.#required(id);
        return immutableData({ identity: n.identity, metaclass: n.meta, diagram: n.diagram, path: n.path });
      },
      property,
      hasProperty: (id: UmlModelIdentity, name: string) =>
        this.catalog.properties(this.#required(id).meta).some((p) => p.name === name),
      isKind: (id: UmlModelIdentity, type: MetamodelSourceIdentity) =>
        this.catalog.isSubtypeOf(this.#required(id).meta, type),
      spend: (path: string) => this.#spend(path),
    });
  }
  checkRules(): UmlDiagramRuleReport {
    if (this.#diagnostics.length) throw new SemanticDataError(this.#diagnostics);
    return (this.#ruleIndex ??= new UmlDiagramRuleIndex(this.#ruleHost())).inspect();
  }
  inspect(): UmlDiagramInspection {
    if (this.#report) return this.#report;
    const views = [...this.#nodes.values()]
        .filter((n) => n.diagram && this.catalog.isSubtypeOf(n.meta, { source: U, ref: 'UMLDiagram' }))
        .map((n) => this.projectBindings(n.identity)),
      ruleChecks = this.#checkRulesRequested && !this.#diagnostics.length ? this.checkRules() : undefined,
      diagnostics = ruleChecks ? [...this.#diagnostics, ...ruleChecks.diagnostics] : this.#diagnostics,
      status =
        ruleChecks?.status === 'invalid'
          ? 'rejected'
          : ruleChecks?.status === 'inconclusive' || diagnostics.some((d) => d.category === 'inconclusive')
            ? 'inconclusive'
            : diagnostics.length
              ? 'rejected'
              : 'partial';
    return (this.#report = immutableData({
      format: 'inkstick.uml-diagram-inspection',
      version: 1,
      status,
      nativeConformance: 'unverified',
      fullModelValidation: false,
      fullDiagramInterchangeConformance: false,
      modelValidation: 'transport-and-reference-contracts-only',
      facets: [
        { id: 'diagram-stored-properties', status: status === 'partial' ? 'pass-facet' : status },
        { id: 'combined-references-and-ownership', status: status === 'partial' ? 'pass-facet' : status },
        { id: 'diagram-bindings-and-style', status: status === 'partial' ? 'pass-facet' : status },
        ...(this.#checkRulesRequested
          ? [
              {
                id: 'uml-di-rule-checks',
                status:
                  ruleChecks?.status === 'pass-facet'
                    ? ('pass-facet' as const)
                    : ruleChecks?.status === 'invalid'
                      ? ('rejected' as const)
                      : ruleChecks
                        ? ('inconclusive' as const)
                        : ('not-run' as const),
              },
            ]
          : []),
      ],
      diagnostics,
      ...(ruleChecks ? { ruleChecks } : {}),
      unverifiedUmlDiRules: ruleChecks
        ? ruleChecks.unverifiedRuleIds.map((ref) => ({ source: U, ref }))
        : this.catalog.diagramConstraints
            .filter((r) => r.source === U)
            .map(({ source, ref }) => ({ source, ref })),
      views,
      counts: {
        resources: this.document.resources.length,
        diagramElements: [...this.#nodes.values()].filter((n) => n.diagram).length,
        semanticElements: this.document.model.resources.reduce((n, r) => n + r.elements.length, 0),
        referenceFacts: this.#facts.length,
      },
    }));
  }
  assertStoredFacets(): void {
    const report = this.inspect();
    if (report.diagnostics.length) throw new SemanticDataError(report.diagnostics);
  }
}
export function diagramInspectionFailure(diagnostics: readonly SemanticDiagnostic[]): UmlDiagramInspection {
  return immutableData({
    format: 'inkstick.uml-diagram-inspection',
    version: 1,
    status: diagnostics.every((d) => d.category === 'inconclusive') ? 'inconclusive' : 'rejected',
    nativeConformance: 'unverified',
    fullModelValidation: false,
    fullDiagramInterchangeConformance: false,
    modelValidation: 'transport-and-reference-contracts-only',
    facets: [
      { id: 'diagram-stored-properties', status: 'not-run' },
      { id: 'combined-references-and-ownership', status: 'not-run' },
      { id: 'diagram-bindings-and-style', status: 'not-run' },
    ],
    diagnostics,
    unverifiedUmlDiRules: getUmlDiagramInterchangeCatalog()
      .diagramConstraints.filter((r) => r.source === U)
      .map(({ source, ref }) => ({ source, ref })),
  });
}
export function inspectUmlDiagramDocument(
  input: unknown,
  options: UmlDiagramOptions = {},
): UmlDiagramInspection {
  try {
    return new UmlDiagramIndex(input, options).inspect();
  } catch (e) {
    let diagnostics: readonly SemanticDiagnostic[];
    if (e instanceof SemanticDataError) diagnostics = e.diagnostics;
    else if (e instanceof MetamodelSourceGraphError)
      diagnostics = [
        {
          severity: 'error',
          category: e.category === 'inconclusive' ? 'inconclusive' : 'unsupported-capability',
          code: e.code,
          message: e.message,
          path: '',
          hint: 'Use the exact selected diagram metadata/profile.',
        },
      ];
    else throw e;
    return diagramInspectionFailure(diagnostics);
  }
}
/** Atomic publication of the implemented facets;full UMLDI semantics stay open. */
export class UmlDiagramRepository {
  #index: UmlDiagramIndex;
  #revision = 0;
  #options: UmlDiagramOptions;
  constructor(input: unknown, options: UmlDiagramOptions = {}) {
    this.#options = { ...options };
    this.#index = new UmlDiagramIndex(input, options);
    this.#index.assertStoredFacets();
  }
  get revision(): number {
    return this.#revision;
  }
  snapshot(): UmlDiagramDocument {
    return this.#index.document;
  }
  index(): UmlDiagramIndex {
    return this.#index;
  }
  replace(input: unknown, expectedRevision = this.#revision): UmlDiagramDocument {
    if (expectedRevision !== this.#revision)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'edit-conflict',
          code: 'diagram-revision-conflict',
          path: '',
          message: 'The diagram repository changed since the edit began.',
          hint: 'Start from the current immutable snapshot and revision.',
        },
      ]);
    const next = new UmlDiagramIndex(input, this.#options);
    next.assertStoredFacets();
    this.#index = next;
    this.#revision++;
    return next.document;
  }
}

export function inspectUmlDiagramRules(
  input: unknown,
  options: Omit<UmlDiagramOptions, 'checkRules'> = {},
): UmlDiagramRuleReport {
  try {
    return new UmlDiagramIndex(input, options).checkRules();
  } catch (e) {
    if (!(e instanceof SemanticDataError)) throw e;
    return immutableData({
      format: 'inkstick.uml-diagram-rules',
      version: 1,
      status: e.diagnostics.every(
        (d) => d.category === 'inconclusive' || d.category === 'unsupported-capability',
      )
        ? 'inconclusive'
        : 'invalid',
      checks: [],
      diagnostics: e.diagnostics,
      implementedRuleIds: getUmlDiagramInterchangeCatalog()
        .diagramConstraints.filter(
          (r) =>
            r.source === U &&
            ![...sourceLimitedUmlDiRules, ...dependencyLimitedUmlDiRules].includes(r.ref as never),
        )
        .map((r) => r.ref),
      unverifiedRuleIds: [...sourceLimitedUmlDiRules, ...dependencyLimitedUmlDiRules],
      fullUmlDiRuleConformance: false,
      fullOclConformance: false,
      fullModelValidation: false,
    });
  }
}
