import { nativeViewProfileCaptions } from './native-view-profile-captions.js';
import type { NativeProfileDisplay, NativeProfileCaptionBinding } from './profile-captions.js';
import {
  SequenceSchema,
  type SequenceDiagram,
  type SequenceEvent,
  type Participant,
  type Message,
} from '../model.js';
import type { UmlModelWorkspace, UmlBindingProjection, SemanticWorkspaceBindings } from './workspace.js';
import type { UmlModelIdentity } from './ownership.js';
import { SemanticDataError, type SemanticDiagnosticCategory } from './resources.js';
import { immutableData } from './immutable.js';
import {
  NativeInteractionViewIndex,
  type NativeInteractionOptions,
  type NativeInteractionMessage,
  type NativeInteractionFragment,
  type NativeInteractionDescription,
} from './native-interaction.js';
import {
  interactionKey as key, type NativeInteractionTrustedContext, type NativeInteractionWork,
} from './native-interaction-context.js';
import {
  nativeSequenceScopeOrders,
  type NativeSequenceScopeOrder,
} from './sequence-view-order.js';
export interface NativeSequenceViewOptions extends NativeInteractionOptions {
  readonly profileDisplay?: NativeProfileDisplay;
  readonly theme?: SequenceDiagram['theme'];
  readonly seed?: number;
}
export interface NativeSequenceBinding {
  readonly element: UmlModelIdentity;
  readonly occurrenceId?: string;
  readonly presentationId: string;
  readonly eventPath?: string;
  readonly nativeOwner?: UmlModelIdentity;
  readonly scope?: UmlModelIdentity;
}
export interface NativeSequenceMessageBinding extends NativeSequenceBinding {
  readonly native: NativeInteractionMessage;
  readonly sourceOccurrenceId?: string;
  readonly targetOccurrenceId?: string;
  readonly sendPoint?: string;
  readonly receivePoint?: string;
}
export interface NativeSequenceExecutionBinding extends NativeSequenceBinding {
  readonly start: UmlModelIdentity;
  readonly finish: UmlModelIdentity;
  readonly covered: UmlModelIdentity;
  readonly executionKey: string;
}
export interface NativeSequenceViewProjection {
  readonly profileApplications?: readonly NativeProfileCaptionBinding[];
  readonly workspace: UmlModelWorkspace;
  readonly viewId: string;
  readonly interaction: UmlModelIdentity;
  readonly diagram: SequenceDiagram;
  readonly interactionBinding: NativeSequenceBinding;
  readonly lifelines: readonly (NativeSequenceBinding & {
    readonly native: NativeInteractionDescription['lifelines'][number];
  })[];
  readonly messages: readonly NativeSequenceMessageBinding[];
  readonly fragments: readonly (NativeSequenceBinding & {
    readonly native: NativeInteractionFragment;
  })[];
  readonly executions: readonly NativeSequenceExecutionBinding[];
  readonly points: readonly (NativeSequenceBinding & {
    readonly role: 'send' | 'receive' | 'execution-boundary';
  })[];
  readonly orders: readonly NativeSequenceScopeOrder[];
  readonly nativeOrderFacts: NativeInteractionDescription['orderFacts'];
  readonly work: {
    readonly maxInteractionSteps: number;
    readonly usedInteractionSteps: number;
  };
  readonly capabilities: {
    readonly staticSequenceProjection: true;
    readonly authoredLinearizationIsNativeOrder: false;
    readonly calledInteractionExpansion: false;
    readonly traceExecution: false;
    readonly fullMessageValidation: false;
    readonly fullInteractionValidation: false;
    readonly fullModelValidation: false;
  };
}
export const nativeSequencePresentationId = (id: string) =>
  'seq_' +
  Array.from({ length: id.length }, (_, i) =>
    id.charCodeAt(i).toString(16).padStart(4, '0'),
  ).join('');
