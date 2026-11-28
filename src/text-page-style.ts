import { colorHex, normalizeColor } from './colors.js';
import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import { BoxSpacingSchema, type BackgroundPaint, type BoxSpacing, type DiagramType, type LinearGradient, type PageStyle, type StyleRule } from './model.js';
import type { SourceMap } from './text-source.js';

const styleOpen = /^<style>/i;
const styleClose = /^<\/style>/i;
const diagramScopes: Record<string, readonly DiagramType[]> = {
  classdiagram: ['class', 'package', 'profile', 'composite-structure'],
  objectdiagram: ['object'],
  componentdiagram: ['component', 'deployment'],
  sequencediagram: ['sequence'],
  activitydiagram: ['activity', 'flowchart', 'interaction-overview'],
  statediagram: ['state'],
  timingdiagram: ['timing'],
};
const declaration = /^skinparam\s+(backgroundcolor|margin)(?:\s+(.*))?$/id;
const directions: Record<string, LinearGradient['direction']> = {
  '|': 'horizontal', '-': 'vertical', '/': 'diagonal-down', '\\': 'diagonal-up',
};

// Family detection and structural page splitting ignore stylesheet syntax.
export function outsidePageStyleBlocks(lines: readonly string[]): string[] {
  let inside = false;
  return lines.map(line => {
    const value = line.trim();
    if (!inside && !styleOpen.test(value)) return line;
    if (styleOpen.test(value) && /<\/style>\s*$/i.test(value)) return '';
    inside = !styleClose.test(value);
    return '';
  });
}

export const isPageStyleDirective = (statement: string): boolean => declaration.test(statement);

type BackgroundValue = { paint: BackgroundPaint; stopOffsets?: [number, number] } | { message: string; offset: number };

function colorToken(value: string): string | undefined {
  return normalizeColor(/^[0-9a-f]+$/i.test(value) ? '#' + value : value);
}

/** PlantUML “Choosing colors”, Color gradient, defines four separators
 * between stop tokens. A skin parameter also accepts a hash on the second
 * stop. Keep offsets while decoding values so includes retain diagnostics.
 * https://plantuml.com/color */
function backgroundValue(value: string, literalHex: boolean): BackgroundValue {
  const simple = colorToken(value);
  if (simple) return { paint: literalHex ? colorHex(simple)! : simple };
  if (value.startsWith('#?')) return { message: 'Conditional font colors require the shared style context.', offset: 0 };
  const start = value.startsWith('#') ? 1 : 0;
  const token = value.slice(start), split = token.search(/[-|/\\]/);
  if (split === -1) return { message: `Unknown style color ${value}.`, offset: 0 };
  const right = token.slice(split + 1);
  if (split === 0 || !right) return { message: 'A gradient needs two color stops.', offset: start + split };
  const extra = right.search(/[-|/\\]/);
  if (extra >= 0) return { message: 'A source gradient accepts exactly two color stops.', offset: start + split + 1 + extra };
  const left = token.slice(0, split);
  const offsets: [number, number] = [start, start + split + 1];
  const stops = [left, right];
  const colors: string[] = [];
  for (const [index, stop] of stops.entries()) {
    const offset = offsets[index]!;
    if (/\s/.test(stop)) return { message: 'Use one leading # and no spaces inside this gradient.', offset };
    const color = colorToken(stop);
    if (!color) {
      const label = stop.length > 80 ? stop.slice(0, 77) + '…' : stop;
      return { message: `Unknown gradient color ${label}.`, offset };
    }
    colors.push(color);
  }
  return { paint: { kind: 'linear-gradient', from: colors[0]!, to: colors[1]!, direction: directions[token[split]!]! },
    stopOffsets: offsets };
}

/** PlantUML “Use styles with CSS” lists Margin as a style property.
 * CSS 2.1 §8.3 supplies the one-to-four-value side order. This source
 * dialect accepts integer distances and selects zero for other spellings.
 * https://plantuml.com/style-evolution
 * https://www.w3.org/TR/CSS2/box.html#margin-properties */
