import type { UmlModelWorkspace, SemanticWorkspaceBindings } from './workspace.js';
import type { UmlModelIdentity } from './ownership.js';
import { immutableData } from './immutable.js';
import {
  NativeInteractionContext,
  interactionKey as key,
  type NativeInteractionOptions,
  type NativeInteractionValue,
  type NativeInteractionTrustedContext,
} from './native-interaction-context.js';
export type {
  NativeInteractionOptions,
  NativeInteractionValue,
} from './native-interaction-context.js';
export const nativeMessageSorts = [
  'synchCall',
  'asynchCall',
  'asynchSignal',
  'reply',
  'createMessage',
  'deleteMessage',
] as const;
export interface NativeInteractionLifeline {
  readonly element: UmlModelIdentity;
  readonly name: string;
  readonly represents?: UmlModelIdentity;
  readonly representedType?: UmlModelIdentity;
  readonly selector?: NativeInteractionValue;
}
export interface NativeInteractionFragment {
  readonly element: UmlModelIdentity;
  readonly metaclass: string;
  readonly owner: UmlModelIdentity;
  readonly covered: readonly UmlModelIdentity[];
  readonly operator?: 'alt' | 'opt' | 'loop' | 'par';
  readonly operands?: readonly UmlModelIdentity[];
  readonly guard?: {
    readonly constraint: UmlModelIdentity;
    readonly specification: NativeInteractionValue;
  };
  readonly invariant?: NativeInteractionFragment['guard'];
  readonly start?: UmlModelIdentity;
  readonly finish?: UmlModelIdentity;
  readonly refersTo?: UmlModelIdentity;
  readonly arguments?: readonly NativeInteractionValue[];
}
export interface NativeInteractionScope {
  readonly element: UmlModelIdentity;
  readonly fragments: readonly UmlModelIdentity[];
}
export interface NativeInteractionMessage {
  readonly element: UmlModelIdentity;
  readonly name: string;
  readonly sort: (typeof nativeMessageSorts)[number];
  readonly kind: 'complete' | 'found' | 'lost';
  readonly sendEvent?: UmlModelIdentity;
  readonly receiveEvent?: UmlModelIdentity;
  readonly sender?: UmlModelIdentity;
  readonly receiver?: UmlModelIdentity;
  readonly signature?: UmlModelIdentity;
  readonly arguments: readonly NativeInteractionValue[];
}
export interface NativeInteractionOrderFact {
  readonly before: UmlModelIdentity;
  readonly after: UmlModelIdentity;
  readonly reason: 'same-scope-lifeline' | 'message-send-receive' | 'general-ordering';
  readonly scope: UmlModelIdentity;
  readonly basis?: UmlModelIdentity;
}
export interface NativeInteractionDescription {
  readonly workspace: UmlModelWorkspace;
  readonly interaction: UmlModelIdentity;
  readonly lifelines: readonly NativeInteractionLifeline[];
  readonly messages: readonly NativeInteractionMessage[];
  readonly fragments: readonly NativeInteractionFragment[];
  readonly scopes: readonly NativeInteractionScope[];
  readonly orderFacts: readonly NativeInteractionOrderFact[];
  readonly work: {
    readonly maxInteractionSteps: number;
    readonly usedInteractionSteps: number;
  };
  readonly capabilities: {
    readonly nativeIdentityFoundation: true;
    readonly completeNativePartialOrder: false;
    readonly calledInteractionExpansion: false;
    readonly traceExecution: false;
    readonly fullMessageValidation: false;
    readonly fullInteractionValidation: false;
    readonly fullModelValidation: false;
  };
}
function ownedValues(c: NativeInteractionContext, owner: UmlModelIdentity, field: string) {
  return c.ordered(owner, field).map(id => {
    c.requireOwner(id, owner);
    return c.value(id);
  });
}

