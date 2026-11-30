import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import { componentStyles, type ComponentStyle, type DiagramNode } from './model.js';
import type { SourceMap } from './text-source.js';

export interface ComponentStyleRule {
  value: ComponentStyle;
  location: SourceLocation;
}

type StyleStatement =
  | { lastLine: number; rules: ComponentStyleRule[]; warnings: Diagnostic[] }
  | { error: Diagnostic };

const flat = /^skinparam\s+componentStyle(\s*<<[^<>]+>>)?(?:\s+(.+))?$/id;
const block = /^skinparam\s+component(\s*<<[^<>]+>>)?\s*\{$/i;
const property = /^Style(\s*<<[^<>]+>>)?\s+(.+)$/id;
const skinparamHint = 'Write skinparam Property value, or open a multiline block with { and put its closing } on a separate line.';

function position(raw: string, index: number): SourceLocation {
  return { line: index + 1, column: raw.length - raw.trimStart().length + 1 };
}

function styleWarning(lines: readonly string[], location: SourceLocation, message: string, hint?: string): Diagnostic {
  return withSourceContext({ severity: 'warning', code: 'text-style-noop', path: '$', location, message, ...(hint && { hint }) }, lines);
}

export function readComponentStyle(lines: readonly string[], index: number,
  readProperty?: (statement: string, location: SourceLocation, stereotype?: string) => boolean,
): StyleStatement | undefined {
  const raw = lines[index]!;
  const value = raw.trim();
  const setting = flat.exec(value);
  const opening = block.exec(value);
  const malformedBlock = /^skinparam\s+component(?:\s*<<[^<>]+>>)?\s*\{/i.test(value);
  if (!setting && !opening && !malformedBlock) return undefined;
  const rules: ComponentStyleRule[] = [];
  const warnings: Diagnostic[] = [];
  const error = (location: SourceLocation, message: string, hint: string): StyleStatement => ({
    error: withSourceContext({ severity: 'error', code: 'text-syntax', path: '$', location, message, hint }, lines),
  });
  const add = (match: RegExpExecArray, location: SourceLocation, qualified: boolean) => {
    const token = match[2]!;
    const at = { ...location, column: location.column + match.indices![2]![0] };
    if (qualified) {
      warnings.push(styleWarning(lines, at, 'Stereotype-qualified ComponentStyle has no native effect; use the unqualified property or JSON per-node style.'));
      return;
    }
    const normalized = token.toLowerCase();
    const selected = componentStyles.find(style => style === normalized);
    if (!selected) warnings.push(styleWarning(lines, at, `ComponentStyle ${token.slice(0, 80)} uses the native UML2 fallback.`, 'Use uml1, uml2 or rectangle without quotes.'));
    rules.push({ value: selected ?? 'uml2', location: at });
  };
  if (setting?.[2]) {
    add(setting, position(raw, index), Boolean(setting[1]));
    return { lastLine: index, rules, warnings };
  }
  if (!opening) return error(position(raw, index), 'A skinparam property needs a value; blocks need separate closing lines.', skinparamHint);
  const stereotype = opening[1]?.match(/<<([^<>]+)>>/)?.[1];

  for (let row = index + 1; row < lines.length; row++) {
    const statement = lines[row]!.trim();
    if (!statement || statement.startsWith("'")) continue;
    if (statement === '}') return { lastLine: row, rules, warnings };
    const match = property.exec(statement);
    const at = position(lines[row]!, row);
    if (/^fixCircleLabelOverlapping(?:<<[^<>]+>>)?\s+\S/i.test(statement)) {
      warnings.push(styleWarning(lines, at, 'Component-scoped fixCircleLabelOverlapping has no native effect.',
        'Use the unqualified global skin parameter to select caption clearance.'));
      continue;
    }
    if (!match && readProperty?.(statement, at, stereotype)) continue;
    if (!match) return error(at, 'Malformed skinparam block property or stereotype qualifier.', 'Write one Property<<name>> value per line with a closing >>, without a colon.');
    add(match, at, Boolean(opening[1] || match[1]));
  }
  return error(position(raw, index), 'Unclosed skinparam block.', skinparamHint);
}

export function applyComponentStyle(
  nodes: readonly DiagramNode[], sourceMap: SourceMap, rules: readonly ComponentStyleRule[], lines: readonly string[],
): Diagnostic[] {
  if (rules.length === 0) return [];
  const first = nodes.findIndex(node => node.kind === 'component');
  const firstUse = sourceMap[`nodes.${first}`]?.line ?? 0;
  const warnings: Diagnostic[] = [];
  let selected: ComponentStyleRule | undefined;
  // PlantUML Component guide, “Specific SkinParameter / componentStyle”.
  // The source setting chooses a diagram-wide view. Freeze it at the first
  // component occurrence, including an endpoint inferred from an arrow.
  for (const rule of rules) {
    if (rule.location.line < firstUse) selected = rule;
    else warnings.push(styleWarning(lines, rule.location, first < 0
      ? 'ComponentStyle has no component view in this diagram.'
      : 'ComponentStyle after the first component use has no native effect.',
    'Place skinparam componentStyle uml1, uml2 or rectangle before the first component declaration/reference. JSON/builders can set style.componentStyle per component.'));
  }
  if (selected) for (const [index, node] of nodes.entries()) {
    if (node.kind !== 'component') continue;
    node.style = { ...node.style, componentStyle: selected.value };
    sourceMap[`nodes.${index}.style.componentStyle`] = selected.location;
  }
  return warnings;
}