function marginValue(value: string): BoxSpacing | undefined {
  if (!/^\d+(?:\s+\d+){0,3}$/.test(value)) return;
  const [top, second, bottom = top, left = second] = value.split(/\s+/).map(Number);
  return second === undefined ? top : { top: top!, right: second, bottom: bottom!, left: left! };
}

export class TextPageStyles {
  readonly rules: StyleRule[] = [];
  readonly diagnostics: Diagnostic[] = [];
  error?: Diagnostic;

  constructor(private readonly lines: readonly string[], private readonly map: SourceMap,
    private readonly workflowMargin = false) {}

  read(statement: string, location: SourceLocation): boolean {
    const match = declaration.exec(statement);
    if (!match) return false;
    const value = match[2];
    const valueColumn = value ? match.indices![2]![0] : statement.length;
    const valueLocation = { ...location, column: location.column + valueColumn };
    if (!value) {
      this.error = this.syntax('A skinparam property needs a value; blocks need separate closing lines.', valueLocation);
      return true;
    }
    if (match[1]!.toLowerCase() === 'margin')
      this.warning('Skinparam margin has no native box-spacing effect in this scope.', valueLocation);
    else this.assignBackground(value, true, location, valueLocation);
    return true;
  }

  /** PlantUML “Use styles with CSS”, Current Working Model, uses inline
   * style encloses and nested diagram scopes. Retain its source order.
   * https://plantuml.com/style-evolution */
  readBlock(start: number, location: SourceLocation): number | undefined {
    const opening = this.lines[start]!.trim();
    if (!styleOpen.test(opening)) return;
    if (opening.toLowerCase() !== '<style>') {
      this.error = this.syntax('<style> must open on its own line.', location, 'Put the first selector on the next line.');
      return start;
    }
    let end = start + 1;
    while (end < this.lines.length && !styleClose.test(this.lines[end]!.trim())) end++;
    if (end === this.lines.length) {
      this.error = this.syntax('Unclosed <style> block.', location, 'Add </style> on its own line.');
      return start;
    }
    const scopes: string[] = [];
    for (let index = start + 1; index < end && !this.error; index++) {
      const line = this.lines[index]!;
      if (line.trimStart().startsWith("'") || !line.trim()) continue;
      for (const part of line.matchAll(/([^{};]*)([{};]|$)/g)) {
        const raw = part[1]!, token = raw.trim(), boundary = part[2];
        const origin = { line: index + 1, column: part.index + raw.length - raw.trimStart().length + 1 };
        if (boundary === '{') {
          if (!token || scopes.length >= 128) {
            this.error = this.syntax('Malformed style selector or too many nested blocks.', origin);
            break;
          }
          scopes.push(token);
          continue;
        }
        if (token) this.property(token, origin, scopes);
        if (this.error) break;
        if (boundary === '}' && scopes.pop() === undefined) {
          this.error = this.syntax('A style block closes without an open selector.', origin);
          break;
        }
      }
    }
    if (!this.error && scopes.length)
      this.error = this.syntax('Unclosed style selector block.', { line: end + 1, column: 1 }, 'Close each selector with } before </style>.');
    else if (!this.error && this.lines[end]!.trim().toLowerCase() !== '</style>')
      this.error = this.syntax('</style> must close on its own line.', { line: end + 1, column: 1 });
    return end;
  }

  private syntax(message: string, location: SourceLocation,
    hint = 'Use a CSS color name or two color stops joined by -, |, / or \\.'): Diagnostic {
    return withSourceContext({ severity: 'error', code: 'text-syntax', path: '$', message, hint, location }, this.lines);
  }

  private warning(message: string, location: SourceLocation): void {
    this.diagnostics.push(withSourceContext({
      severity: 'warning', code: 'text-style-noop', path: '$', message, location,
    }, this.lines));
  }