function describeLifelines(c: NativeInteractionContext, root: UmlModelIdentity) {
  const lifelines: NativeInteractionLifeline[] = [],
    lifelineIds = new Set<string>();
  for (const id of c.refs(root, 'lifeline')) {
    if (c.node(id).metaclass !== 'Lifeline')
      c.fail(id, '', 'native-interaction-lifeline-kind', 'Select actual Lifeline records.');
    c.requireOwner(id, root);
    lifelineIds.add(key(id));
    // Lifeline::represents and ::selector identify the instance context
    // under UML 2.5.1 §§17.3.3 and 17.12.17.
    const represents = c.one(id, 'represents'),
      selector = c.one(id, 'selector');
    let representedType: UmlModelIdentity | undefined;
    if (represents) {
      if (c.node(represents).metaclass !== 'Property')
        c.fail(
          represents,
          '',
          'native-interaction-represents',
          'Only an actual optional represented Property is in the finite adapter.',
          'unsupported-capability',
        );
      representedType = c.one(represents, 'type');
    }
    if (c.refs(id, 'decomposedAs').length)
      c.fail(
        id,
        'decomposedAs',
        'native-interaction-decomposition',
        'PartDecomposition expansion is outside the finite adapter.',
        'unsupported-capability',
      );
    if (selector) {
      c.requireOwner(selector, id);
      if (!['LiteralInteger', 'LiteralString'].includes(c.node(selector).metaclass))
        c.fail(
          selector,
          '',
          'Lifeline-selector_int_or_string',
          'A Lifeline selector must be a native LiteralInteger or LiteralString.',
        );
    }
    lifelines.push({
      element: id,
      name: c.name(id),
      ...(represents ? { represents } : {}),
      ...(representedType ? { representedType } : {}),
      ...(selector ? { selector: c.value(selector) } : {}),
    });
  }
  return { lifelines, lifelineIds };
}

function requireOccurrence(
  c: NativeInteractionContext,
  fragments: ReadonlyMap<string, NativeInteractionFragment>,
  id: UmlModelIdentity,
): NativeInteractionFragment {
  const f = fragments.get(key(id));
  if (!f || !c.catalog.isSubtypeOf(f.metaclass, 'OccurrenceSpecification'))
    c.fail(
      id,
      '',
      'native-interaction-occurrence-scope',
      'The endpoint must be an actual OccurrenceSpecification in the selected Interaction tree.',
    );
  return f!;
}

