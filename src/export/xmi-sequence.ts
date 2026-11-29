import type { SequenceDiagram, SequenceEvent } from '../model.js';
import { richPlainText } from '../rich-text.js';
import { messageLifecycle } from '../sequence-messages.js';
import type { XmiContext } from './xmi-context.js';
import { planSequenceXmi, type SequenceXmiEvent } from './xmi-sequence-plan.js';
import {
  xmiIdentity, sequenceXmiUmlNamespace, sequenceXmiNamespace, legacyXmiUmlNamespace,
  inkstickXmiNamespace, type SequenceXmiResult,
} from './xmi-types.js';

function eventData(event: SequenceEvent): unknown {
  if (event.type === 'note') return { type: event.type, over: event.over, label: event.label };
  const data: Record<string, unknown> = { ...event };
  for (const key of ['notation', 'slant', 'height']) delete data[key];
  if (event.type === 'group') data.events = event.events.map(eventData);
  if (event.type === 'fragment') data.operands = event.operands.map(operand => ({
    guard: operand.guard, events: operand.events.map(eventData),
  }));
  return data;
}

type Carrier = Omit<SequenceXmiResult, 'xml' | 'diagnostics' | 'format' | 'mimeType' | 'dialect'>;
type Plan = ReturnType<typeof planSequenceXmi>;
const participant = (id: string) => xmiIdentity('participant', id);
const eventId = (path: string) => xmiIdentity('event', path);
const occurrence = (path: string, role: string) => xmiIdentity('occurrence', path + ':' + role);

function noteBody(context: XmiContext<SequenceDiagram>, label: string): string {
  return context.plain(context.model.textFormat === 'creole' ? richPlainText(label) : label);
}

export function serializeSequenceXmi(context: XmiContext<SequenceDiagram>): Carrier {
  const { model, dialect, diagnose } = context;
  const legacy = dialect === 'argo';
  const plan = planSequenceXmi(model);
  const lifetimeView = model.lifetimePolicy === 'display';
  if (lifetimeView) diagnose('xmi-lifetime-view', 'lifetimePolicy',
    'Displayed creation/destruction markers remain passive; message carriers assert no create/delete lifetime semantics.',
    'The policy and original events remain annotated. Omit lifetimePolicy and validate separate instance identities for typed lifetime interchange.');
  diagnose('xmi-sequence-projection', 'umlVersion',
    `The ${dialect} dialect projects sequence notation into ${legacy ? 'a UML 1.4 Collaboration (XMI 1.2)' : 'a UML 2.4.1 Interaction (XMI 2.1)'} carrier; the source remains UML ${model.umlVersion}.`,
    'Opaque guards, participant classifiers, signatures and behavior are not resolved or executed; source profiles are never migrated.');
  for (const { event, path } of plan.events) {
    if (event.type === 'reference') diagnose('xmi-interaction-reference', path,
      'This displayed reference has no canonical target Interaction identity; it remains passive data.',
      'Declare a future resolved Interaction reference to emit typed InteractionUse; prose does not create an invented target.');
    if (event.type !== 'message') continue;
    if (event.receiveAt !== undefined) diagnose('xmi-receive-point-view', path + '.receiveAt',
      'Named receiving rows are retained as passive authoring data;this drawing carrier does not interchange their native occurrence order.',
      'Export the canonical native Interaction model for source-bound MessageEnd/fragment order. Drawing points do not create native occurrences.');
    for (const end of ['from', 'to'] as const) {
      const value = event[end];
      if (typeof value !== 'string' && value.kind === 'boundary') diagnose('xmi-boundary-projection', path + '.' + end,
        'A boundary view end has no canonical Gate identity; this carrier retains only the known occurrence.',
        'The original boundary kind is annotated. Missing carrier ends do not establish named or matched UML gates.');
    }
  }
  const snapshot = {
    version: model.version, umlVersion: model.umlVersion,
    ...(lifetimeView && { lifetimePolicy: model.lifetimePolicy }),
    participants: model.participants, events: model.events.map(eventData),
  };
  const counts = legacy ? emitCollaboration(context, plan, snapshot) : emitInteraction(context, plan, snapshot);
  const serialization = legacy
    ? { xmiVersion: '1.2' as const, umlVersion: '1.4' as const }
    : { xmiVersion: '2.1' as const, umlVersion: '2.4.1' as const };
  return { family: 'sequence', model, serialization, participantCount: model.participants.length, ...counts };
}