  private property(token: string, location: SourceLocation, scopes: readonly string[]): void {
    const property = /^([a-z][a-z0-9-]*)(?:\s*:\s*|\s+)(.+)$/id.exec(token);
    if (!scopes.length || !property) {
      this.error = this.syntax('Malformed style property or missing selector block.', location);
      return;
    }
    const names = scopes.map(scope => scope.toLowerCase());
    const parents = names.slice(0, -1).filter(scope => scope !== 'root');
    const family = parents.length === 1 && Object.hasOwn(diagramScopes, parents[0]!) ? diagramScopes[parents[0]!] : undefined;
    const key = property[1]!, value = property[2]!;
    const valueLocation = { ...location, column: location.column + property.indices![2]![0] };
    if (names.at(-1) === 'document' && key.toLowerCase() === 'margin') {
      if (parents.length)
        this.warning(`Style ${scopes.join(' ')} ${key} has no native spacing effect on this role.`, location);
      else this.assignMargin(value, location, valueLocation);
      return;
    }
    if (names.at(-1) !== 'document' || (parents.length && !family)) {
      this.warning(`Style selector ${scopes.join(' ')} has no implemented effect.`, location);
      return;
    }
    if (key.toLowerCase() !== 'backgroundcolor') {
      const known = ['fontcolor', 'fontname', 'fontstyle', 'fontsize', 'padding', 'linecolor', 'linethickness', 'linestyle'];
      const message = known.includes(key.toLowerCase()) ? `Style property ${key} is unsupported on the document background.`
        : `Unknown style property ${key} has no effect, matching native acceptance.`;
      this.warning(message, location);
      return;
    }
    this.assignBackground(value, false, location, valueLocation, family);
  }

  private assignBackground(value: string, literalHex: boolean, location: SourceLocation, valueLocation: SourceLocation,
    family?: readonly DiagramType[]): void {
    const parsed = backgroundValue(value, literalHex);
    if ('message' in parsed) {
      this.error = this.syntax(parsed.message, { ...valueLocation, column: valueLocation.column + parsed.offset });
      return;
    }

    for (const path of this.append({ background: parsed.paint }, 'background', location, valueLocation, family)) {
      if (parsed.stopOffsets) {
        this.map[path + '.from'] = { ...valueLocation, column: valueLocation.column + parsed.stopOffsets[0] };
        this.map[path + '.to'] = { ...valueLocation, column: valueLocation.column + parsed.stopOffsets[1] };
      }
    }
  }

  private assignMargin(value: string, location: SourceLocation, valueLocation: SourceLocation): void {
    const margin = marginValue(value);
    if (margin === undefined) {
      this.warning('This Margin value selects the native zero fallback.', location);
    } else if (!BoxSpacingSchema.safeParse(margin).success) {
      this.error = withSourceContext({
        severity: 'error', code: 'text-unsupported', path: '$', location,
        message: 'This box-spacing value exceeds the supported numeric range.',
        hint: 'Use one to four integer distances no larger than 2147483647.',
      }, this.lines);
      return;
    }
    let spacing = margin ?? 0;
    // The compact Activity/Flowchart dialect uses half the authored
    // document distances. Canonical input remains in logical pixels.
    if (this.workflowMargin) {
      const { top, right, bottom, left } = typeof spacing === 'number'
        ? { top: spacing, right: spacing, bottom: spacing, left: spacing } : spacing;
      spacing = { top: top / 2, right: right / 2, bottom: bottom / 2, left: left / 2 };
    }
    this.append({ margin: spacing }, 'margin', location, valueLocation);
  }

  private append(style: Pick<PageStyle, 'background' | 'margin'>, field: 'background' | 'margin', location: SourceLocation,
    valueLocation: SourceLocation, family: readonly (DiagramType | undefined)[] = [undefined]): string[] {
    const paths = [];
    for (const diagram of family) {
      const path = `styleRules.${this.rules.length}`;
      // The Object family scope retains its kind qualifier for canonical
      // validation. A page rule cannot select an individual kind.
      this.rules.push({ selector: { target: 'page', ...(diagram && { diagram }), cascade: 'source-order',
        ...(diagram === 'object' && { kind: 'object' }) }, style });
      this.map[path] = location;
      const valuePath = `${path}.style.${field}`;
      this.map[valuePath] = valueLocation;
      paths.push(valuePath);
    }
    return paths;
  }
}