function describeFragments(
  c: NativeInteractionContext,
  root: UmlModelIdentity,
  lifelineIds: ReadonlySet<string>,
  allowStateInvariants = false,
) {
  const fragments = new Map<string, NativeInteractionFragment>(),
    scopes: NativeInteractionScope[] = [],
    scopeQueue = [{ element: root, depth: 0 }],
    orderFacts: NativeInteractionOrderFact[] = [];
  const covered = (id: UmlModelIdentity, one = false) => {
    const a = c.refs(id, 'covered');
    if (one && a.length !== 1)
      c.fail(
        id,
        'covered',
        'native-interaction-coverage',
        'An Occurrence/ExecutionSpecification requires one actual covered Lifeline.',
      );
    if (a.some((x) => !lifelineIds.has(key(x))))
      c.fail(
        id,
        'covered',
        'native-interaction-coverage',
        'Every covered Lifeline must belong to the selected Interaction.',
      );
    return a;
  };
  for (const { element: scope, depth } of scopeQueue) {
    c.spend();
    if (depth > 20)
      c.fail(
        scope,
        'fragment',
        'native-interaction-depth',
        'The selected fragment tree exceeds20nesting levels.',
        'inconclusive',
      );
    const rows = c.ordered(scope, 'fragment');
    scopes.push({ element: scope, fragments: rows });
    for (const id of rows) {
      c.requireOwner(id, scope);
      if (fragments.has(key(id)))
        c.fail(
          id,
          'owner',
          'native-interaction-fragment-owner',
          'A native fragment must have one selected owner.',
        );
      const metaclass = c.node(id).metaclass,
        occurrence = c.catalog.isSubtypeOf(metaclass, 'OccurrenceSpecification'),
        execution = c.catalog.isSubtypeOf(metaclass, 'ExecutionSpecification');
      if (
        !occurrence &&
        !execution &&
        !['CombinedFragment', 'InteractionUse'].includes(metaclass) &&
        !(allowStateInvariants && metaclass === 'StateInvariant')
      )
        c.fail(
          id,
          '',
          'native-interaction-fragment-unsupported',
          'The selected fragment kind is outside this finite Interaction foundation.',
          'unsupported-capability',
        );
      const record: NativeInteractionFragment = {
        element: id,
        metaclass,
        owner: scope,
        covered: covered(id, occurrence || execution || metaclass === 'StateInvariant'),
      };
      // UML 2.5.1 §§17.2.4.5 and 17.12.25 attach the invariant
      // to one Lifeline. Its Constraint identifies a condition at a point.
      if (metaclass === 'StateInvariant') {
        const constraint = c.one(id, 'invariant', true)!;
        if (!c.catalog.isSubtypeOf(c.node(constraint).metaclass, 'Constraint'))
          c.fail(constraint, '', 'native-timing-invariant-kind', 'A StateInvariant requires an actual native Constraint.');
        c.requireOwner(constraint, id);
        const specification = c.one(constraint, 'specification', true)!;
        c.requireOwner(specification, constraint);
        Object.assign(record, { invariant: { constraint, specification: c.value(specification) } });
      }
      // UML 2.5.1 §§17.6.3 and 17.12.3 make an Operand a native
      // scope whose ordered fragments and optional guard must stay together.
      if (metaclass === 'CombinedFragment') {
        if (c.refs(id, 'cfragmentGate').length)
          c.fail(
            id,
            'cfragmentGate',
            'native-interaction-gates',
            'CombinedFragment Gate matching is outside the adapter.',
            'unsupported-capability',
          );
        const op = c.scalar(id, 'interactionOperator');
        if (typeof op !== 'string' || !['alt', 'opt', 'loop', 'par'].includes(op))
          c.fail(
            id,
            'interactionOperator',
            'native-interaction-operator',
            'Only alt/opt/loop/par are in the finite adapter.',
            'unsupported-capability',
          );
        const operands = c.ordered(id, 'operand');
        if (
          !operands.length ||
          (['opt', 'loop'].includes(String(op)) && operands.length !== 1)
        )
          c.fail(
            id,
            'operand',
            'CombinedFragment-opt_loop_break_neg',
            'Selected opt/loop fragments require exactly one operand;other selected operators require at least one.',
          );
        Object.assign(record, { operator: op, operands });
        for (const operand of operands) {
          if (c.node(operand).metaclass !== 'InteractionOperand')
            c.fail(
              operand,
              '',
              'native-interaction-operand-kind',
              'CombinedFragment operands require native InteractionOperand records.',
            );
          c.requireOwner(operand, id);
          const guard = c.one(operand, 'guard');
          let caption: NativeInteractionFragment['guard'];
          if (guard) {
            if (c.node(guard).metaclass !== 'InteractionConstraint')
              c.fail(
                guard,
                '',
                'native-interaction-guard-kind',
                'An operand guard must be an actual InteractionConstraint.',
              );
            c.requireOwner(guard, operand);
            const spec = c.one(guard, 'specification', true)!;
            c.requireOwner(spec, guard);
            caption = { constraint: guard, specification: c.value(spec) };
          }
          fragments.set(key(operand), {
            element: operand,
            metaclass: 'InteractionOperand',
            owner: id,
            covered: covered(operand),
            ...(caption ? { guard: caption } : {}),
          });
          scopeQueue.push({ element: operand, depth: depth + 1 });
        }
      }
      if (execution)
        Object.assign(record, {
          start: c.one(id, 'start', true)!,
          finish: c.one(id, 'finish', true)!,
        });
      if (metaclass === 'InteractionUse') {
        if (c.refs(id, 'actualGate').length)
          c.fail(
            id,
            'actualGate',
            'native-interaction-gates',
            'Actual Gate matching is outside this adapter.',
            'unsupported-capability',
          );
        const refersTo = c.one(id, 'refersTo', true)!;
        if (c.node(refersTo).metaclass !== 'Interaction')
          c.fail(
            refersTo,
            '',
            'native-interaction-use-target',
            'InteractionUse must refer to an actual Interaction.',
          );
        Object.assign(record, { refersTo, arguments: ownedValues(c, id, 'argument') });
      }
      fragments.set(key(id), record);
    }
  }
  // ExecutionSpecification::same_lifeline is defined in UML 2.5.1 §17.12.8.
  for (const fragment of fragments.values())
    if (fragment.start && fragment.finish) {
      const a = requireOccurrence(c, fragments, fragment.start),
        b = requireOccurrence(c, fragments, fragment.finish);
      if (
        key(a.covered[0]!) !== key(b.covered[0]!) ||
        key(a.covered[0]!) !== key(fragment.covered[0]!)
      )
        c.fail(
          fragment.element,
          'start',
          'ExecutionSpecification-same_lifeline',
          'Execution start/finish and its glyph must cover the same actual Lifeline.',
        );
    }
  // UML 2.5.1 §17.6.3.11 describes weak sequencing.
  // This finite basis orders occurrences on a shared
  // Lifeline in the same scope, then records explicit GeneralOrdering separately.
  for (const scope of scopes) {
    const last = new Map<string, UmlModelIdentity>();
    for (const id of scope.fragments) {
      const f = fragments.get(key(id))!;
      if (c.catalog.isSubtypeOf(f.metaclass, 'OccurrenceSpecification')) {
        const life = key(f.covered[0]!),
          previous = last.get(life);
        if (previous)
          orderFacts.push({
            before: previous,
            after: id,
            reason: 'same-scope-lifeline',
            scope: scope.element,
          });
        last.set(life, id);
      }
    }
  }
  return { fragments, scopes, orderFacts };
}

