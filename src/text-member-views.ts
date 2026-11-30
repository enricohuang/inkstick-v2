import { classifierNotations } from './classifier-notations.js';
import type { SourceLocation } from './diagnostics.js';
import type { NodeKind, ViewRule, ViewSelector } from './model.js';
import { sourceTagName } from './text-view-tags.js';
import { sourceIdentity, type SourceMap } from './text-source.js';

const areas = {
  attributes: 'attributes', fields: 'attributes', methods: 'operations', members: 'members',
  stereotype: 'stereotype', stereotypes: 'stereotype', circle: 'spot',
} as const;
const notations = ['class', 'interface', ...classifierNotations, 'circle', 'diamond'] as const;
const kinds = {
  enum: 'enumeration', datatype: 'datatype', object: 'object', component: 'component', artifact: 'artifact',
  node: 'device', package: 'package', actor: 'actor', usecase: 'usecase', state: 'state', rectangle: 'group',
} as const satisfies Record<string, NodeKind>;
const visibilities = ['public', 'private', 'protected', 'package'] as const;

type Area = ViewRule['area'];
type Token = { raw: string; start: number };
type MemberTargetIssue = { error: string; hint: string; expected?: string[] };
export interface LocatedViewRule {
  rule: ViewRule;
  origins: SourceMap;
  scope?: readonly string[];
}
export type ViewReadResult =
  | LocatedViewRule
  | (MemberTargetIssue & { location: SourceLocation; code?: string })
  | { warning: string; hint: string; location: SourceLocation };

function memberArea(area: Area): boolean {
  return area === 'attributes' || area === 'operations' || area === 'members';
}

function commandHead(text: string) {
  const action = /^(hide|show)\s+/i.exec(text);
  if (!action) return;
  const area = /(?:^|\s)([a-z]+)$/i.exec(text)?.[1]?.toLowerCase();
  const remainder = text.slice(action[0].length);
  if (!area || !Object.hasOwn(areas, area) || /^(?:[-\\/]|\.(?![A-Za-z_])|<(?!<))/.test(remainder)) return;
  return { action: action[1]!.toLowerCase() as ViewRule['action'], start: action[0].length, remainder,
    area: areas[area as keyof typeof areas] };
}

export function memberViewFamilyHint(text: string): 'compartment' | 'heading' | undefined {
  const command = commandHead(text);
  if (command) return memberArea(command.area) ? 'compartment' : 'heading';
}

/** PlantUML Class “Hide attributes, methods...” accepts a prefix and
 * a Class selector in the same control. With a selected classifier the
 * prefix only supplies the source spelling. The canonical model can
 * express the two filters together. Resolve aliases at the authored
 * statement so later declarations cannot retroactively change its target.
 * https://plantuml.com/class-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF (§9.2.4.1) */
export function readMemberView(text: string, location: SourceLocation,
  resolve: (name: string, quoted: boolean) => string | Extract<ViewSelector, { kind: 'port' }> | MemberTargetIssue | undefined): ViewReadResult | undefined {
  const command = commandHead(text);
  if (!command) return;
  const { action, area } = command;
  const at = (offset: number) => ({ ...location, column: location.column + offset });
  const error = (offset: number, message: string, hint: string) => ({ error: message, hint, location: at(offset) });
  const tokens: Token[] = Array.from(command.remainder.matchAll(/"(?:[^"\\]|\\.)*"|<<<.*?>>>|<<.*?>>|\S+/g),
    match => ({ raw: match[0], start: command.start + match.index }));
  const areaToken = tokens.pop()!;
  const origins: SourceMap = { '': location, action: location, area: at(areaToken.start), selector: location };
  const prefix = tokens[0];
  const prefixName = prefix?.raw.toLowerCase();
  const empty = prefixName === 'empty';
  const visibility = visibilities.find(name => name === prefixName);
  if (prefix && (empty || visibility)) {
    if (!memberArea(area)) return error(prefix.start, 'Empty/visibility filters require a member area.', 'Add fields, methods or members.');
    tokens.shift();
    origins[empty ? 'empty' : 'visibility'] = at(prefix.start);
  }

  const trailingType = tokens[1]?.raw.toLowerCase();
  if (trailingType && (notations.some(name => name === trailingType) || trailingType === 'enum' || trailingType === 'object')) {
    tokens.shift();
  }
  if (tokens.length > 1) return error(tokens[1]!.start, 'Expected one member area after the selector.',
    'Use fields, attributes, methods, members, stereotype or circle. Put visibility immediately after hide/show.');

  let selector: ViewSelector = { kind: 'all' };
  const token = tokens[0];
  if (token) {
    origins.selector = at(token.start);
    origins['selector.value'] = origins.selector;
    const name = token.raw.toLowerCase();
    const notation = notations.find(value => value === name);
    const quoted = token.raw.startsWith('"');
    if (notation) {
      selector = { kind: 'classifier-notation', value: notation };
    } else if (Object.hasOwn(kinds, name)) {
      selector = { kind: 'node-kind', value: kinds[name as keyof typeof kinds] };
    } else if (token.raw === '*') {
      selector = { kind: 'all' };
    } else if (name === '@unlinked') {
      selector = { kind: 'unlinked' };
    } else if (token.raw.startsWith('$')) {
      if (memberArea(area))
        return error(token.start, 'Tag selectors do not select member compartments in native source.', 'Use a stable alias or a quoted source name.');
      const value = sourceTagName(token.raw);
      if (!value) return error(token.start, 'Invalid tag selector.', 'Use $tag with a valid tag name.');
      selector = { kind: 'tag', value };
    } else if (token.raw.startsWith('<<')) {
      const triple = token.raw.startsWith('<<<');
      const bracket = triple ? '>>>' : '>>';
      if (!token.raw.endsWith(bracket)) return error(token.start, 'Unclosed stereotype selector.', `Close the selector with ${bracket}.`);
      const label = token.raw.slice(bracket.length, -bracket.length).trim();
      if (!label) return { warning: 'An empty stereotype selector matches no element.',
        hint: 'Supply a stereotype name between the brackets.', location: at(token.start) };
      selector = { kind: 'stereotype', value: triple ? `<${label}>` : label };
    } else {
      if (quoted && !token.raw.endsWith('"')) return error(token.start, 'Unclosed quoted selector.', 'Close the quoted source name.');
      if (!quoted && token.raw.startsWith('.')) return {
        ...error(areaToken.start, `Unexpected text ${JSON.stringify(areaToken.raw)}.`, 'Quote the absolute name before the member area.'),
        expected: ['end of line'],
      };
      if (!quoted && /[:/]/.test(token.raw))
        return error(token.start, 'This member selector requires a quoted name.', 'Quote the qualified owner or use a stable alias.');
      const value = sourceIdentity(token.raw);
      const id = resolve(value, quoted);
      if (!id) return error(token.start, `Unknown view target "${value}" at this statement.`,
        'Declare or reference the element earlier, then use its stable alias.');
      if (typeof id !== 'string' && 'error' in id) return { ...id, location: at(token.start) };
      if (typeof id !== 'string') return { warning: 'This port area filter has no native effect.',
        hint: 'Use an element filter for the port alias, tag or stereotype.', location: at(token.start) };
      selector = { kind: 'id', value: id };
    }
  }

  return { rule: { action, selector, area,
    ...(empty && selector.kind === 'all' && { empty }),
    ...(visibility && selector.kind === 'all' && { visibility }),
  }, origins };
}
