import { createHash } from 'node:crypto';
import { NativeTextContext, type NativeTextToken } from './native-text-context.js';
import type {
  NativeAuthoringAssociationEnd,
  NativeAuthoringAttribute,
  NativeAuthoringClassifier,
  NativeAuthoringDeclaration,
  NativeAuthoringNamed,
  NativeAuthoringOperation,
  NativeAuthoringParameter,
  NativeAuthoringLiteral,
  NativeAuthoringView,
} from './native-authoring-types.js';
const visibility: Partial<Record<string, NativeAuthoringAttribute['visibility']>> = {
  '+': 'public',
  '-': 'private',
  '#': 'protected',
  '~': 'package',
};
const unsupported = new Set([
  'abstract',
  'annotation',
  'primitive',
  'stereotype',
  'profile',
  'activity',
  'state',
  'participant',
  'interaction',
  'timing',
  'note',
  'skinparam',
  'hide',
  'show',
  'template',
  'associationclass',
]);
export const nativeStructuralTextPackageNestingLimit = 32;
/**
 * PlantUML's Class syntax guide supplies declaration, visibility and arrow
 * spellings. The native builder interprets these as exact elements and roles.
 * https://plantuml.com/class-diagram
 */
export function parseNativeStructuralText(p: NativeTextContext, viewId: string) {
  const implicit = new Set<string>();
  function bounds(): Pick<NativeAuthoringAttribute, 'lower' | 'upper'> {
    if (!p.accept('[')) return {};
    const lower = p.take();
    if (lower.kind !== 'number' || !/^\d+$/.test(lower.value))
      p.fail(
        lower,
        'malformed-transport',
        'native-text-bound',
        'A lower bound needs a nonnegative integer.',
      );
    let upper = lower.value;
    if (p.accept('..')) {
      const t = p.take();
      if (t.value !== '*' && (t.kind !== 'number' || !/^\d+$/.test(t.value)))
        p.fail(
          t,
          'malformed-transport',
          'native-text-bound',
          'Use a literal upper bound or *.',
        );
      upper = t.value;
    }
    p.expect(']');
    return { lower: lower.value, upper };
  }
  function literal(): NativeAuthoringLiteral {
    const t = p.token;
    let value: NativeAuthoringLiteral;
    if (t.kind === 'string') {
      p.take();
      value = { kind: 'String', value: t.value };
    } else if (p.accept('true')) value = { kind: 'Boolean', value: true };
    else if (p.accept('false')) value = { kind: 'Boolean', value: false };
    else if (p.accept('null')) value = { kind: 'Null' };
    else if (p.accept('*')) value = { kind: 'UnlimitedNatural', value: '*' };
    else if (p.accept('UnlimitedNatural')) {
      p.expect('(');
      const n = p.take();
      if (n.kind !== 'number' || !/^\d+$/.test(n.value))
        p.fail(
          n,
          'malformed-transport',
          'native-text-literal',
          'UnlimitedNatural requires a nonnegative integer.',
        );
      p.expect(')');
      value = { kind: 'UnlimitedNatural', value: n.value };
    } else {
      let sign = '';
      if (p.is('-') || p.is('+')) sign = p.take().value;
      const n = p.take();
      if (n.kind !== 'number')
        p.fail(
          n,
          'unsupported-capability',
          'native-text-literal',
          'Only the six documented literal default kinds are supported;expressions remain passive.',
        );
      value = { kind: n.value.includes('.') ? 'Real' : 'Integer', value: sign + n.value };
    }
    const type = p.accept(':') ? p.reference() : undefined;
    return { ...value, ...(type === undefined ? {} : { type }), source: p.source(t) };
  }
  function typed() {
    p.expect(':');
    const type = p.reference(),
      b = bounds(),
      d = p.accept('=') ? literal() : undefined;
    return { type, ...b, ...(d ? { default: d } : {}) };
  }
  function members(enumeration: boolean) {
    const attributes: NativeAuthoringAttribute[] = [],
      operations: NativeAuthoringOperation[] = [],
      literals: NativeAuthoringNamed[] = [];
    p.separators();
    while (!p.is('}')) {
      if (p.token.kind === 'eof' || p.is('@enduml'))
        p.fail(
          p.token,
          'malformed-transport',
          'native-text-block',
          'Close the classifier block with }.',
        );
      const start = p.token,
        v = visibility[p.token.value];
      if (v) p.take();
      const alias = p.identifier().value;
      if (enumeration) {
        if (v)
          p.fail(
            start,
            'unsupported-capability',
            'native-text-enumeration',
            'Enumeration literal visibility annotations are outside this text slice.',
          );
        literals.push({ alias, name: alias, source: p.source(start) });
      } else if (p.accept('(')) {
        const parameters: NativeAuthoringParameter[] = [];
        while (!p.is(')')) {
          const at = p.token,
            direction = ['in', 'out', 'inout'].includes(p.token.value)
              ? p.take().value as NativeAuthoringParameter['direction']
              : undefined,
            name = p.identifier().value,
            t = typed();
          parameters.push({
            alias: name,
            name,
            ...t,
            ...(direction ? { direction } : {}),
            source: p.source(at),
          });
          if (!p.accept(',')) break;
        }
        p.expect(')');
        if (p.is(':')) {
          const at = p.token,
            t = typed();
          parameters.push({
            alias: 'result',
            name: 'result',
            direction: 'return',
            ...t,
            source: p.source(at),
          });
        }
        operations.push({
          alias,
          name: alias,
          ...(v ? { visibility: v } : {}),
          parameters,
          source: p.source(start),
        });
      } else {
        const t = typed();
        attributes.push({
          alias,
          name: alias,
          ...t,
          ...(v ? { visibility: v } : {}),
          source: p.source(start),
        });
      }
      p.endStatement();
      p.separators();
    }
    p.expect('}');
    return enumeration
      ? { literals }
      : {
          ...(attributes.length ? { attributes } : {}),
          ...(operations.length ? { operations } : {}),
        };
  }
  function caption(t: NativeTextToken | undefined): Omit<NativeAuthoringAssociationEnd, 'alias' | 'type'> {
    if (!t) return {};
    let role = t.value.trim(),
      multiplicity: string | undefined;
    if (role.endsWith(']')) {
      const at = role.lastIndexOf('[');
      if (at < 0)
        p.fail(
          t,
          'malformed-transport',
          'native-text-end-caption',
          'Use a role and literal [lower..upper] caption.',
        );
      multiplicity = role.slice(at + 1, -1);
      role = role.slice(0, at).trim();
    } else if (/^\d+(?:\.\.(?:\d+|\*))?$/.test(role) || role === '*') {
      multiplicity = role;
      role = '';
    }
    const b: { lower?: string; upper?: string } = {};
    if (multiplicity !== undefined) {
      const parts = multiplicity.split('..');
      if (
        parts.length > 2 ||
        (!/^\d+$/.test(parts[0]!) && parts[0] !== '*') ||
        (parts[1] !== undefined && parts[1] !== '*' && !/^\d+$/.test(parts[1]))
      )
        p.fail(
          t,
          'malformed-transport',
          'native-text-end-caption',
          'Use literal numeric end bounds.',
        );
      b.lower = parts[0] === '*' ? '0' : parts[0];
      b.upper = parts[1] ?? parts[0];
    }
    return { ...(role ? { name: role } : {}), ...b, source: p.source(t, t.end) };
  }
  function relationship(scope: readonly string[]): NativeAuthoringDeclaration {
    const start = p.token,
      left = p.reference(),
      leftCaption = p.token.kind === 'string' ? p.take() : undefined,
      arrow = p.arrow(
        ['--', '<|--', '--|>', '<|..', '..|>'],
        'native-text-relationship',
        'This text slice supports ordinary binary --,Generalization and InterfaceRealization only.',
      );
    const rightCaption = p.token.kind === 'string' ? p.take() : undefined,
      right = p.reference(),
      name = p.accept(':') ? p.label() : undefined;
    const kind =
        arrow.value === '--'
          ? 'association'
          : ['<|--', '--|>'].includes(arrow.value)
            ? 'generalization'
            : 'interface-realization',
      a = caption(leftCaption),
      b = caption(rightCaption);
    if (kind !== 'association' && (leftCaption || rightCaption || name))
      p.fail(
        arrow,
        'unsupported-capability',
        'native-text-relationship-caption',
        'Only ordinary Association end/name captions are in this text slice.',
      );
    const generated = !p.is('as'),
      alias = p.accept('as')
        ? p.identifier().value
        : 'relation_' +
          createHash('sha256')
            .update(JSON.stringify([kind, left, right, a.name ?? '', b.name ?? '']))
            .digest('hex')
            .slice(0, 24),
      key = JSON.stringify([...scope, alias]);
    if (generated && implicit.has(key))
      p.fail(
        start,
        'invalid-model',
        'native-text-relation-alias',
        'Indistinguishable implicit relationship identities conflict;give each relationship an explicit as Alias.',
      );
    if (generated) implicit.add(key);
    p.endStatement();
    const source = p.source(start);
    if (kind === 'association')
      return {
        kind,
        alias,
        ...(name !== undefined ? { name } : {}),
        ends: [
          { alias: 'end0', type: left, ...a },
          { alias: 'end1', type: right, ...b },
        ],
        source,
      };
    if (kind === 'generalization')
      return {
        kind,
        alias,
        specific: arrow.value === '<|--' ? right : left,
        general: arrow.value === '<|--' ? left : right,
        source,
      };
    return {
      kind,
      alias,
      implementing: arrow.value === '<|..' ? right : left,
      contract: arrow.value === '<|..' ? left : right,
      source,
    };
  }
  function declarations(scope: readonly string[], nested = false): NativeAuthoringDeclaration[] {
    if (scope.length > nativeStructuralTextPackageNestingLimit)
      p.fail(
        p.token,
        'inconclusive',
        'native-text-depth',
        'Structural Package nesting exceeds the parser limit of32;flatten the source. Native passive-data admission may impose an earlier limit.',
      );
    const result: NativeAuthoringDeclaration[] = [];
    p.separators();
    while (p.token.kind !== 'eof' && !p.is('@enduml') && !p.is('}')) {
      const start = p.token;
      if (
        start.kind === 'word' &&
        ['package', 'class', 'interface', 'datatype', 'enum'].includes(start.value)
      ) {
        const keyword = p.take().value,
          name = p.label();
        if (!p.accept('as'))
          p.fail(
            p.token,
            'malformed-transport',
            'native-text-explicit-alias',
            'Supply as Alias after the declaration label.',
          );
        const alias = p.identifier().value;
        if (keyword === 'package') {
          p.expect('{');
          const children = declarations([...scope, alias], true);
          p.expect('}');
          result.push({ kind: 'package', alias, name, declarations: children, source: p.source(start) });
        } else {
          const kind = (keyword === 'enum' ? 'enumeration' : keyword) as NativeAuthoringClassifier['kind'];
          const content = p.accept('{') ? members(kind === 'enumeration') : {};
          result.push({ kind, alias, name, ...content, source: p.source(start) });
        }
        p.endStatement();
      } else if ((start.kind === 'word' && unsupported.has(start.value)) || p.is('!'))
        p.fail(
          start,
          'unsupported-capability',
          'native-text-construct',
          'Recognized construct is outside the recorded structural native text subset.',
        );
      else if (start.kind === 'word') result.push(relationship(scope));
      else
        p.fail(
          start,
          'malformed-transport',
          'native-text-statement',
          'Expected a declaration or a declared-alias relationship.',
        );
      p.separators();
    }
    if (nested && (p.token.kind === 'eof' || p.is('@enduml')))
      p.fail(
        p.token,
        'malformed-transport',
        'native-text-block',
        'Close the Package block with }.',
      );
    return result;
  }
  p.separators();
  p.expect('@startuml');
  p.endStatement();
  p.separators();
  const nodes = declarations([]);
  p.expect('@enduml');
  p.separators();
  if (p.token.kind !== 'eof')
    p.fail(
      p.token,
      'malformed-transport',
      'native-text-trailing',
      'No statements may follow @enduml.',
    );
  const occurrences: NativeAuthoringView['occurrences'][number][] = [];
  function views(ds: readonly NativeAuthoringDeclaration[], scope: string[] = [], parent?: string) {
    for (const d of ds) {
      p.work.spend();
      const full = [...scope, d.alias].join('::');
      const occurrence = 'occ_' + createHash('sha256').update(full).digest('hex').slice(0, 24);
      const relationship = ['association', 'generalization', 'interface-realization'].includes(
        d.kind,
      );
      occurrences.push({
        alias: occurrence,
        element: full,
        ...(parent && !relationship ? { parent } : {}),
      });
      if (d.kind === 'package') views(d.declarations ?? [], [...scope, d.alias], occurrence);
    }
  }
  views(nodes);
  return {
    declarations: nodes,
    views: [{ id: viewId, kind: 'class', occurrences }] as NativeAuthoringView[],
  };
}