function describeMessages(
  c: NativeInteractionContext,
  root: UmlModelIdentity,
  fragments: ReadonlyMap<string, NativeInteractionFragment>,
  orderFacts: NativeInteractionOrderFact[],
) {
  const messages: NativeInteractionMessage[] = [],
    usedEnds = new Map<string, UmlModelIdentity>();
  for (const id of c.refs(root, 'message')) {
    if (c.node(id).metaclass !== 'Message')
      c.fail(id, '', 'native-interaction-message-kind', 'Select actual Message records.');
    c.requireOwner(id, root);
    const sort = c.scalar(id, 'messageSort');
    if (typeof sort !== 'string' || !(nativeMessageSorts as readonly string[]).includes(sort))
      c.fail(
        id,
        'messageSort',
        'native-interaction-message-sort',
        'The Message sort is outside the finite adapter.',
        'unsupported-capability',
      );
    // Message::messageKind is derived from the presence of its ends in
    // UML 2.5.1 §§17.12.18 and 17.12.20. A missing end stays absent.
    const sendEvent = c.one(id, 'sendEvent'),
      receiveEvent = c.one(id, 'receiveEvent');
    if (!sendEvent && !receiveEvent)
      c.fail(
        id,
        'sendEvent',
        'native-interaction-message-unknown',
        'A displayed Message needs at least one known native MessageEnd.',
        'unsupported-capability',
      );
    if (sendEvent && receiveEvent && key(sendEvent) === key(receiveEvent))
      c.fail(
        id,
        'sendEvent',
        'native-interaction-message-roles',
        'One occurrence cannot be both MessageEnds.',
      );
    const end = (event: UmlModelIdentity | undefined) => {
      if (!event) return;
      const node = c.node(event);
      if (
        !['MessageOccurrenceSpecification', 'DestructionOccurrenceSpecification'].includes(
          node.metaclass,
        )
      )
        c.fail(
          event,
          '',
          'native-interaction-message-end',
          'Known MessageEnds require MessageOccurrenceSpecifications;Gate matching is outside the adapter.',
          c.catalog.isSubtypeOf(node.metaclass, 'MessageEnd')
            ? 'unsupported-capability'
            : 'invalid-model',
        );
      const f = requireOccurrence(c, fragments, event);
      const message = c.one(event, 'message', true)!;
      if (key(message) !== key(id) || usedEnds.has(key(event)))
        c.fail(
          event,
          'message',
          'native-interaction-message-role',
          'The occurrence must identify exactly its actual Message.',
        );
      usedEnds.set(key(event), id);
      return f;
    };
    const send = end(sendEvent),
      receive = end(receiveEvent);
    // UML 2.5.1 §17.12.18.7 defines cannot_cross_boundaries for known ends.
    if (send && receive) {
      if (key(send.owner) !== key(receive.owner))
        c.fail(
          id,
          'receiveEvent',
          'Message-cannot_cross_boundaries',
          'Send and receive occurrences must share the actual enclosing Interaction/Operand.',
        );
      orderFacts.push({
        before: sendEvent!,
        after: receiveEvent!,
        reason: 'message-send-receive',
        scope: send.owner,
        basis: id,
      });
    }
    if (
      sort === 'deleteMessage' &&
      receive?.metaclass !== 'DestructionOccurrenceSpecification'
    )
      c.fail(
        id,
        'receiveEvent',
        'native-interaction-delete-end',
        'A delete Message must end in a native DestructionOccurrenceSpecification.',
      );
    const signature = c.one(id, 'signature');
    if (signature) {
      const kind = c.node(signature).metaclass,
        isOperation = c.catalog.isSubtypeOf(kind, 'Operation'),
        isSignal = c.catalog.isSubtypeOf(kind, 'Signal');
      if (
        !(
          (isOperation && ['synchCall', 'asynchCall', 'reply'].includes(String(sort))) ||
          (isSignal && sort === 'asynchSignal')
        ) ||
        c.node(id).properties.name?.[0] !== c.node(signature).properties.name?.[0]
      )
        c.fail(
          id,
          'signature',
          'Message-signature_refer_to',
          'The actual signature kind,Message sort and native name must agree.',
        );
    }
    messages.push({
      element: id,
      name: c.name(id),
      sort: sort as NativeInteractionMessage['sort'],
      kind: sendEvent && receiveEvent ? 'complete' : sendEvent ? 'lost' : 'found',
      ...(sendEvent ? { sendEvent, sender: send!.covered[0] } : {}),
      ...(receiveEvent ? { receiveEvent, receiver: receive!.covered[0] } : {}),
      ...(signature ? { signature } : {}),
      arguments: ownedValues(c, id, 'argument'),
    });
  }
  return messages;
}

