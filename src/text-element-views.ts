import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { DiagramNode, GraphType, NodeKind, ViewRule, ViewSelector } from './model.js';
import { NodeNameIndex } from './names.js';
import type { LocatedViewRule, ViewReadResult } from './text-member-views.js';
import { sourceTagName } from './text-view-tags.js';
import type { SourceMap } from './text-source.js';
import { matchesNodeViewRule } from './view-selectors.js';

const viewAction = /^(hide|show|remove|restore)(?=\s|$)\s*/i;

function wholeViewHead(text: string) {
  const match = viewAction.exec(text);
  if (!match) return;
  const operand = text.slice(match[0].length);
  // The same word can be a source endpoint. Leave shaft syntax with the
  // relationship reader, including a left-pointing arrow.
  if (/^(?:[-.\\/]|<(?!<)|[o*0()][-.])/.test(operand)) return;
  return { action: match[1]!.toLowerCase() as ViewRule['action'], operand, start: match[0].length };
}

export function selectsWholeElementView(text: string): boolean {
  const command = wholeViewHead(text);
  return !!command && !(['hide', 'show'].includes(command.action) &&
    /^(?:footbox|@?unlinked|stereotypes?|time-axis)(?:\s|$)|^empty\s+description(?:\s|$)/i.test(command.operand));
}

/** PlantUML Class “Hide classes” treats the unquoted operand as a single
 * literal name, a stereotype, or a wildcard. Whole-element aliases bind
 * after the graph is read. Member areas bind at the written statement.
 * https://plantuml.com/class-diagram */
