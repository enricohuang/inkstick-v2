import { nativePinFlagRule } from './pin-rules.js';
import { getUmlMetamodelCatalog, type UmlMetamodelCatalog } from './catalog.js';
import { NativeClassifierIndex } from './classifiers.js';
import { nativeWorkConsumer } from './native-work.js';
import { nativeDefault } from './defaults.js';
import { immutableData } from './immutable.js';
import { NativeMultiplicityIndex } from './multiplicity.js';
import { orderedNativeSubset } from './ordered.js';
import { NativePortIndex } from './ports.js';
import type { UmlModelIdentity } from './ownership.js';
import type { NativeReferenceRelations } from './relations.js';
import {
  SemanticDataError,
  SemanticReferenceIndex,
  type SemanticDiagnostic,
  type UmlModelAtom,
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
const inputs = new Set(['in', 'inout']),
  outputs = new Set(['out', 'inout', 'return']);
export interface NativeCallSignature {
  readonly call: UmlModelIdentity;
  readonly callee: UmlModelIdentity;
  readonly inputParameters: readonly UmlModelIdentity[];
  readonly outputParameters: readonly UmlModelIdentity[];
  readonly argumentPins: readonly UmlModelIdentity[];
  readonly resultPins: readonly UmlModelIdentity[];
  readonly isSynchronous: boolean;
}
export interface NativeCallReport {
  readonly status: 'pass-facet' | 'invalid' | 'inconclusive';
  readonly operationCalls: number;
  readonly behaviorCalls: number;
  readonly startObjectCalls: number;
  readonly pins: number;
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly fullModelValidation: false;
}

/** Static call signature and Pin constraints from UML 2.5.1 §§16.14.8–16.14.10. */
export class NativeCallActionIndex {
  readonly classifiers: NativeClassifierIndex;
  readonly relations: NativeReferenceRelations;
  readonly ports: NativePortIndex;
  readonly document: UmlModelDocument;
  readonly maxSteps: number;
  readonly capabilities = immutableData({
    operationCalls: true,
    behaviorCalls: true,
    orderedParameterQueries: true,
    typedPinConformance: true,
    exactPinMultiplicity: true,
    nonPortTargetMembership: true,
    pinUniqueness: true,
    controlPinFlags: true,
    portTargetMembership: true,
    nullableTypeConformance: true,
    startObjectBehaviorCalls: true,
    fullCallSemantics: false,
    fullPinSemantics: false,
    fullPortSemantics: false,
    fullBehaviorSemantics: false,
    preciseExecution: false,
    fullModelValidation: false,
  } as const);
  #catalog: UmlMetamodelCatalog;
  #references: SemanticReferenceIndex;
  #multiplicities: NativeMultiplicityIndex;
  #consumeWork?: () => void;
  #nodes = new Map<string, Node>();
  #types = new Map<string, boolean>();
  #report?: NativeCallReport;
  constructor(
    input: UmlModelDocument | NativeClassifierIndex,
    options: { readonly maxSteps?: number; readonly consumeWork?: () => void } = {},
  ) {
    this.#consumeWork = nativeWorkConsumer(options.consumeWork);
    this.maxSteps = options.maxSteps ?? 100000;
    if (!Number.isSafeInteger(this.maxSteps) || this.maxSteps < 1)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'invalid-call-work-budget',
          path: '',
          message: 'Call analysis requires a positive safe-integer work budget.',
          hint: 'Supply maxSteps as an explicit positive limit.',
        },
      ]);
    this.classifiers =
      input instanceof NativeClassifierIndex
        ? input
        : new NativeClassifierIndex(input, { maxSteps: this.maxSteps, consumeWork: this.#consumeWork });
    this.relations = this.classifiers.relations;
    this.document = this.relations.document;
    this.ports = new NativePortIndex(this.classifiers, {
      maxSteps: this.maxSteps,
      consumeWork: this.#consumeWork,
    });
    this.#catalog = getUmlMetamodelCatalog(this.document.umlVersion);
    this.#references = new SemanticReferenceIndex(this.document);
    this.#multiplicities = new NativeMultiplicityIndex(this.document, { consumeWork: this.#consumeWork });
    for (const [ri, resource] of this.document.resources.entries())
      for (const [ei, element] of resource.elements.entries()) {
        this.#consumeWork?.();
        const identity = immutableData({ resource: resource.uri, ref: element.id });
        this.#nodes.set(key(identity), { identity, element, path: '/resources/' + ri + '/elements/' + ei });
      }
    Object.freeze(this);
  }
  #is(node: Node, type: string): boolean {
    this.#consumeWork?.();
    const id = JSON.stringify([node.element.metaclass, type]);
    let value = this.#types.get(id);
    if (value === undefined) {
      value = this.#catalog.isSubtypeOf(node.element.metaclass, type);
      this.#types.set(id, value);
    }
    return value;
  }
  #node(reference: UmlModelReference, fromResourceUri?: string): Node {
    this.#consumeWork?.();
    const result = this.#references.resolve(reference, fromResourceUri);
    if (!result.ok) throw new SemanticDataError([result.diagnostic]);
    return this.#nodes.get(key(result.target))!;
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
          ? 'Supply explicit native order,evaluable bounds and established types,or increase the work budget;no valid call was inferred.'
          : category === 'unsupported-capability'
            ? 'Keep the required native feature explicit;this selected interpreter cannot validate it and does not substitute a name or diagram caption.'
            : 'Repair native call/Pin/Parameter identity,type,ordering,multiplicity or flags;model bodies are never executed.',
    };
  }
  #call(reference: UmlModelReference, fromResourceUri?: string): Node {
    const node = this.#node(reference, fromResourceUri);
    if (!this.#is(node, 'CallAction'))
      throw new SemanticDataError([
        this.#issue(
          node,
          '',
          'not-a-native-call-action',
          node.element.metaclass + ' is not a native CallAction.',
        ),
      ]);
    return node;
  }
  #scalar(node: Node, name: string): UmlModelAtom | undefined {
    this.#consumeWork?.();
    const stored = node.element.properties[name];
    return stored === undefined
      ? nativeDefault(this.#catalog.property(node.element.metaclass, name), this.#catalog)
      : stored[0];
  }
  #work(node: Node): () => void {
    let steps = 0;
    return () => {
      this.#consumeWork?.();
      if (++steps > this.maxSteps)
        throw new SemanticDataError([
          this.#issue(
            node,
            '',
            'call-work-budget-exhausted',
            'Call analysis exceeded its ' + this.maxSteps + '-step budget.',
            'inconclusive',
          ),
        ]);
    };
  }
  #startingBehavior(node: Node, spend: () => void): Node | undefined {
    spend();
    const object = this.relations.referenceSet(node.identity, 'object')[0]!,
      type = this.relations.referenceSet(object, 'type')[0];
    if (!type)
      throw new SemanticDataError([
        this.#issue(
          node,
          'object',
          'StartObjectBehaviorAction-behavior-spec',
          'A null object Type makes the behavior query invalid under OCL2.3.1clause11.2.3.',
        ),
      ]);
    spend();
    const classifier = this.#node(type);
    // Keep the branch order in UML 2.5.1 §16.14.53. A Behavior is also
    // a BehavioredClassifier and reaches the direct Behavior branch first.
    if (this.#is(classifier, 'Behavior')) return classifier;
    if (this.#is(classifier, 'BehavioredClassifier')) {
      const behavior = this.relations.referenceSet(classifier.identity, 'classifierBehavior')[0];
      return behavior ? this.#node(behavior) : undefined;
    }
    return undefined;
  }
  #called(node: Node, spend = this.#work(node)): Node {
    if (this.#is(node, 'StartObjectBehaviorAction')) {
      let behavior: Node | undefined;
      try {
        behavior = this.#startingBehavior(node, spend);
      } catch (error) {
        if (
          !(error instanceof SemanticDataError) ||
          !error.diagnostics.some((d) => d.code === 'StartObjectBehaviorAction-behavior-spec')
        )
          throw error;
        throw new SemanticDataError([
          ...error.diagnostics,
          this.#issue(
            node,
            'object',
            'StartObjectBehaviorAction-type_of_object',
            'The invalid behavior query cannot satisfy the required nonnull Behavior invariant.',
          ),
        ]);
      }
      if (!behavior)
        throw new SemanticDataError([
          this.#issue(
            node,
            'object',
            'StartObjectBehaviorAction-type_of_object',
            'The object Type must resolve an actual Behavior or classifierBehavior;no void Behavior is inferred.',
          ),
        ]);
      return behavior;
    }
    const field = this.#is(node, 'CallOperationAction')
      ? 'operation'
      : this.#is(node, 'CallBehaviorAction')
        ? 'behavior'
        : undefined;
    if (!field)
      throw new SemanticDataError([
        this.#issue(
          node,
          '',
          'native-call-kind-unavailable',
          'Static signature interpretation for ' +
            node.element.metaclass +
            ' remains required and unimplemented.',
          'unsupported-capability',
        ),
      ]);
    return this.#node(this.relations.referenceSet(node.identity, field)[0]!);
  }
  /** The source StartObjectBehaviorAction.behavior() query can return native
   * null for a nonnull unsuitable Type;an invalid null receiver is separate. */
  behavior(reference: UmlModelReference, fromResourceUri?: string): UmlModelIdentity | undefined {
    const node = this.#call(reference, fromResourceUri);
    if (!this.#is(node, 'StartObjectBehaviorAction'))
      throw new SemanticDataError([
        this.#issue(
          node,
          '',
          'not-a-native-start-object-behavior-action',
          'The behavior() query requires a native StartObjectBehaviorAction.',
        ),
      ]);
    return this.#startingBehavior(node, this.#work(node))?.identity;
  }
  #parameterMembers(
    target: Node,
    directions: ReadonlySet<string>,
    spend: () => void,
  ): readonly UmlModelIdentity[] {
    const selected: UmlModelIdentity[] = [];
    for (const parameter of this.relations.referenceSet(target.identity, 'ownedParameter')) {
      spend();
      if (directions.has(this.#scalar(this.#node(parameter), 'direction') as string))
        selected.push(parameter);
    }
    return selected;
  }
  #ordered(
    node: Node,
    field: string,
    members: readonly UmlModelIdentity[],
    spend: () => void,
  ): readonly UmlModelIdentity[] {
    return orderedNativeSubset({
      members,
      stored: node.element.properties[field],
      spend,
      resolve: (atom) => this.#node(atom as UmlModelReference, node.identity.resource).identity,
      missingOrder: () =>
        new SemanticDataError([
          this.#issue(
            node,
            field,
            field === 'ownedParameter' ? 'call-parameter-order-inconclusive' : 'call-pin-order-inconclusive',
            'Multiple selected ' + field + ' members have no explicit native sequence.',
            'inconclusive',
          ),
        ]),
    });
  }
  callee(reference: UmlModelReference, fromResourceUri?: string): UmlModelIdentity {
    return this.#called(this.#call(reference, fromResourceUri)).identity;
  }
  inputParameters(reference: UmlModelReference, fromResourceUri?: string): readonly UmlModelIdentity[] {
    const call = this.#call(reference, fromResourceUri),
      spend = this.#work(call),
      target = this.#called(call, spend);
    return this.#ordered(target, 'ownedParameter', this.#parameterMembers(target, inputs, spend), spend);
  }
  outputParameters(reference: UmlModelReference, fromResourceUri?: string): readonly UmlModelIdentity[] {
    const call = this.#call(reference, fromResourceUri),
      spend = this.#work(call),
      target = this.#called(call, spend);
    return this.#ordered(target, 'ownedParameter', this.#parameterMembers(target, outputs, spend), spend);
  }
  argumentPins(reference: UmlModelReference, fromResourceUri?: string): readonly UmlModelIdentity[] {
    const call = this.#call(reference, fromResourceUri);
    return this.#ordered(
      call,
      'argument',
      this.relations.referenceSet(call.identity, 'argument'),
      this.#work(call),
    );
  }
  resultPins(reference: UmlModelReference, fromResourceUri?: string): readonly UmlModelIdentity[] {
    const call = this.#call(reference, fromResourceUri);
    return this.#ordered(
      call,
      'result',
      this.relations.referenceSet(call.identity, 'result'),
      this.#work(call),
    );
  }
  signature(reference: UmlModelReference, fromResourceUri?: string): NativeCallSignature {
    const call = this.#call(reference, fromResourceUri),
      spend = this.#work(call),
      target = this.#called(call, spend);
    return immutableData({
      call: call.identity,
      callee: target.identity,
      inputParameters: this.#ordered(
        target,
        'ownedParameter',
        this.#parameterMembers(target, inputs, spend),
        spend,
      ),
      outputParameters: this.#ordered(
        target,
        'ownedParameter',
        this.#parameterMembers(target, outputs, spend),
        spend,
      ),
      argumentPins: this.#ordered(
        call,
        'argument',
        this.relations.referenceSet(call.identity, 'argument'),
        spend,
      ),
      resultPins: this.#ordered(call, 'result', this.relations.referenceSet(call.identity, 'result'), spend),
      isSynchronous: this.#scalar(call, 'isSynchronous') === true,
    });
  }
  // UML 2.5.1 §16.14.8 checks argument types toward Parameters and
  // result types from Parameters toward the receiving Pins.
  #bindings(
    call: Node,
    target: Node,
    field: 'argument' | 'result',
    spend: () => void,
    diagnostics: SemanticDiagnostic[],
  ): void {
    const members = this.relations.referenceSet(call.identity, field),
      parameters = this.#parameterMembers(target, field === 'argument' ? inputs : outputs, spend),
      rule = field === 'argument' ? 'CallAction-argument_pins' : 'CallAction-result_pins';
    if (members.length !== parameters.length) {
      diagnostics.push(
        this.#issue(
          call,
          field,
          rule,
          'Call ' +
            field +
            ' count ' +
            members.length +
            ' differs from called Parameter count ' +
            parameters.length +
            '.',
        ),
      );
      return;
    }
    const pins = this.#ordered(call, field, members, spend),
      orderedParameters = this.#ordered(target, 'ownedParameter', parameters, spend);
    for (const [i, pin] of pins.entries()) {
      spend();
      const parameter = orderedParameters[i]!,
        pinNode = this.#node(pin),
        parameterNode = this.#node(parameter);
      const pinType = this.relations.referenceSet(pin, 'type')[0],
        parameterType = this.relations.referenceSet(parameter, 'type')[0];
      if (!pinType || !parameterType)
        diagnostics.push(
          this.#issue(
            call,
            field + '/' + i,
            rule,
            'An empty Pin/Parameter Type is native null;the OCL2.3.1 conformsTo expression cannot satisfy this invariant.',
          ),
        );
      else if (
        !(field === 'argument'
          ? this.classifiers.conformsTo(pinType, parameterType)
          : this.classifiers.conformsTo(parameterType, pinType))
      )
        diagnostics.push(
          this.#issue(
            call,
            field + '/' + i,
            rule,
            'Pin ' +
              pin.ref +
              ' and Parameter ' +
              parameter.ref +
              ' fail the native ' +
              field +
              ' type-conformance direction.',
          ),
        );
      if (this.#scalar(pinNode, 'isOrdered') !== this.#scalar(parameterNode, 'isOrdered'))
        diagnostics.push(
          this.#issue(
            call,
            field + '/' + i,
            rule,
            'Pin ' + pin.ref + ' ordering differs from Parameter ' + parameter.ref + '.',
          ),
        );
      try {
        if (
          !(field === 'argument'
            ? this.#multiplicities.compatibleWith(pin, parameter)
            : this.#multiplicities.compatibleWith(parameter, pin))
        )
          diagnostics.push(
            this.#issue(
              call,
              field + '/' + i,
              rule,
              'Pin ' +
                pin.ref +
                ' and Parameter ' +
                parameter.ref +
                ' fail the native ' +
                field +
                ' compatibleWith multiplicity direction.',
            ),
          );
      } catch (error) {
        if (!(error instanceof SemanticDataError)) throw error;
        diagnostics.push(...error.diagnostics);
      }
    }
  }
  inspect(): NativeCallReport {
    if (this.#report) return this.#report;
    let operationCalls = 0,
      behaviorCalls = 0,
      startObjectCalls = 0,
      pins = 0;
    const diagnostics: SemanticDiagnostic[] = [];
    let active = this.#nodes.values().next().value as Node | undefined,
      steps = 0;
    const spend = () => {
      this.#consumeWork?.();
      if (++steps > this.maxSteps)
        throw new SemanticDataError([
          this.#issue(
            active!,
            '',
            'call-work-budget-exhausted',
            'Call analysis exceeded its ' + this.maxSteps + '-step budget.',
            'inconclusive',
          ),
        ]);
    };
    try {
      for (const node of this.#nodes.values()) {
        this.#consumeWork?.();
        active = node;
        if (this.#is(node, 'Pin')) {
          spend();
          pins++;
          if (!nativePinFlagRule('not_unique', (field) => this.#scalar(node, field)))
            diagnostics.push(
              this.#issue(
                node,
                'isUnique',
                'Pin-not_unique',
                'A native Pin must have isUnique=false;its inherited true default does not satisfy this invariant.',
              ),
            );
          if (!nativePinFlagRule('control_pins', (field) => this.#scalar(node, field)))
            diagnostics.push(
              this.#issue(
                node,
                'isControlType',
                'Pin-control_pins',
                'A control Pin requires the native isControlType flag.',
              ),
            );
          diagnostics.push(...this.#multiplicities.inspect(node.identity).diagnostics);
        }
        if (!this.#is(node, 'CallAction')) continue;
        spend();
        if (this.#is(node, 'CallOperationAction')) operationCalls++;
        else if (this.#is(node, 'CallBehaviorAction')) behaviorCalls++;
        else if (this.#is(node, 'StartObjectBehaviorAction')) {
          startObjectCalls++;
          if (this.relations.referenceSet(node.identity, 'onPort').length)
            diagnostics.push(
              this.#issue(
                node,
                'onPort',
                'StartObjectBehaviorAction-no_onport',
                'A StartObjectBehaviorAction cannot specify onPort.',
              ),
            );
          try {
            const object = this.relations.referenceSet(node.identity, 'object')[0]!;
            if (!this.#multiplicities.is(object, '1', '1'))
              diagnostics.push(
                this.#issue(
                  node,
                  'object',
                  'StartObjectBehaviorAction-multiplicity_of_object',
                  'The object Pin must have exact multiplicity1..1.',
                ),
              );
          } catch (error) {
            if (!(error instanceof SemanticDataError)) throw error;
            diagnostics.push(...error.diagnostics);
          }
        }
        if (
          this.relations.referenceSet(node.identity, 'result').length &&
          this.#scalar(node, 'isSynchronous') !== true
        )
          diagnostics.push(
            this.#issue(
              node,
              'isSynchronous',
              'CallAction-synchronous_call',
              'Result Pins require a synchronous CallAction.',
            ),
          );
        try {
          const target = this.#called(node, spend),
            onPort = this.relations.referenceSet(node.identity, 'onPort');
          if (this.#is(node, 'CallBehaviorAction') && onPort.length)
            diagnostics.push(
              this.#issue(
                node,
                'onPort',
                'CallBehaviorAction-no_onport',
                'A CallBehaviorAction cannot specify onPort.',
              ),
            );
          // Independent source invariants retain a definite violation even when
          // interpreting the other side is inconclusive or unsupported.
          for (const field of ['argument', 'result'] as const)
            try {
              this.#bindings(node, target, field, spend, diagnostics);
            } catch (error) {
              if (!(error instanceof SemanticDataError)) throw error;
              diagnostics.push(...error.diagnostics);
            }
          if (this.#is(node, 'CallOperationAction')) {
            const pin = this.relations.referenceSet(node.identity, 'target')[0]!,
              type = this.relations.referenceSet(pin, 'type')[0],
              required = onPort[0] ?? target.identity;
            if (!type)
              diagnostics.push(
                this.#issue(
                  node,
                  'target',
                  'CallOperationAction-type_target_pin',
                  'The target Pin Type is native null;the OCL2.3.1 classifier/property calls cannot satisfy type_target_pin.',
                ),
              );
            else if (
              !this.classifiers
                .allFeatures(type, undefined, spend)
                .some((feature) => key(feature) === key(required))
            )
              diagnostics.push(
                this.#issue(
                  node,
                  'target',
                  'CallOperationAction-type_target_pin',
                  'Target Type allFeatures does not contain the exact called Operation/onPort identity.',
                ),
              );
            else if (onPort.length) {
              try {
                const interfaces = [
                  ...this.ports.provided(onPort[0]!, undefined, spend),
                  ...this.ports.required(onPort[0]!, undefined, spend),
                ];
                let contains = false;
                for (const contract of interfaces) {
                  spend();
                  if (
                    this.classifiers
                      .allFeatures(contract, undefined, spend)
                      .some((feature) => key(feature) === key(target.identity))
                  ) {
                    contains = true;
                    break;
                  }
                }
                if (!contains)
                  diagnostics.push(
                    this.#issue(
                      node,
                      'onPort',
                      'CallOperationAction-type_target_pin',
                      'No provided/required Interface contains the exact called Operation as an owned or inherited Feature.',
                    ),
                  );
              } catch (error) {
                if (!(error instanceof SemanticDataError)) throw error;
                diagnostics.push(...error.diagnostics);
                if (error.diagnostics.some((d) => d.category === 'invalid-model'))
                  diagnostics.push(
                    this.#issue(
                      node,
                      'onPort',
                      'CallOperationAction-type_target_pin',
                      'The native Port Interface query is invalid and cannot satisfy call-target membership.',
                    ),
                  );
              }
            }
          }
        } catch (error) {
          if (!(error instanceof SemanticDataError)) throw error;
          diagnostics.push(...error.diagnostics);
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
      operationCalls,
      behaviorCalls,
      startObjectCalls,
      pins,
      diagnostics,
      fullModelValidation: false,
    }));
  }
  assertCalls(): void {
    const report = this.inspect();
    if (report.diagnostics.length) throw new SemanticDataError(report.diagnostics);
  }
}