/** Project a qualified native Interaction and its selected display order into Sequence JSON. */
export function projectNativeSequenceView(
  workspace: UmlModelWorkspace,
  viewId: string,
  options: NativeSequenceViewOptions,
): NativeSequenceViewProjection {
  return projectSequenceView(workspace, viewId, options);
}
/** Selected publication supplies the same immutable bindings and one request counter. */
export function projectBoundNativeSequenceView(
  bound: SemanticWorkspaceBindings,
  viewId: string,
  options: NativeSequenceViewOptions,
  work: NativeInteractionWork,
): NativeSequenceViewProjection {
  return projectSequenceView(bound.document, viewId, options, { bound, work });
}
function projectSequenceView(
  workspace: UmlModelWorkspace,
  viewId: string,
  options: NativeSequenceViewOptions,
  trusted?: NativeInteractionTrustedContext,
): NativeSequenceViewProjection {
  const index = new NativeInteractionViewIndex(workspace, options, trusted),
    d = index.description,
    bound = index.bindings,
    view = bound.view(viewId),
    root = d.interaction,
    max = d.work.maxInteractionSteps;
  const work = trusted?.work ?? { used: d.work.usedInteractionSteps, limit: max };
  const viewPath = '/views/' + bound.document.views.findIndex((v) => v.id === viewId);
  const model = new Map<
    string,
    {
      element: UmlModelWorkspace['model']['resources'][number]['elements'][number];
      path: string;
    }
  >();
  const fail = (
    id: UmlModelIdentity,
    code: string,
    message: string,
    category: SemanticDiagnosticCategory = 'invalid-model',
  ): never => {
    throw new SemanticDataError([
      {
        severity: 'error',
        category,
        code,
        path:
          code.includes('linearization') || code === 'native-sequence-lifeline-order'
            ? viewPath + (view.interactionView ? '/interactionView' : '')
            : code === 'native-sequence-view-kind'
              ? viewPath + '/kind'
              : code === 'native-sequence-view-version'
                ? viewPath + '/interactionView/version'
                : [
                      'native-sequence-occurrence',
                      'native-sequence-parent',
                      'native-sequence-root-parent',
                      'native-sequence-occurrence-scope',
                      'native-sequence-hidden-end',
                      'native-sequence-execution-boundary',
                    ].includes(code)
                  ? viewPath + '/occurrences'
                  : (model.get(key(id))?.path ?? viewPath),
        resourceUri: id.resource,
        elementId: id.ref,
        message,
        hint:
          category === 'inconclusive'
            ? 'Provide the explicit interactionView linearizations or increase the shared maxInteractionSteps limit;no partial projection was returned.'
            : 'Repair actual qualified native roles,visible endpoint/parent occurrences or interactionView permutations;names and drawing positions never create native facts.',
      },
    ]);
  };
  const spend = (amount = 1) => {
    if ((work.used += amount) > work.limit)
      fail(
        root,
        'native-sequence-budget',
        'The shared Interaction/native Sequence projection allowance was exhausted.',
        'inconclusive',
      );
  };
  for (const [ri, r] of d.workspace.model.resources.entries())
    for (const [ei, e] of r.elements.entries()) {
      spend();
      model.set(key({ resource: r.uri, ref: e.id }), {
        element: e,
        path: `/model/resources/${ri}/elements/${ei}`,
      });
    }
  const text = (id: UmlModelIdentity, value: string) => {
    spend(value.length + 1);
    if (value.length > 8000)
      fail(
        id,
        'native-sequence-caption-limit',
        'A passive Sequence caption exceeds8000characters.',
        'inconclusive',
      );
    return value;
  };
  const name = (id: UmlModelIdentity) => {
    const n = model.get(key(id));
    if (!n)
      fail(
        id,
        'native-sequence-reference',
        'A selected native caption identity is unresolved.',
      );
    const value = n!.element.properties.name?.[0];
    return text(id, typeof value === 'string' ? value : id.ref);
  };
  if (view.kind !== 'sequence')
    fail(
      root,
      'native-sequence-view-kind',
      'Select an explicit kind:sequence view.',
      'unsupported-capability',
    );
  if (view.interactionView && view.interactionView.version !== 1)
    fail(
      root,
      'native-sequence-view-version',
      'Only interactionView version1is implemented.',
      'unsupported-capability',
    );
  const orders = nativeSequenceScopeOrders(d, view.interactionView, { spend, fail }),
    orderByScope = new Map(orders.map((o) => [key(o.scope), o])),
    nativeFragments = new Map(d.fragments.map((f) => [key(f.element), f]));
  const occurrences = bound.projectBindings(viewId),
    visible = occurrences.filter((o) => !o.effectiveHidden),
    byElement = new Map<string, UmlBindingProjection[]>(),
    hidden = new Set(occurrences.filter((o) => o.effectiveHidden).map((o) => key(o.element)));
  for (const o of visible) {
    spend();
    const a = byElement.get(key(o.element)) ?? [];
    a.push(o);
    byElement.set(key(o.element), a);
  }
  const pick = (id: UmlModelIdentity, required = true) => {
    spend();
    const a = byElement.get(key(id)) ?? [];
    if (a.length > 1 || (required && a.length !== 1))
      fail(
        id,
        'native-sequence-occurrence',
        'Each displayed native glyph/endpoint requires one unique visible occurrence.',
      );
    return a[0];
  };
  const rootOccurrence = pick(root)!;
  const profiles = nativeViewProfileCaptions(d.workspace.model, options, spend, max);
  const profileLabel = (id: UmlModelIdentity, o: UmlBindingProjection, value: string) =>
    profiles?.label(id, nativeSequencePresentationId(o.id), o.id, value) ?? value;
  if (rootOccurrence.parent !== undefined)
    fail(
      root,
      'native-sequence-root-parent',
      'The selected Interaction frame must be a visual root.',
    );
  const messageScope = (m: NativeInteractionMessage) =>
    nativeFragments.get(key(m.sendEvent ?? m.receiveEvent!))!.owner;
  const allowed = new Set([
    key(root),
    ...d.lifelines.map((l) => key(l.element)),
    ...d.messages.map((m) => key(m.element)),
    ...d.fragments.map((f) => key(f.element)),
  ]);
  for (const o of visible)
    if (!allowed.has(key(o.element)))
      fail(
        o.element,
        'native-sequence-occurrence-scope',
        'A visible occurrence is outside the selected finite Interaction tree.',
      );
  const parent = (o: UmlBindingProjection, owner: UmlModelIdentity) => {
    const p = pick(owner)!;
    if (o.parent !== undefined && o.parent !== p.id)
      fail(
        o.element,
        'native-sequence-parent',
        'The visual parent must select the actual enclosing native scope/operand.',
      );
    return p;
  };
  for (const l of d.lifelines) {
    const o = pick(l.element, false);
    if (o) parent(o, root);
  }
  for (const m of d.messages) {
    const o = pick(m.element, false);
    if (o) parent(o, messageScope(m));
  }
  for (const f of d.fragments) {
    const o = pick(f.element, false);
    if (o) parent(o, f.owner);
  }
  const displayedLifelines = d.lifelines.filter((l) => byElement.has(key(l.element)));
  let lifelineOrder = view.interactionView?.lifelineOrder;
  if (lifelineOrder) {
    const ids = new Set(lifelineOrder.map(key));
    spend(lifelineOrder.length);
    if (
      ids.size !== displayedLifelines.length ||
      lifelineOrder.length !== displayedLifelines.length ||
      displayedLifelines.some((l) => {
        spend();
        return !ids.has(key(l.element));
      })
    )
      fail(
        root,
        'native-sequence-lifeline-order',
        'The Lifeline display order must be a full permutation of the visible actual Lifelines.',
      );
  } else
    lifelineOrder = [...displayedLifelines]
      .sort((a, b) => {
        spend();
        return key(a.element) < key(b.element) ? -1 : key(a.element) > key(b.element) ? 1 : 0;
      })
      .map((l) => l.element);
  const lifeById = new Map(d.lifelines.map((l) => [key(l.element), l]));
  const lifelines: NativeSequenceViewProjection['lifelines'][number][] = [],
    participants: Participant[] = lifelineOrder.map((id) => {
      const l = lifeById.get(key(id))!,
        o = pick(id)!;
      lifelines.push({
        element: id,
        occurrenceId: o.id,
        presentationId: nativeSequencePresentationId(o.id),
        nativeOwner: root,
        native: l,
      });
      return {
        id: nativeSequencePresentationId(o.id),
        kind: 'participant',
        label: text(
          id,
          profileLabel(id, o, l.name +
            (l.selector ? '[' + l.selector.caption + ']' : '') +
            (l.representedType ? ' : ' + name(l.representedType) : '')),
        ),
      };
    });
  const messages: NativeSequenceMessageBinding[] = [],
    fragments: NativeSequenceViewProjection['fragments'][number][] = [],
    executions: NativeSequenceExecutionBinding[] = [],
    points: NativeSequenceViewProjection['points'][number][] = [],
    needed = new Set<string>(),
    messageAt = new Map<string, NativeInteractionMessage>();
  // A visible Message can bind its native send and receive even when there
  // is no separate occurrence glyph. Use both parts of the qualified ID
  // to keep the point stable across label edits and view placements.
  // UML 2.5.1 §§17.4.3 and 17.12.18 define the roles.
  const pointName = (id: UmlModelIdentity) => nativeSequencePresentationId('point:' + key(id));
  const executionName = (id: UmlModelIdentity) =>
    nativeSequencePresentationId('execution:' + key(id));
  const visibleMessages = d.messages.filter((m) => byElement.has(key(m.element))),
    receiveIds = new Set(
      visibleMessages.filter((m) => m.receiveEvent).map((m) => key(m.receiveEvent!)),
    );
  for (const m of visibleMessages) {
    for (const id of [m.sendEvent, m.receiveEvent])
      if (id) {
        spend();
        if (hidden.has(key(id)))
          fail(
            id,
            'native-sequence-hidden-end',
            'A displayed Message cannot hide one of its known native ends.',
          );
        needed.add(key(id));
      }
    if (m.sender) pick(m.sender);
    if (m.receiver) pick(m.receiver);
    messageAt.set(key(m.sendEvent ?? m.receiveEvent!), m);
  }
  const starts = new Map<string, NativeInteractionFragment[]>(),
    finishes = new Map<string, NativeInteractionFragment[]>();
  for (const f of d.fragments)
    if (f.start && f.finish && byElement.has(key(f.element))) {
      pick(f.covered[0]!);
      for (const boundary of [f.start, f.finish]) {
        spend();
        if (hidden.has(key(boundary)))
          fail(boundary, 'native-sequence-hidden-end',
            'A displayed Execution cannot hide one of its actual native boundaries.');
        needed.add(key(boundary));
      }
      const a = starts.get(key(f.start)) ?? [],
        b = finishes.get(key(f.finish)) ?? [];
      a.push(f);
      b.push(f);
      starts.set(key(f.start), a);
      finishes.set(key(f.finish), b);
      const o = pick(f.element)!;
      executions.push({
        element: f.element,
        occurrenceId: o.id,
        presentationId: executionName(f.element),
        nativeOwner: f.owner,
        scope: f.owner,
        start: f.start,
        finish: f.finish,
        covered: f.covered[0]!,
        executionKey: executionName(f.element),
      });
    }
  const participant = (id: UmlModelIdentity) => nativeSequencePresentationId(pick(id)!.id);
  const appendMessage = (m: NativeInteractionMessage, path: string): Message => {
    const o = pick(m.element)!,
      from = m.sender
        ? participant(m.sender)
        : { kind: 'found' as const, side: 'left' as const },
      to = m.receiver
        ? participant(m.receiver)
        : { kind: 'lost' as const, side: 'right' as const };
    const kinds = {
      synchCall: 'sync',
      asynchCall: 'async',
      asynchSignal: 'async',
      reply: 'reply',
      createMessage: 'create',
      deleteMessage: 'destroy',
    } as const;
    const argumentsCaption = m.arguments.length ? '(' + m.arguments.map(value => value.caption).join(', ') + ')' : '';
    const label = text(m.element, profileLabel(m.element, o, m.name + argumentsCaption));
    messages.push({
      element: m.element,
      occurrenceId: o.id,
      presentationId: nativeSequencePresentationId(o.id),
      eventPath: path,
      nativeOwner: root,
      scope: messageScope(m),
      native: m,
      ...(m.sender ? { sourceOccurrenceId: pick(m.sender)!.id } : {}),
      ...(m.receiver ? { targetOccurrenceId: pick(m.receiver)!.id } : {}),
      ...(m.sendEvent ? { sendPoint: pointName(m.sendEvent) } : {}),
      ...(m.receiveEvent ? { receivePoint: pointName(m.receiveEvent) } : {}),
    });
    return {
      type: 'message',
      id: nativeSequencePresentationId(o.id),
      from,
      to,
      label,
      kind: kinds[m.sort],
      anchor: pointName(m.sendEvent ?? m.receiveEvent!),
      ...(m.sendEvent && m.receiveEvent ? { receiveAt: pointName(m.receiveEvent) } : {}),
    };
  };
  const walk = (scope: UmlModelIdentity, path: string, depth: number): SequenceEvent[] => {
    if (depth > 20)
      fail(
        scope,
        'native-sequence-depth',
        'The projection exceeds20nested scopes.',
        'inconclusive',
      );
    const events: SequenceEvent[] = [];
    for (const id of orderByScope.get(key(scope))!.displayFragmentOrder) {
      spend();
      const f = nativeFragments.get(key(id))!,
        o = pick(id, false),
        m = messageAt.get(key(id));
      if (f.operator) {
        if (!o) continue;
        const operands = f.operands!.map((operand, index) => {
          const op = nativeFragments.get(key(operand))!,
            oo = pick(operand)!;
          parent(oo, id);
          const p = path + '.' + events.length + '.operands.' + index;
          fragments.push({
            element: operand,
            occurrenceId: oo.id,
            presentationId: nativeSequencePresentationId(oo.id),
            eventPath: p,
            nativeOwner: id,
            scope: operand,
            native: op,
          });
          return {
            ...(op.guard
              ? { guard: text(op.guard.constraint, op.guard.specification.caption) }
              : {}),
            events: walk(operand, p + '.events', depth + 1),
          };
        });
        const p = path + '.' + events.length;
        fragments.push({
          element: id,
          occurrenceId: o.id,
          presentationId: nativeSequencePresentationId(o.id),
          eventPath: p,
          nativeOwner: f.owner,
          scope: f.owner,
          native: f,
        });
        events.push({ type: 'fragment', operator: f.operator, label: name(id), operands });
        continue;
      }
      // UML 2.5.1 §17.7.4 shows an InteractionUse as a passive ref frame.
      if (f.refersTo) {
        if (!o) continue;
        const p = path + '.' + events.length;
        fragments.push({
          element: id,
          occurrenceId: o.id,
          presentationId: nativeSequencePresentationId(o.id),
          eventPath: p,
          nativeOwner: f.owner,
          scope: f.owner,
          native: f,
        });
        events.push({
          type: 'reference',
          over: f.covered.length ? f.covered.map(participant) : participants.map((p) => p.id),
          label: text(
            id,
            name(id) +
              ' : ' +
              name(f.refersTo) +
              (f.arguments?.length
                ? '(' + f.arguments.map((v) => v.caption).join(', ') + ')'
                : ''),
          ),
        });
        continue;
      }
      if (f.start && f.finish) {
        if (o)
          fragments.push({
            element: id,
            occurrenceId: o.id,
            presentationId: executionName(id),
            nativeOwner: f.owner,
            scope: f.owner,
            native: f,
          });
        continue;
      }
      if (!needed.has(key(id)) && !o) continue;
      const p = path + '.' + events.length;
      if (m) events.push(appendMessage(m, p));
      else events.push({ type: 'space', height: 0, point: pointName(id) });
      points.push({
        element: id,
        ...(o ? { occurrenceId: o.id } : {}),
        presentationId: pointName(id),
        eventPath: p,
        nativeOwner: f.owner,
        scope: f.owner,
        role:
          m?.sendEvent && key(m.sendEvent) === key(id)
            ? 'send'
            : receiveIds.has(key(id))
              ? 'receive'
              : 'execution-boundary',
      });
      // Explicit finish and start roles preserve overlapping or zero-length
      // ExecutionSpecifications. See UML 2.5.1 §§17.5.3 and 17.12.8.
      const begin = starts.get(key(id)) ?? [];
      const end = finishes.get(key(id)) ?? [];
      for (const e of end)
        if (key(e.start!) !== key(e.finish!))
          events.push({
            type: 'deactivate',
            participant: participant(e.covered[0]!),
            execution: executionName(e.element),
          });
      for (const e of begin) {
        events.push({
          type: 'activate',
          participant: participant(e.covered[0]!),
          execution: executionName(e.element),
        });
        if (key(e.start!) === key(e.finish!))
          events.push({
            type: 'deactivate',
            participant: participant(e.covered[0]!),
            execution: executionName(e.element),
          });
      }
      if (f.metaclass === 'DestructionOccurrenceSpecification' && !receiveIds.has(key(id)))
        events.push({ type: 'destroy', participant: participant(f.covered[0]!) });
    }
    return events;
  };
  const events = walk(root, 'events', 0);
  spend(points.length);
  const emittedPoints = new Set(points.map((p) => key(p.element)));
  for (const execution of executions) {
    spend();
    if (!emittedPoints.has(key(execution.start)) || !emittedPoints.has(key(execution.finish)))
      fail(execution.element, 'native-sequence-execution-boundary',
        'A displayed Execution requires both actual boundary points in a visible traversed scope.');
  }
  const parsed = SequenceSchema.safeParse({
    type: 'sequence',
    umlVersion: '2.5.1',
    textFormat: 'plain',
    title: view.title === undefined ? name(root) : text(root, view.title),
    mainframe: {
      label: profiles ? text(root, profileLabel(root, rootOccurrence, name(root) || ' ')) : name(root) || ' ',
    },
    participants,
    events,
    executionOrder: 'display',
    lifetimePolicy: 'display',
    ...(options.theme ? { theme: options.theme } : {}),
    ...(options.seed === undefined ? {} : { seed: options.seed }),
  });
  if (!parsed.success)
    fail(
      root,
      'native-sequence-presentation-shape',
      parsed.error.issues.map((i) => i.message).join('; '),
      'malformed-transport',
    );
  return immutableData({
    workspace: d.workspace,
    viewId,
    interaction: root,
    diagram: parsed.data!,
    interactionBinding: {
      element: root,
      occurrenceId: rootOccurrence.id,
      presentationId: nativeSequencePresentationId(rootOccurrence.id),
      nativeOwner: bound.ownership().ownerOf(root),
    },
    lifelines,
    messages,
    fragments,
    executions,
    points,
    orders,
    nativeOrderFacts: d.orderFacts,
    work: { maxInteractionSteps: max, usedInteractionSteps: work.used },
    ...(profiles ? { profileApplications: profiles.bindings } : {}),
    capabilities: {
      staticSequenceProjection: true,
      authoredLinearizationIsNativeOrder: false,
      calledInteractionExpansion: false,
      traceExecution: false,
      fullMessageValidation: false,
      fullInteractionValidation: false,
      fullModelValidation: false,
    },
  });
}
