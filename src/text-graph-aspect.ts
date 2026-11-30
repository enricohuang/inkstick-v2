import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { SourceMap } from './text-source.js';

const directive = /^!pragma\s+(ratio|aspect)(?:\s+(.*))?$/i;
const dotTokenAt = () => /\s*(?:(?<number>-?(?:\d+(?:\.\d*)?|\.\d+))|[A-Za-z_\u0080-\u{10ffff}][A-Za-z_0-9\u0080-\u{10ffff}]*)/uy;
export const isGraphAspectPragma = (statement: string) => directive.test(statement);

type Declaration = { kind: 'ratio' | 'aspect'; raw?: string; at: SourceLocation };

/** PlantUML's layout guide documents these pragmas. Numeric DOT ratio
 * values express height divided by width. Inkstick stores the reciprocal
 * so JSON and the builder use their usual width and height order.
 * https://plantuml.com/layout-engines
 * https://graphviz.org/docs/attrs/ratio/
 * https://graphviz.org/doc/info/lang.html */
export class TextGraphAspect {
  private readonly clauses: Declaration[] = [];

  read(statement: string, at: SourceLocation): boolean {
    const match = directive.exec(statement);
    if (!match) return false;
    this.clauses.push({ kind: match[1]!.toLowerCase() as Declaration['kind'], raw: match[2]?.trim() || undefined, at });
    return true;
  }

  finish(active: boolean, lines: readonly string[], map: SourceMap, diagnostics: Diagnostic[]):
    { ratio?: number; error?: Diagnostic } {
    const last = this.clauses.filter(entry => entry.kind === 'ratio').at(-1);
    let ratio: number | undefined;
    for (const entry of this.clauses) {
      const { kind, raw, at } = entry;
      if (kind === 'ratio' && entry !== last) continue;
      const report = (code: string, message: string, hint: string, severity: Diagnostic['severity'] = 'warning',
        path = '$') => withSourceContext({ code, message, hint, severity, path, location: at }, lines);
      if (kind === 'aspect') {
        diagnostics.push(report('text-pragma-noop', 'The legacy aspect pragma leaves the native layout unchanged.',
          'Use !pragma ratio with a positive decimal, or use canonical layoutOptions.aspectRatio.'));
        continue;
      }
      if (!active) {
        diagnostics.push(report('text-pragma-noop', 'ratio has no native effect in this diagram dialect or selected layout.',
          'Use structural source with its default layout, or canonical layoutOptions.aspectRatio.'));
        continue;
      }
      const numeric = ratioValue(raw);
      if ('error' in numeric) return { error: report(numeric.code, numeric.error, numeric.hint, 'error') };
      if (numeric.value === undefined) {
        diagnostics.push(report('text-pragma-noop', 'This ratio value leaves the native layout unchanged without a size target.',
          'Use a positive decimal height/width such as !pragma ratio 0.5.'));
        continue;
      }
      ratio = 1 / numeric.value;
      map['layoutOptions.aspectRatio'] = at;
      if (numeric.prefix !== undefined) diagnostics.push(report('text-pragma-fallback',
        `This unquoted ratio uses the leading decimal ${numeric.prefix}.`,
        'Use a plain decimal, or quote scientific notation to retain its numeric meaning.', 'warning', 'layoutOptions.aspectRatio'));
    }
    return { ratio };
  }
}

function ratioValue(raw: string | undefined): { value?: number; prefix?: string } |
  { code: 'text-syntax' | 'text-unsupported'; error: string; hint: string } {
  if (raw === undefined) return {};
  let value: number, prefix: string | undefined;
  if (raw.startsWith('"')) {
    if (!/^"(?:[^"\\]|\\.)*"$/.test(raw)) return {
      code: 'text-syntax', error: 'A quoted ratio needs one complete quoted value.',
      hint: 'Use !pragma ratio "2" or an unquoted decimal such as 0.5.',
    };
    value = Number.parseFloat(raw.slice(1, -1));
  } else {
    const lexer = dotTokenAt();
    let cursor = 0;
    let first: string | undefined;
    while (cursor < raw.length) {
      const token = lexer.exec(raw);
      if (!token) return {
        code: 'text-syntax', error: 'ratio needs a decimal value or a supported native fallback name.',
        hint: 'Use a single positive decimal such as 0.5.',
      };
      if (cursor === 0) first = token.groups?.number;
      cursor = lexer.lastIndex;
    }
    value = first === undefined ? Number.parseFloat(raw) : Number(first);
    if (first !== raw) prefix = first;
  }
  if (Number.isNaN(value) || value <= 0) return {};
  if (!Number.isFinite(value)) return {
    code: 'text-syntax', error: 'ratio must resolve to a finite number.', hint: 'Use a finite positive decimal ratio.',
  };
  if (!Number.isFinite(1 / value) || 1 / value === 0) return {
    code: 'text-unsupported', error: 'This ratio exceeds the range of the canonical model.',
    hint: 'Use a less extreme positive ratio.',
  };
  return { value, prefix };
}