/** UML 1.4 §§2.10.2.3–2.10.2.4, 2.10.2.6 and 2.10.2.8.
 * A Collaboration message uses ClassifierRole references. Flattened
 * fragments retain passive source data and drop predecessor assertions. */
function emitCollaboration(context: XmiContext<SequenceDiagram>, plan: Plan, snapshot: unknown) {
  const { model, options, source, diagnose, attrs, emit, plain } = context;
  const tag = (depth: number, value: unknown, path: string) => {
    emit(depth, '<UML:ModelElement.taggedValue>');
    emit(depth + 1, '<UML:TaggedValue' + attrs({ tag: 'inkstick', value: JSON.stringify(value) }, path) + '/>');
    emit(depth, '</UML:ModelElement.taggedValue>');
  };
  const reference = (depth: number, role: string, kind: string, id: string, path: string) => {
    emit(depth, '<UML:' + role + '>');
    emit(depth + 1, '<UML:' + kind + attrs({ 'xmi.idref': id }, path) + '/>');
    emit(depth, '</UML:' + role + '>');
  };
  if (plan.events.some(ref => ['fragment', 'activate', 'deactivate', 'destroy'].includes(ref.event.type)))
    diagnose('xmi-sequence-legacy-structure', 'events',
      'Legacy Collaboration carriers flatten fragments and retain executions/destruction as passive authoring data.',
      'Choose standard, star or script for typed modern fragments, explicit execution pairs and destruction occurrences.');

  emit(0, '<?xml version="1.0" encoding="UTF-8"?>');
  emit(0, '<XMI' + attrs({ 'xmlns:UML': legacyXmiUmlNamespace, 'xmlns:ink': inkstickXmiNamespace, 'xmi.version': '1.2' }, '$') + '>');
  emit(1, '<XMI.header>');
  emit(2, '<XMI.metamodel xmi.name="UML" xmi.version="1.4"/>');
  emit(1, '</XMI.header>');
  emit(1, '<XMI.content>');
  emit(2, '<UML:Model' + attrs({ 'xmi.id': 'inkstick_model', name: plain(model.title || 'Inkstick') }, '$') + '>');
  tag(3, snapshot, '$');
  emit(3, '<UML:Namespace.ownedElement>');
  for (const [index, row] of model.participants.entries()) {
    const kind = row.kind === 'actor' ? 'Actor' : 'Class';
    const path = 'participants.' + index;
    emit(4, '<UML:' + kind + attrs({ 'xmi.id': xmiIdentity('base', row.id), name: plain(row.label ?? row.id) }, path) + '>');
    tag(5, row, path);
    emit(4, '</UML:' + kind + '>');
  }
  emit(4, '<UML:Collaboration xmi.id="inkstick_collaboration">');
  emit(5, '<UML:Namespace.ownedElement>');
  for (const [index, row] of model.participants.entries()) {
    const path = 'participants.' + index;
    emit(6, '<UML:ClassifierRole' + attrs({ 'xmi.id': participant(row.id), name: plain(row.label ?? row.id) }, path) + '>');
    reference(7, 'ClassifierRole.base', row.kind === 'actor' ? 'Actor' : 'Class', xmiIdentity('base', row.id), path);
    tag(7, row, path);
    emit(6, '</UML:ClassifierRole>');
  }
  for (const { event, path } of plan.messages) {
    emit(6, '<UML:SendAction' + attrs({ 'xmi.id': xmiIdentity('action', path), isAsynchronous: String(event.kind === 'async') }, path) + '>');
    emit(7, '<UML:Action.script>');
    emit(8, '<UML:ActionExpression' + attrs({ 'xmi.id': xmiIdentity('expression', path), body: plain(event.label) }, path) + '/>');
    emit(7, '</UML:Action.script>');
    tag(7, eventData(event), path);
    emit(6, '</UML:SendAction>');
  }
  for (const { event, path } of plan.events) {
    if (event.type !== 'note') continue;
    emit(6, '<UML:Comment' + attrs({ 'xmi.id': eventId(path), body: noteBody(context, event.label) }, path) + '>');
    tag(7, eventData(event), path);
    emit(6, '</UML:Comment>');
  }
  emit(5, '</UML:Namespace.ownedElement>');
  emit(5, '<UML:Collaboration.interaction>');
  emit(6, '<UML:Interaction xmi.id="inkstick_interaction">');
  emit(7, '<UML:Interaction.message>');
  const preceding = new Map<string, string>();
  const ordered = plan.events.every(ref => ref.event.type !== 'fragment');
  for (const { event, path } of plan.messages) {
    const id = eventId(path);
    emit(8, '<UML:Message' + attrs({ 'xmi.id': id, name: plain(event.label) }, path) + '>');
    if (typeof event.from === 'string') reference(9, 'Message.sender', 'ClassifierRole', participant(event.from), path);
    if (typeof event.to === 'string') reference(9, 'Message.receiver', 'ClassifierRole', participant(event.to), path);
    reference(9, 'Message.action', 'SendAction', xmiIdentity('action', path), path);
    if (ordered) {
      const known = [event.from, event.to].filter((row): row is string => typeof row === 'string');
      const predecessors = new Set(known.map(row => preceding.get(row)));
      for (const previous of predecessors) if (previous) reference(9, 'Message.predecessor', 'Message', previous, path);
      for (const id of known) preceding.set(id, eventId(path));
    }
    tag(9, eventData(event), path);
    emit(8, '</UML:Message>');
  }
  emit(7, '</UML:Interaction.message>');
  emit(6, '</UML:Interaction>');
  emit(5, '</UML:Collaboration.interaction>');
  emit(4, '</UML:Collaboration>');
  emit(3, '</UML:Namespace.ownedElement>');
  emit(2, '</UML:Model>');
  emit(1, '</XMI.content>');
  if (options.metadata) {
    emit(1, '<XMI.extensions xmi.extender="Inkstick">');
    emit(2, '<ink:metadata' + attrs({ model: JSON.stringify(model), source }, '$') + '/>');
    emit(1, '</XMI.extensions>');
  }
  emit(0, '</XMI>');
  return { messageCount: plan.messages.length, occurrenceCount: 0, fragmentCount: 0, executionCount: 0 };
}