export function readWholeElementView(text: string, location: SourceLocation, scope?: readonly string[]): ViewReadResult | undefined {
  const command = wholeViewHead(text);
  if (!command) return;
  const { action, operand, start } = command;
  const at = { ...location, column: location.column + start };
  const noEffect = (warning: string) => ({ warning, hint: 'Use a stable unquoted alias or a stereotype.', location: at });
  const removal = action === 'remove' || action === 'restore';
  let selector: ViewSelector;
  if (!operand) return { error: 'Expected a selector or member area.', hint: 'Use an alias, a stereotype or *.', location: at };
  if (operand.startsWith('<<')) {
    const triple = operand.startsWith('<<<');
    const bracket = triple ? '>>>' : '>>';
    const end = operand.indexOf(bracket, bracket.length);
    if (end < 0) return { error: 'Unclosed stereotype selector.', hint: `Close the selector with ${bracket}.`, location: at };
    const label = operand.slice(bracket.length, end).trim();
    const closingEnd = end + bracket.length;
    if (closingEnd !== operand.length) {
      if (removal) return noEffect('This literal whole-element selector matches no element.');
      return { error: 'Unexpected text after a whole-element selector.', hint: 'Use one selector per view command.',
        location: { ...at, column: at.column + closingEnd } };
    }
    if (!label) return noEffect('An empty stereotype selector matches no element.');
    selector = { kind: 'stereotype', value: triple ? `<${label}>` : label };
  } else {
    const space = operand.search(/\s/);
    if (space >= 0) {
      if (removal) return noEffect('Remove/restore read this entire operand literally. It matches no element.');
      const offset = /^(?:"|(?:empty|public|private|protected|package)\s)/.test(operand) ? 0 : space + 1;
      return { error: 'Unexpected text after a whole-element selector.',
        hint: 'Use an unquoted stable alias for a whole element. Quote a name when specifying a member area.',
        location: { ...at, column: at.column + offset } };
    }
    if (operand.includes('"')) return noEffect('Quotes remain literal in whole-element selectors. This operand matches no element.');
    if (operand.startsWith('$')) {
      const value = sourceTagName(operand);
      if (!value) return { error: 'Invalid tag selector.', hint: 'Use $tag with a valid tag name.', location: at };
      selector = { kind: 'tag', value };
    } else if (operand.toLowerCase() === '@unlinked') selector = { kind: 'unlinked' };
    else selector = operand === '*' ? { kind: 'all' } : { kind: 'id', value: operand };
  }
  return {
    rule: { action, selector, area: 'element' },
    origins: { '': location, action: location, area: location, selector: at, 'selector.value': at },
    ...(scope?.length && { scope }),
  };
}

const leafKinds: ReadonlySet<NodeKind> = new Set(['class', 'interface', 'enumeration', 'object', 'component', 'package']);
export function structuralNamePath(node: DiagramNode, findNode: (id: string) => DiagramNode | undefined): readonly string[] {
  if (node.qualifiedName) return node.qualifiedName;
  const path = [node.id];
  const visited = new Set(path);
  for (let id = node.parent; id && !visited.has(id);) {
    const owner = findNode(id);
    if (owner?.kind !== 'region') path.push(id);
    visited.add(id);
    id = owner?.parent;
  }
  return path.reverse();
}
const startsWith = (path: readonly string[], scope: readonly string[]) =>
  scope.every((segment, index) => path[index] === segment);

export function finishGraphViews(entries: readonly LocatedViewRule[], nodes: readonly DiagramNode[],
  type: GraphType, revealLeaf: boolean, sourceMap: SourceMap, lines: readonly string[],
  resolvePort: (name: string) => Extract<ViewSelector, { kind: 'port' }> | undefined,
  namespaceSeparator?: string | false) {
  const byId = new Map(nodes.map(node => [node.id, node]));
  const names = namespaceSeparator === undefined ? undefined : new NodeNameIndex(nodes);
  const namePath = (node: DiagramNode) => structuralNamePath(node, id => byId.get(id));
  const compoundState = type === 'state' && nodes.some(node => node.parent || node.container);
  const rules: ViewRule[] = [];
  const diagnostics: Diagnostic[] = [];
  const append = (rule: ViewRule, origins: SourceMap) => {
    const path = `viewRules.${rules.push(rule) - 1}`;
    for (const [field, at] of Object.entries(origins)) sourceMap[field ? `${path}.${field}` : path] = at;
  };
  const warning = (message: string, location: SourceLocation, hint: string) => diagnostics.push(withSourceContext({
    severity: 'warning', code: 'text-notation-noop', path: '$', location, message, hint,
  }, lines));
  for (const { rule, origins, scope } of entries) {
    const selector = rule.selector;
    const wildcardScope = scope ?? (compoundState && rule.action === 'hide' ? [] : undefined);
    if (rule.area !== 'element') {
      append(rule, origins);
    } else if (selector.kind === 'id') {
      // Deployment “Port [port, portIn, portOut]” uses the source
      // alias for the boundary square. Bind it after declarations.
      // https://plantuml.com/deployment-diagram#port-port-portin-portout
      const port = resolvePort(selector.value);
      if (port) {
        append({ ...rule, selector: port }, { ...origins, 'selector.owner': origins['selector.value']! });
        continue;
      }
      let selected: DiagramNode | undefined;
      if (names) {
        // PlantUML Class “Hide classes” binds whole-element paths after
        // declarations. The final separator splits the literal operand
        // inside its authored scope. Relationship/member fallbacks do
        // apply to short literal names when the separator is disabled.
        // https://plantuml.com/class-diagram
        const separator = namespaceSeparator === '\\' ? '\\\\' : namespaceSeparator;
        const value = separator && selector.value.startsWith(separator)
          ? selector.value.slice(separator.length) : selector.value;
        const parts = separator ? value.split(separator) : [value];
        if (parts.some(part => !part.trim())) {
          diagnostics.push(withSourceContext({ severity: 'error', code: 'text-syntax', path: '$',
            location: origins['selector.value']!, message: 'A qualified name has an empty segment.',
            hint: 'Supply a name on both sides of each separator.',
          }, lines));
          continue;
        }
        selected = names.find([...(scope ?? []), ...parts])[0];
        if (!selected && namespaceSeparator === false) {
          const candidates = names.findShort(value);
          selected = names.find(parts)[0] ?? (candidates.length === 1 ? candidates[0] : undefined);
        }
      } else {
        selected = nodes.find(node => {
          const path = namePath(node);
          return (scope && [...scope, selector.value].join('.') === path.join('.')) ||
            selector.value === path.join('.');
        });
      }
      if (selected) append({ ...rule, selector: { kind: 'id', value: selected.id } }, origins);
      else warning('This literal view selector matches no element in the completed diagram.', origins['selector.value']!,
        'Use an alias inside its namespace or a qualified alias from the root.');
    } else if (wildcardScope && selector.kind === 'all') {
      for (const node of nodes) {
        if (type === 'state' && (node.kind === 'initial' || node.kind === 'final') && node.id.startsWith('_text_')) continue;
        const path = namePath(node);
        if (path.length > wildcardScope.length && startsWith(path, wildcardScope))
          append({ ...rule, selector: { kind: 'id', value: node.id } }, origins);
      }
    } else if (scope && (selector.kind === 'stereotype' || selector.kind === 'tag' || selector.kind === 'unlinked')) {
      warning('This namespace-relative whole-element operand matches no literal element.', origins['']!,
        'Move the tag, stereotype or @unlinked control outside the namespace, or use a local alias.');
    } else append(rule, origins);
  }

  const node = nodes[0];
  // PlantUML keeps the sole remaining ordinary leaf visible. Record the
  // fallback as a source rule so compilation and drawing use one model.
  if (revealLeaf && nodes.length === 1 && node && leafKinds.has(node.kind) && !node.container && !node.ports.length) {
    let hiddenAt: SourceLocation | undefined;
    let removed = false;
    for (const [index, rule] of rules.entries()) {
      if (rule.area !== 'element' || !matchesNodeViewRule(node, rule, true)) continue;
      if (rule.action === 'hide') hiddenAt = sourceMap[`viewRules.${index}`];
      else if (rule.action === 'show') hiddenAt = undefined;
      else removed = rule.action === 'remove';
    }
    if (hiddenAt && !removed) {
      append({ action: 'show', selector: { kind: 'id', value: node.id }, area: 'element' },
        { '': hiddenAt, 'selector.value': hiddenAt });
      warning('The native structural reader restores its sole hidden leaf in an otherwise empty scene.',
        hiddenAt, 'Keep another visible element for native hiding, or use a canonical JSON view.');
    }
  }
  return { rules, diagnostics };
}
