import { colorHex } from './colors.js';
import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { PageBorder } from './model.js';
import { backgroundValue } from './text-colors.js';
import type { SourceMap } from './text-source.js';

type BorderField = 'color' | 'width';
interface BorderSetting { value: string; location: SourceLocation }
export type TextPageBorderSettings = Partial<Record<BorderField, BorderSetting>>;
const open = /^skinparam\s+diagram(<<[^<>]+>>)?\s*\{$/id;
const flat = /^skinparam\s+(diagram(?:bordercolor|borderthickness))(<<[^<>]+>>)?(?:\s+(.*))?$/id;
const property = /^([a-z][a-z0-9-]*)(<<[^<>]+>>)?\s+(.+)$/id;
const parameterHead = /^skinparam\s+diagram(?=\s|<).*\{/i;
const properties = { bordercolor: 'color', borderthickness: 'width' } as const;
function borderField(key: string): BorderField | undefined {
  const lower = key.toLowerCase();
  return Object.hasOwn(properties, lower) ? properties[lower as keyof typeof properties] : undefined;
}
export const isPageBorderBlock = (line: string): boolean => open.test(line);
export const isPageBorderDirective = (line: string): boolean => flat.test(line);

/** PlantUML “Skinparam command” describes flat and nested declarations.
 * Keep only the final global value for each outline property. This lets
 * a later usable color replace an earlier conditional stroke.
 * https://plantuml.com/skinparam */
export class TextPageBorder {
  error?: Diagnostic;

  constructor(private readonly lines: readonly string[], private readonly map: SourceMap,
    private readonly diagnostics: Diagnostic[], private readonly settings: TextPageBorderSettings = {}) {}

  read(statement: string, location: SourceLocation): boolean {
    const match = flat.exec(statement);
    if (!match) return false;
    if (!match[3]) this.syntax('A skinparam property needs a value; blocks need separate closing lines.', location);
    else this.readGlobalProperty(match[1]!.toLowerCase(), match[3], {
      ...location, column: location.column + match.indices![3]![0],
    }, Boolean(match[2]));
    return true;
  }

  readGlobalProperty(key: string, value: string, location: SourceLocation, qualified: boolean): boolean {
    if (!key.startsWith('diagram')) return false;
    const field = borderField(key.slice('diagram'.length));
    if (!field) return false;
    this.record(field, value, location, qualified);
    return true;
  }

  readBlock(start: number, location: SourceLocation): number | undefined {
    const statement = this.lines[start]!.trim();
    if (!parameterHead.test(statement)) return;
    const opening = open.exec(statement);
    if (!opening) {
      this.syntax('A skinparam property needs a value; blocks need separate closing lines.', location);
      return start;
    }
    for (let index = start + 1; index < this.lines.length; index++) {
      const row = this.lines[index]!, entry = row.trim();
      if (entry === '}') return index;
      if (!entry || entry.startsWith("'")) continue;
      const origin = { line: index + 1, column: row.length - row.trimStart().length + 1 };
      const match = property.exec(entry);
      if (!match) {
        this.syntax('Malformed skinparam block property or stereotype qualifier.', origin);
        return index;
      }
      const field = borderField(match[1]!);
      if (!field) {
        this.warn(`Unregistered skinparam diagram${match[1]!.toLowerCase()} is accepted without an implemented effect.`, origin);
        continue;
      }
      this.record(field, match[3]!, { ...origin, column: origin.column + match.indices![3]![0] }, Boolean(opening[1] || match[2]));
    }
    this.syntax('Unclosed skinparam block.', location);
    return this.lines.length - 1;
  }

  finish(): PageBorder | undefined {
    const { color, width } = this.settings;
    const border: PageBorder = {};
    if (width) this.applyWidth(width, border);
    if (color) this.applyColor(color, border);
    if (this.error || (!color && border.width === undefined)) return;
    this.map['pageStyle.border'] = (color ?? width)!.location;
    return border;
  }

  private record(field: BorderField, value: string, location: SourceLocation, qualified: boolean): void {
    if (qualified)
      this.warn('Stereotype-qualified diagram borders have no native effect; use a global diagramBorderColor/Thickness.', location);
    else this.settings[field] = { value, location };
  }

  private applyWidth({ value, location }: BorderSetting, border: PageBorder): void {
    const path = 'pageStyle.border.width';
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) {
      this.warn('This diagramBorderThickness uses the native default fallback.', location, path,
        'Use an unsigned decimal such as 1, 0.5 or 3. Zero suppresses the outline.');
      return;
    }
    const width = Number(value);
    // An enormous decimal must stay finite in canonical JSON. It still
    // exceeds any supported sheet and therefore requests no perimeter ink.
    border.width = Number.isFinite(width) ? width : Number.MAX_VALUE;
    if (border.width !== width)
      this.warn('This unsigned border width exceeds finite JSON range and has no ink within the supported sheet bounds.', location, path,
        'Use a smaller width to show the outline.');
    this.map[path] = location;
  }

  private applyColor({ value, location }: BorderSetting, border: PageBorder): void {
    if (/^#?\?/.test(value)) {
      this.error = withSourceContext({ severity: 'error', code: 'text-unsupported', path: '$', location,
        endLocation: { ...location, column: location.column + value.length },
        message: 'Conditional diagram border colors are admitted by native syntax but fail during rendering.',
        hint: 'Use a literal stroke color or a two-stop gradient.',
      }, this.lines);
      return;
    }
    const parsed = backgroundValue(value, false);
    const path = 'pageStyle.border.color';
    if ('message' in parsed) {
      border.color = '#ffffff';
      this.warn('This diagramBorderColor uses the native white fallback.', location, path,
        'Use a recognized color name, hexadecimal color, or two valid gradient stops.');
    } else if (typeof parsed.paint === 'string') border.color = colorHex(parsed.paint)!;
    else {
      border.color = colorHex(parsed.paint.from)!;
      border.strokeGradient = parsed.paint;
      this.map['pageStyle.border.strokeGradient'] = location;
    }
    this.map[path] = location;
  }

  private syntax(message: string, location: SourceLocation): void {
    this.error = withSourceContext({ severity: 'error', code: 'text-syntax', path: '$', message, location,
      hint: 'Put BorderColor and BorderThickness on separate lines followed by a closing brace.',
    }, this.lines);
  }

  private warn(message: string, location: SourceLocation, path = '$', hint?: string): void {
    this.diagnostics.push(withSourceContext({ severity: 'warning', code: 'text-style-noop', path, location, message, hint }, this.lines));
  }
}