function covered(body: SequenceEvent[]): string[] {
  const result = new Set<string>();
  for (const event of body) {
    if (event.type === 'message') {
      if (typeof event.from === 'string') result.add(event.from);
      if (typeof event.to === 'string') result.add(event.to);
    } else if (event.type === 'activate' || event.type === 'deactivate' || event.type === 'destroy') {
      result.add(event.participant);
    } else if (event.type === 'group') {
      for (const id of covered(event.events)) result.add(id);
    } else if (event.type === 'fragment') {
      for (const operand of event.operands) for (const id of covered(operand.events)) result.add(id);
    }
  }
  return [...result];
}

/** UML 2.4.1 §§14.3.17–14.3.21 define known Lifeline/Message occurrence
 * roles. XML element and attribute conventions follow XMI 2.1 §§4.5.3 and 6.4.
 * Missing ends yield no occurrence or Gate, and captions stay opaque. */
function emitInteraction(context: XmiContext<SequenceDiagram>, plan: Plan, snapshot: unknown) {
  const { model, options, source, writer, diagnose, attrs, emit, plain } = context;
  const lifetimeView = model.lifetimePolicy === 'display';
  const usable = plan.executions.filter(entry => {
    if (lifetimeView && entry.finish?.event.type === 'destroy') {
      diagnose('xmi-lifetime-execution-view', entry.start.path,
        'This execution ends at a passive destruction mark; its span remains authoring data.',
        'Use an explicit deactivate for a typed execution finish.');
      return false;
    }
    if (entry.viewOnly) {
      diagnose('xmi-execution-view-only', entry.start.path,
        'This execution touches a view-only region and remains passive authoring data.',
        'Use a semantic single-operand fragment and a same-scope explicit execution pair for typed UML interchange.');
      return false;
    }
    if (entry.ambiguous || !entry.finish) {
      diagnose('xmi-execution-scope', entry.start.path, entry.ambiguous
        ? 'This execution closes in a conditional child scope; its complete span remains passive data.'
        : 'This execution has no explicit ending occurrence; its span remains passive data.',
      'Use a same-scope explicit deactivate/destruction for a typed pair. Export never invents a semantic end at a rendered diagram bottom.');
      return false;
    }
    return true;
  });
  const starts = new Map(usable.map(entry => [entry.start.path, entry]));
  const finishes = new Map(usable.filter(entry => entry.finish!.event.type === 'deactivate')
    .map(entry => [entry.finish!.path, entry]));
  const finishId = (ref: SequenceXmiEvent) =>
    occurrence(ref.path, ref.event.type === 'message' ? 'receive' : ref.event.type === 'destroy' ? 'destroy' : 'finish');

  let occurrenceCount = 0, fragmentCount = 0, executionCount = 0;
  const typed = (name: string, type: string, values: Record<string, string | undefined>, path: string, depth = 2, open = false) =>
    emit(depth, '<' + name + attrs({ 'xmi:type': 'uml:' + type, ...values }, path) + (open ? '>' : '/>'));
  const occur = (depth: number, path: string, role: string, type: string, values: Record<string, string | undefined>) => {
    typed('fragment', type, { 'xmi:id': occurrence(path, role), ...values }, path, depth);
    occurrenceCount++;
  };

  const walk = (body: SequenceEvent[], path: string, depth: number) => {
    for (const [index, event] of body.entries()) {
      const at = path + '.' + index;
      if (event.type === 'group') {
        // Grouping controls the visible frame only. UML 2.5.1 §17.6.4.3
        // gives CombinedFragment an operator and InteractionOperands.
        // Project this ordered body into its existing Interaction scope.
        // https://www.omg.org/spec/UML/2.5.1/PDF
        walk(event.events, at + '.events', depth);
      } else if (event.type === 'fragment') {
        if (event.viewOnly) {
          diagnose('xmi-fragment-view-only', at + '.viewOnly',
            'This frame, its displayed regions and their contents remain passive; no UML CombinedFragment, InteractionOperand, guard or child trace is asserted.',
            'The complete view is retained in the canonical event annotation and returned model. Use a semantic single-operand fragment for typed UML interchange.');
          continue;
        }
        const filtered = event.operator === 'ignore' || event.operator === 'consider';
        if (filtered) diagnose('xmi-fragment-signatures', at,
          'This filtering fragment has no resolved Operation/Signal identity list; its opaque authoring data remains annotated.',
          'Typed filtering signatures need an explicit semantic repository; labels do not create NamedElement references.');
        typed('fragment', filtered ? 'ConsiderIgnoreFragment' : 'CombinedFragment', {
          'xmi:id': eventId(at), interactionOperator: event.operator,
          covered: covered(event.operands.flatMap(operand => operand.events)).map(participant).join(' ') || undefined,
          'ink:data': JSON.stringify(eventData(event)),
        }, at, depth, true);
        fragmentCount++;
        for (const [index, operand] of event.operands.entries()) {
          const scope = at + '.operands.' + index;
          typed('operand', 'InteractionOperand', { 'xmi:id': xmiIdentity('operand', scope) }, scope, depth + 1, true);
          if (operand.guard !== undefined) {
            const guard = scope + '.guard';
            typed('guard', 'InteractionConstraint', { 'xmi:id': xmiIdentity('guard', scope) }, guard, depth + 2, true);
            typed('specification', 'OpaqueExpression', { 'xmi:id': xmiIdentity('expression', scope) }, guard, depth + 3, true);
            emit(depth + 4, '<body>' + writer.escape(operand.guard, guard) + '</body>');
            emit(depth + 3, '</specification>');
            emit(depth + 2, '</guard>');
          }
          walk(operand.events, scope + '.events', depth + 2);
          emit(depth + 1, '</operand>');
        }
        emit(depth, '</fragment>');
      } else if (event.type === 'note') {
        // UML 2.4.1 Infrastructure §9.5.1 carries the note as a Comment
        // owned by this Interaction or operand and bound to its Lifelines.
        // Message occurrences retain their authored order.
        // https://www.omg.org/spec/UML/2.4.1/Infrastructure/PDF
        typed('ownedComment', 'Comment', {
          'xmi:id': eventId(at), body: noteBody(context, event.label),
          annotatedElement: event.over.map(participant).join(' '),
          'ink:data': JSON.stringify(eventData(event)),
        }, at, depth);
      } else if (event.type === 'message') {
        if (typeof event.from === 'string') occur(depth, at, 'send', 'MessageOccurrenceSpecification',
          { covered: participant(event.from), message: eventId(at) });
        if (typeof event.to === 'string') occur(depth, at, 'receive',
          !lifetimeView && messageLifecycle(event) === 'destroy' ? 'DestructionOccurrenceSpecification' : 'MessageOccurrenceSpecification',
          { covered: participant(event.to), message: eventId(at) });
      } else if (event.type === 'destroy' && !lifetimeView) {
        occur(depth, at, 'destroy', 'DestructionOccurrenceSpecification', { covered: participant(event.participant) });
      } else if (event.type === 'activate') {
        const entry = starts.get(at);
        if (!entry) continue;
        occur(depth, at, 'start', 'ExecutionOccurrenceSpecification', { covered: participant(event.participant), execution: entry.id });
        typed('fragment', 'BehaviorExecutionSpecification', {
          'xmi:id': entry.id, covered: participant(event.participant), start: occurrence(at, 'start'), finish: finishId(entry.finish!),
        }, at, depth);
        executionCount++;
      } else if (event.type === 'deactivate') {
        const entry = finishes.get(at);
        if (entry) occur(depth, at, 'finish', 'ExecutionOccurrenceSpecification',
          { covered: participant(event.participant), execution: entry.id });
      }
    }
  };

  emit(0, '<?xml version="1.0" encoding="UTF-8"?>');
  emit(0, '<uml:Model' + attrs({
    'xmlns:uml': sequenceXmiUmlNamespace, 'xmlns:xmi': sequenceXmiNamespace, 'xmlns:ink': inkstickXmiNamespace,
    'xmi:version': '2.1', 'xmi:id': 'inkstick_model', name: plain(model.title || 'Inkstick'),
  }, '$') + '>');
  typed('packagedElement', 'Interaction', { 'xmi:id': 'inkstick_interaction', name: plain(model.title || 'Inkstick') }, '$', 1, true);
  for (const [index, row] of model.participants.entries()) {
    typed('lifeline', 'Lifeline', {
      'xmi:id': participant(row.id), name: plain(row.label ?? row.id), 'ink:data': JSON.stringify(row),
    }, 'participants.' + index);
  }
  walk(model.events, 'events', 2);
  const messages = plan.messages.filter(row => !row.viewOnly);
  for (const { event, path } of messages) {
    const change = lifetimeView ? undefined : messageLifecycle(event);
    const sort = change === 'create' ? 'createMessage' : change === 'destroy' ? 'deleteMessage'
      : event.kind === 'reply' ? 'reply' : event.kind === 'async' ? 'asynchCall' : 'synchCall';
    if (event.kind === 'async' && !change) diagnose('xmi-async-carrier', path + '.kind',
      'Generic asynchronous notation uses an asynchCall carrier without a resolved Operation or Signal signature.',
      'The original async kind is retained. A future typed signature model distinguishes asynchronous calls from signals.');
    typed('message', 'Message', {
      'xmi:id': eventId(path), name: plain(event.label), messageSort: sort,
      sendEvent: typeof event.from === 'string' ? occurrence(path, 'send') : undefined,
      receiveEvent: typeof event.to === 'string' ? occurrence(path, 'receive') : undefined,
      'ink:data': JSON.stringify(eventData(event)),
    }, path);
  }
  emit(1, '</packagedElement>');
  emit(1, '<xmi:Extension extender="Inkstick">');
  emit(2, '<ink:annotations' + attrs({ model: JSON.stringify(snapshot) }, '$') + '/>');
  if (options.metadata) emit(2, '<ink:metadata' + attrs({ model: JSON.stringify(model), source }, '$') + '/>');
  emit(1, '</xmi:Extension>');
  emit(0, '</uml:Model>');
  return { messageCount: messages.length, occurrenceCount, fragmentCount, executionCount };
}
