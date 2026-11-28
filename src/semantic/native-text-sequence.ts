import { createHash } from 'node:crypto';
import { NativeTextContext, type NativeTextToken } from './native-text-context.js';
import type {
  NativeAuthoringDeclaration,
  NativeAuthoringInteraction,
  NativeAuthoringInteractionFragment,
  NativeAuthoringView,
} from './native-authoring-types.js';
export const nativeTextSequenceInteractionAlias = 'Interaction';
export const nativeTextSequenceFragmentNestingLimit = 32;
type CombinedFragment = Extract<NativeAuthoringInteractionFragment, { kind: 'combined-fragment' }>;
const operators = new Set(['alt', 'opt', 'loop', 'par']);
const excluded = new Set([
  'activate',
  'deactivate',
  'destroy',
  'create',
  'actor',
  'boundary',
  'control',
  'database',
  'note',
  'ref',
  'break',
  'critical',
  'group',
  'box',
  'return',
  'autonumber',
  '!',
]);
/**
 * Participant and group spellings follow PlantUML's public Sequence guide.
 * This compiler assigns native MessageEnds and scoped fragment order
 * under UML 2.5.1 §§17.2.3.2–3 and 17.12.18.
 * https://plantuml.com/sequence-diagram
 */
export function parseNativeSequenceText(p: NativeTextContext, viewId: string, name?: string) {
  const root = nativeTextSequenceInteractionAlias,
    lifelines: NativeAuthoringInteraction['lifelines'][number][] = [],
    messages: NativeAuthoringInteraction['messages'][number][] = [];
  let messageOrdinal = 0,
    fragmentOrdinal = 0;
  function tail(start: NativeTextToken) {
    const tokens: NativeTextToken[] = [];
    while (
      p.token.kind !== 'newline' &&
      p.token.kind !== 'eof' &&
      !p.is(';') &&
      !p.is('@enduml')
    )
      tokens.push(p.take());
    let alias: string | undefined;
    if (
      tokens.length >= 2 &&
      tokens[tokens.length - 2]!.kind === 'word' &&
      tokens[tokens.length - 2]!.value === 'as' &&
      tokens[tokens.length - 1]!.kind === 'word'
    ) {
      alias = tokens.pop()!.value;
      tokens.pop();
    }
    const last = tokens[tokens.length - 1],
      value =
        tokens.length === 1 && tokens[0]!.kind === 'string'
          ? tokens[0]!.value
          : tokens.length
            ? p.text.slice(tokens[0]!.offset, last!.end).trim()
            : '';
    return {
      alias,
      value,
      hasValue: tokens.length > 0,
      source: p.source(start, last?.end ?? start.end),
    };
  }
  function scopeBody(scope: string[], depth: number): {
    fragments: NativeAuthoringInteractionFragment[];
    covered: Set<string>;
  } {
    if (depth > nativeTextSequenceFragmentNestingLimit)
      p.fail(
        p.token,
        'inconclusive',
        'native-text-fragment-depth',
        'Sequence fragment nesting exceeds the parser limit of32;flatten the source. Native passive-data admission may impose an earlier limit.',
      );
    const fragments: NativeAuthoringInteractionFragment[] = [],
      covered = new Set<string>();
    p.separators();
    while (p.token.kind !== 'eof' && !p.is('@enduml') && !p.is('else') && !p.is('end')) {
      const start = p.token;
      if (p.accept('participant')) {
        if (depth)
          p.fail(
            start,
            'unsupported-capability',
            'native-text-participant-scope',
            'Declare participants at the top level.',
          );
        const label = p.label();
        p.expect('as');
        const alias = p.identifier().value;
        p.endStatement();
        lifelines.push({ alias, name: label, source: p.source(start) });
      } else if (start.kind === 'word' && operators.has(start.value)) {
        const operator = p.take().value as CombinedFragment['operator'],
          line = tail(start),
          ordinal = ++fragmentOrdinal,
          alias = line.alias ?? 'fragment_' + ordinal,
          fragmentScope = [...scope, alias],
          operands: CombinedFragment['operands'][number][] = [],
          all = new Set<string>();
        let branch = line,
          branchStart = start;
        for (let i = 1; ; i++) {
          if (operator !== 'par' && !branch.hasValue)
            p.fail(
              branchStart,
              'malformed-transport',
              'native-text-guard',
              'Supply the passive guard required by this fragment/operand.',
            );
          const operandAlias = 'operand_' + i,
            body = scopeBody([...fragmentScope, operandAlias], depth + 1);
          for (const life of body.covered) all.add(life);
          operands.push({
            alias: operandAlias,
            covered: [...body.covered].sort(),
            fragments: body.fragments,
            ...(branch.hasValue
              ? {
                  guard: {
                    alias: 'condition',
                    source: branch.source,
                    specification: {
                      alias: 'expression',
                      source: branch.source,
                      value: { kind: 'Opaque', body: [branch.value], source: branch.source },
                    },
                  },
                }
              : {}),
            source: p.source(branchStart),
          });
          if (!p.is('else')) break;
          if (operator !== 'alt' && operator !== 'par')
            p.fail(
              p.token,
              'malformed-transport',
              'native-text-operand',
              'Only alt/par accept else operands.',
            );
          branchStart = p.take();
          branch = tail(branchStart);
          if (branch.alias)
            p.fail(
              branchStart,
              'unsupported-capability',
              'native-text-operand-alias',
              'An else guard cannot introduce a fragment alias.',
            );
        }
        if (!p.is('end'))
          p.fail(
            p.token,
            'malformed-transport',
            'native-text-fragment-end',
            'Close the fragment with end.',
          );
        p.take();
        p.endStatement();
        fragments.push({
          kind: 'combined-fragment',
          alias,
          name: line.alias ?? operator,
          operator,
          covered: [...all].sort(),
          operands,
          source: p.source(start),
        });
        for (const life of all) covered.add(life);
      } else {
        if (
          (start.kind === 'word' && excluded.has(start.value)) ||
          (start.kind === 'symbol' && ['!', '[', ']'].includes(start.value))
        )
          p.fail(
            start,
            'unsupported-capability',
            'native-text-sequence-construct',
            'Recognized Sequence construct is outside the recorded participant/message/alt/opt/loop/par subset.',
          );
        const sender = p.reference(),
          arrow = p.arrow(
            ['->', '-->', '->>'],
            'native-text-sequence-arrow',
            'Use ->synchCall,-->reply or->>asynchCall in native Sequence mode.',
          );
        const receiver = p.reference();
        p.expect(':');
        const line = tail(start);
        if (!line.hasValue)
          p.fail(
            start,
            'malformed-transport',
            'native-text-message-label',
            'Supply a passive message label after :.',
          );
        const alias = line.alias ?? 'message_' + (messageOrdinal + 1);
        messageOrdinal++;
        const send = 'send_' + alias,
          receive = 'receive_' + alias,
          source = p.source(start),
          life = (a: string) => (a.includes('::') ? a : root + '::' + a);
        fragments.push(
          { kind: 'message-occurrence', alias: send, covered: life(sender), source },
          { kind: 'message-occurrence', alias: receive, covered: life(receiver), source },
        );
        messages.push({
          alias,
          name: line.value,
          messageSort:
            arrow.value === '->' ? 'synchCall' : arrow.value === '-->' ? 'reply' : 'asynchCall',
          send: [...scope, send].join('::'),
          receive: [...scope, receive].join('::'),
          source,
        });
        covered.add(life(sender));
        covered.add(life(receiver));
      }
      p.separators();
    }
    return { fragments, covered };
  }
  p.separators();
  p.expect('@startuml');
  p.endStatement();
  p.separators();
  const body = scopeBody([root], 0);
  if (p.is('else') || p.is('end'))
    p.fail(
      p.token,
      'malformed-transport',
      'native-text-operand-scope',
      'An else/end requires an open fragment.',
    );
  p.expect('@enduml');
  p.separators();
  if (p.token.kind !== 'eof')
    p.fail(
      p.token,
      'malformed-transport',
      'native-text-trailing',
      'No statements may follow @enduml.',
    );
  const occurrences: NativeAuthoringView['occurrences'][number][] = [],
    linearizations: NonNullable<NonNullable<NativeAuthoringView['interactionView']>['linearizations']>[number][] = [],
    occurrence = (alias: string) => {
      p.work.spend();
      occurrences.push({
        alias: 'occ_' + createHash('sha256').update(alias).digest('hex').slice(0, 24),
        element: alias,
      });
    };
  occurrence(root);
  for (const l of lifelines) occurrence(root + '::' + l.alias);
  for (const m of messages) occurrence(root + '::' + m.alias);
  function scopes(scope: string[], fragments: readonly NativeAuthoringInteractionFragment[]) {
    p.work.spend(fragments.length + 1);
    linearizations.push({
      scope: scope.join('::'),
      fragments: fragments.map((f) => [...scope, f.alias].join('::')),
    });
    for (const f of fragments)
      if (f.kind === 'combined-fragment') {
        const path = [...scope, f.alias];
        occurrence(path.join('::'));
        for (const o of f.operands) {
          const operand = [...path, o.alias];
          occurrence(operand.join('::'));
          scopes(operand, o.fragments);
        }
      }
  }
  scopes([root], body.fragments);
  return {
    declarations: [
      {
        kind: 'interaction',
        alias: root,
        ...(name !== undefined ? { name } : {}),
        lifelines,
        fragments: body.fragments,
        messages,
        source: p.source(p.tokens[0]!, p.text.length),
      },
    ] as NativeAuthoringDeclaration[],
    views: [
      {
        id: viewId,
        kind: 'sequence',
        occurrences,
        interactionView: {
          version: 1,
          lifelineOrder: lifelines.map((l) => root + '::' + l.alias),
          linearizations,
        },
      },
    ] as NativeAuthoringView[],
  };
}
