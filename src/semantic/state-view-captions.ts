import { NativeValueSpecificationIndex, type NativeValueQueryName } from './value-specifications.js';
import type { UmlModelIdentity } from './ownership.js';
import { NativeStateViewContext, stateIdentityKey as key } from './state-view-context.js';

export interface NativeStateBehaviorCaption {
  readonly owner: UmlModelIdentity;
  readonly role: 'entry' | 'exit' | 'doActivity' | 'effect';
  readonly behavior: UmlModelIdentity;
  readonly body: readonly string[];
  readonly languages: readonly string[];
  readonly caption: string;
}
export interface NativeStateTriggerCaption {
  readonly trigger: UmlModelIdentity;
  readonly event: UmlModelIdentity;
  readonly name: string;
  readonly eventName: string;
  readonly caption: string;
}
export interface NativeStateGuardCaption {
  readonly constraint: UmlModelIdentity;
  readonly specification: UmlModelIdentity;
  readonly metaclass: string;
  readonly caption: string;
  readonly body?: readonly string[];
  readonly languages?: readonly string[];
}
export interface NativeStateTransitionCaption {
  readonly name?: string;
  readonly triggers: readonly NativeStateTriggerCaption[];
  readonly guard?: NativeStateGuardCaption;
  readonly effect?: NativeStateBehaviorCaption;
  readonly text: string;
}

/** Identity-bound passive captions;no event dispatch or opaque-language interpreter. */
/** Render actual trigger, guard and effect facts as passive text per UML 2.5.1 §14.2.4.8. */
export class NativeStateCaptions {
  #values?: NativeValueSpecificationIndex;
  constructor(readonly c: NativeStateViewContext) {}
  strings(id: UmlModelIdentity, field: string) {
    const values = this.c.node(id).properties[field] ?? [];
    return values.map((value) => {
      if (typeof value !== 'string')
        this.c.fail(
          id,
          field,
          'native-state-caption-type',
          'Passive body/language fields require actual strings.',
        );
      return this.c.text(id, field, value as string);
    });
  }
  behavior(
    owner: UmlModelIdentity,
    role: NativeStateBehaviorCaption['role'],
  ): NativeStateBehaviorCaption | undefined {
    const c = this.c,
      id = c.one(owner, role);
    if (!id) return;
    if (c.node(id).metaclass !== 'OpaqueBehavior')
      c.fail(
        id,
        'body',
        'native-state-behavior-unsupported',
        'Only passive OpaqueBehavior body/name captions are supported. Other native behavior records remain preserved.',
        'unsupported-capability',
      );
    if (key(c.owner(id) ?? { resource: '', ref: '' }) !== key(owner))
      c.fail(
        id,
        'owner',
        'native-state-behavior-owner',
        'The behavior must have its actual State/Transition role owner.',
      );
    const body = this.strings(id, 'body'),
      languages = this.strings(id, 'language'),
      caption = c.text(id, 'body', body.length ? body.join('\n') : c.name(id));
    return { owner, role, behavior: id, body, languages, caption };
  }
  guard(owner: UmlModelIdentity): NativeStateGuardCaption | undefined {
    const c = this.c,
      constraint = c.one(owner, 'guard');
    if (!constraint) return;
    if (
      c.node(constraint).metaclass !== 'Constraint' ||
      key(c.owner(constraint) ?? { resource: '', ref: '' }) !== key(owner)
    )
      c.fail(
        constraint,
        'owner',
        'native-state-guard-owner',
        'A Transition guard must be its actual owned Constraint.',
      );
    const specification = c.one(constraint, 'specification', true)!,
      n = c.node(specification);
    if (key(c.owner(specification) ?? { resource: '', ref: '' }) !== key(constraint))
      c.fail(
        specification,
        'owner',
        'native-state-guard-owner',
        'The guard specification must belong to its Constraint.',
      );
    if (n.metaclass === 'OpaqueExpression') {
      const body = this.strings(specification, 'body'),
        languages = this.strings(specification, 'language');
      return {
        constraint,
        specification,
        metaclass: n.metaclass,
        body,
        languages,
        caption: c.text(specification, 'body', body.length ? body.join('\n') : c.name(specification)),
      };
    }
    this.#values ??= new NativeValueSpecificationIndex(c.bound.document.model, {
      maxSteps: c.maxSteps,
      consumeWork: () => c.spend(),
    });
    if (n.metaclass === 'LiteralNull')
      return {
        constraint,
        specification,
        metaclass: n.metaclass,
        caption: this.#values.isNull(specification)
          ? 'null'
          : c.fail(
              specification,
              '',
              'native-state-guard-unavailable',
              'LiteralNull denotation could not be established.',
              'inconclusive',
            ),
      };
    const query = (
      {
        LiteralBoolean: 'booleanValue',
        LiteralInteger: 'integerValue',
        LiteralReal: 'realValue',
        LiteralString: 'stringValue',
        LiteralUnlimitedNatural: 'unlimitedValue',
      } as Record<string, NativeValueQueryName>
    )[n.metaclass];
    if (!query)
      c.fail(
        specification,
        '',
        'native-state-guard-unsupported',
        'Only native literal/OpaqueExpression guard captions are supported;the expression is never evaluated.',
        'unsupported-capability',
      );
    const value = this.#values.query(specification, query!).value;
    if (value.kind === 'null')
      c.fail(
        specification,
        'value',
        'native-state-guard-unavailable',
        'The selected literal has no established denotation to caption.',
        'inconclusive',
      );
    return {
      constraint,
      specification,
      metaclass: n.metaclass,
      caption: c.text(specification, 'value', String('value' in value ? value.value : '*')),
    };
  }
  transition(id: UmlModelIdentity): NativeStateTransitionCaption {
    const c = this.c,
      n = c.node(id),
      name =
        typeof n.properties.name?.[0] === 'string' ? c.text(id, 'name', n.properties.name[0]) : undefined,
      triggerIds = [...c.refs(id, 'trigger')].sort((a, b) => {
        c.spend();
        return key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0;
      }),
      triggers = triggerIds.map((trigger) => {
        if (
          c.node(trigger).metaclass !== 'Trigger' ||
          key(c.owner(trigger) ?? { resource: '', ref: '' }) !== key(id)
        )
          c.fail(
            trigger,
            'owner',
            'native-state-trigger-owner',
            'A Trigger must belong to its actual Transition.',
          );
        const event = c.one(trigger, 'event', true)!;
        if (!c.catalog.isSubtypeOf(c.node(event).metaclass, 'Event'))
          c.fail(event, '', 'native-state-trigger-event', 'A Trigger must reference an actual native Event.');
        const name = c.name(trigger),
          eventName = c.name(event),
          caption = c.text(trigger, 'name', name === eventName ? name : name + '(' + eventName + ')');
        return { trigger, event, name, eventName, caption };
      }),
      guard = this.guard(id),
      effect = this.behavior(id, 'effect'),
      text = c.text(
        id,
        'caption',
        [
          triggers.map((t) => t.caption).join(', '),
          name,
          guard ? '[' + guard.caption + ']' : undefined,
          effect ? '/ ' + effect.caption : undefined,
        ]
          .filter((x) => x !== undefined && x !== '')
          .join(' '),
      );
    return {
      ...(name === undefined ? {} : { name }),
      triggers,
      ...(guard ? { guard } : {}),
      ...(effect ? { effect } : {}),
      text,
    };
  }
}