function appendGeneralOrderings(
  c: NativeInteractionContext,
  root: UmlModelIdentity,
  fragments: ReadonlyMap<string, NativeInteractionFragment>,
  orderFacts: NativeInteractionOrderFact[],
) {
  // Explicit GeneralOrdering contributes actual before and after identities
  // in addition to the selected sequencing facts. See UML 2.5.1 §17.12.10.
  const owners = [root, ...Array.from(fragments.values(), fragment => fragment.element)];
  for (const fragment of owners)
    for (const ordering of c.refs(fragment, 'generalOrdering')) {
      c.requireOwner(ordering, fragment);
      const before = c.one(ordering, 'before', true)!,
        after = c.one(ordering, 'after', true)!;
      requireOccurrence(c, fragments, before);
      requireOccurrence(c, fragments, after);
      orderFacts.push({
        before,
        after,
        reason: 'general-ordering',
        scope: fragment,
        basis: ordering,
      });
    }
}

function validateOrderFacts(
  c: NativeInteractionContext,
  root: UmlModelIdentity,
  orderFacts: readonly NativeInteractionOrderFact[],
) {
  const successors = new Map<string, Set<string>>(),
    indegree = new Map<string, number>();
  for (const fact of orderFacts) {
    c.spend();
    const a = key(fact.before),
      b = key(fact.after);
    if (!successors.has(a)) successors.set(a, new Set());
    indegree.set(a, indegree.get(a) ?? 0);
    indegree.set(b, indegree.get(b) ?? 0);
    if (!successors.get(a)!.has(b)) {
      successors.get(a)!.add(b);
      indegree.set(b, indegree.get(b)! + 1);
    }
  }
  const queue = [...indegree].filter(([, n]) => n === 0).map(([id]) => id);
  let visited = 0;
  for (const id of queue) {
    c.spend();
    visited++;
    for (const target of successors.get(id) ?? []) {
      c.spend();
      indegree.set(target, indegree.get(target)! - 1);
      if (indegree.get(target) === 0) queue.push(target);
    }
  }
  if (visited !== indegree.size)
    c.fail(
      root,
      'generalOrdering',
      'native-interaction-order-cycle',
      'The selected same-scope/send-receive/GeneralOrdering facts contain a cycle.',
    );
}

/** Reads the native identities and selected ordering facts shared by behavioral views. */
export class NativeInteractionViewIndex {
  readonly bindings: SemanticWorkspaceBindings;
  readonly description: NativeInteractionDescription;

  constructor(
    workspace: UmlModelWorkspace,
    options: NativeInteractionOptions,
    trusted?: NativeInteractionTrustedContext,
  ) {
    const c = new NativeInteractionContext(workspace, options, trusted),
      root = options.interaction;
    this.bindings = c.bound;
    if (c.node(root).metaclass !== 'Interaction')
      c.fail(
        root,
        '',
        'native-interaction-root-kind',
        'Select an exact native Interaction.',
        'unsupported-capability',
      );
    if (c.refs(root, 'formalGate').length)
      c.fail(
        root,
        'formalGate',
        'native-interaction-gates',
        'Gate matching is outside the finite adapter.',
        'unsupported-capability',
      );
    const { lifelines, lifelineIds } = describeLifelines(c, root);
    const { fragments, scopes, orderFacts } = describeFragments(c, root, lifelineIds, trusted?.allowStateInvariants);
    const messages = describeMessages(c, root, fragments, orderFacts);
    appendGeneralOrderings(c, root, fragments, orderFacts);
    validateOrderFacts(c, root, orderFacts);
    this.description = immutableData({
      workspace: c.bound.document,
      interaction: root,
      lifelines,
      messages,
      fragments: [...fragments.values()],
      scopes,
      orderFacts,
      work: { maxInteractionSteps: c.max, usedInteractionSteps: c.used },
      capabilities: {
        nativeIdentityFoundation: true,
        completeNativePartialOrder: false,
        calledInteractionExpansion: false,
        traceExecution: false,
        fullMessageValidation: false,
        fullInteractionValidation: false,
        fullModelValidation: false,
      },
    });
    Object.freeze(this);
  }
}
export function describeNativeInteraction(
  workspace: UmlModelWorkspace,
  options: NativeInteractionOptions,
): NativeInteractionDescription {
  return new NativeInteractionViewIndex(workspace, options).description;
}
