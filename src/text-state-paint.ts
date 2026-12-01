import { colorHex } from './colors.js';
import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { BackgroundPaint, DiagramNode, Style } from './model.js';
import { decodeBackgroundPaint, PaintError } from './paint.js';
import type { SourceMap } from './text-source.js';

type PaintToken = { value: string; offset: number };
type PaintSource = { fill?: PaintToken; border?: PaintToken; end: number };
type PaintResult = { style: Style; heading?: string; headerFill?: BackgroundPaint; origins: Record<string, number>; diagnostics: Diagnostic[] };
const paintWord = /^[^\s{}]+/;
const lineStyles = new Set(['bold', 'dashed', 'dotted']);

/** PlantUML State, “Change state color and style (inline style)”.
 * Keep both paint tokens together before reading a brace or behavior row.
 * https://plantuml.com/state-diagram
 * https://plantuml.com/color */
export function compactNodePaintTokens(source: string, start: number): PaintSource | undefined {
  if (source[start] !== '#') return;
  let end = start;
  const read = () => {
    const offset = end;
    const value = paintWord.exec(source.slice(end))![0];
    end += value.length;
    end = source.length - source.slice(end).trimStart().length;
    return { value, offset };
  };
  const fill = source.startsWith('##', end) ? undefined : read();
  const border = source.startsWith('##', end) ? read() : undefined;
  return { fill, border, end };
}

function readNodePaint({ fill, border }: PaintSource, location: SourceLocation, heading: boolean, boxed = false): PaintResult {
  const style: Style = {};
  const diagnostics: Diagnostic[] = [];
  const origins: Record<string, number> = { style: (fill ?? border)!.offset };
  let headingPaint: string | undefined;
  let headerFill: BackgroundPaint | undefined;
  function report(code: string, offset: number, message: string, hint: string) {
    diagnostics.push({ severity: code === 'text-node-paint-noop' ? 'warning' : 'error', code, path: '$',
      location: { ...location, column: location.column + offset }, message, hint });
  }
  function readColor(value: string, offset: number, property: boolean): BackgroundPaint | undefined {
    if (property && (value.length < 3 || !/^[a-z0-9]+(?:[-|/\\][a-z0-9]+)?$/i.test(value))) {
      report('text-syntax', offset, 'Malformed inline node color.', 'Use a CSS color name or RGB/RGBA hex after the colon.');
      return;
    }
    try {
      const decoded = decodeBackgroundPaint(value, property, { allowBareHex: true })?.paint;
      if (decoded !== undefined) {
        if (property && typeof decoded === 'object') return { ...decoded, from: colorHex(decoded.from)!, to: colorHex(decoded.to)! };
        return decoded;
      }
    } catch (error) {
      if (!(error instanceof PaintError)) throw error;
      if (!property || !error.unsupported) {
        report(error.unsupported ? 'text-unsupported' : 'text-syntax', offset + error.offset,
          error.message, 'Use a CSS color or a gradient with exactly two color stops.');
        return;
      }
    }
    if (property) report('text-node-paint-noop', offset, `Unknown inline node color "${value}" resets this paint property.`,
      'Use a CSS color or RGB/RGBA hex value.');
    else report('text-unsupported', offset, 'This background color is not implemented.', 'Use a CSS color name or RGB/RGBA hex value.');
  }
  if (fill) {
    if (fill.value === '#') report('text-syntax', fill.offset, 'Expected a node paint expression after #.', 'Write a color after #.');
    else if (!/[;:]|^#line\./i.test(fill.value)) {
      style.background = readColor(fill.value, fill.offset, false);
      origins['style.background'] = fill.offset;
    } else {
      let offset = fill.offset + 1;
      // A leading bare clause selects the background. Named properties
      // keep distinct source anchors even when an unknown color resets one.
      for (const [index, clause] of fill.value.slice(1).split(';').entries()) {
        const part = offset;
        offset += clause.length + 1;
        if (!clause) {
          report('text-syntax', part, 'Inline paint has an empty clause.', 'Write a paint property between semicolons.');
          break;
        }
        const colon = clause.indexOf(':');
        const [role, modifier, extra] = clause.slice(0, colon < 0 ? clause.length : colon).toLowerCase().split('.');
        const bare = index === 0 && colon < 0 && !modifier && !['back', 'line', 'text', 'header'].includes(role!);
        const validProperty = !extra && ['back', 'line', 'text', 'header'].includes(role!) &&
          (modifier ? role === 'line' && lineStyles.has(modifier) : colon >= 0);
        if (!bare && !validProperty) {
          report('text-syntax', part, `Invalid inline paint clause "${clause}".`, 'Use back:, line:, text:, or line.dashed, line.dotted or line.bold.');
          break;
        }
        if (!bare && modifier) {
          style.line = modifier as Style['line'];
          origins['style.line'] = part;
        }
        if (!bare && colon < 0) continue;
        const at = bare ? part : part + colon + 1;
        const color = readColor(bare ? clause : clause.slice(colon + 1), at, !bare);
        if (bare || role === 'back') {
          if (color === undefined) delete style.background;
          else style.background = color;
          origins['style.background'] = at;
        } else if (role === 'line') {
          delete style.color;
          delete style.strokeGradient;
          delete origins['style.strokeGradient'];
          if (color !== undefined) style.color = typeof color === 'object' ? color.from : colorHex(color)!;
          if (typeof color === 'object') {
            style.strokeGradient = color;
            origins['style.strokeGradient'] = at;
          }
          origins['style.color'] = at;
        } else if (role === 'header') {
          if (boxed) {
            headerFill = color;
            origins['headerFillStyle.background'] = at;
          } else if (!diagnostics.some(row => row.severity === 'error')) {
            report('text-node-paint-noop', part, 'Inline header paint has no separate fill surface on this node.',
              heading ? 'Use the State background or a canonical style rule.' : 'Use the node background or a canonical style rule.');
          }
        } else {
          const literal = typeof color === 'object' ? color.from : color === undefined ? undefined : colorHex(color);
          if (heading) headingPaint = literal;
          else if (literal) style.text = { color: literal };
          else delete style.text;
          origins[heading ? 'headerTextStyle.color' : 'style.text.color'] = at;
        }
        if (diagnostics.at(-1)?.severity === 'error') break;
      }
    }
  }
  if (border && !diagnostics.some(row => row.severity === 'error')) {
    let cursor = 2;
    if (border.value[cursor] === '[') {
      const close = border.value.indexOf(']', cursor);
      const modifier = border.value.slice(cursor + 1, close).toLowerCase();
      if (close < 0 || !lineStyles.has(modifier)) {
        report('text-syntax', border.offset + cursor, 'Invalid compact node border style.', 'Use ##[bold], ##[dashed] or ##[dotted].');
        return { style, heading: headingPaint, headerFill, origins, diagnostics };
      }
      style.line = modifier as Style['line'];
      origins['style.line'] = border.offset + cursor;
      cursor = close + 1;
    }
    const color = /^[a-z0-9]+/i.exec(border.value.slice(cursor))?.[0];
    if (color) {
      const hex = colorHex('#' + color);
      if (!hex) report('text-syntax', border.offset + cursor, 'Unknown compact node border color.', 'Use a CSS color name or RGB/RGBA hex.');
      else {
        style.color = hex;
        delete style.strokeGradient;
        delete origins['style.strokeGradient'];
      }
      origins['style.color'] = border.offset + cursor;
      cursor += color.length;
    }
    if (cursor < border.value.length && !diagnostics.some(row => row.severity === 'error')) report(
      'text-syntax', border.offset + cursor, 'Unexpected text after the final node paint.', 'Put the color immediately after the optional bracketed stroke.');
    if (!color && !style.line) report('text-node-paint-noop', border.offset, 'Empty compact border paint has no effect.',
      'Supply a color or [bold], [dashed] or [dotted].');
  }
  return { style, heading: headingPaint, headerFill, origins, diagnostics };
}

export function clearInlineNodePaint(node: DiagramNode, path: string, map: SourceMap): void {
  delete node.style;
  delete node.headerTextStyle;
  delete node.headerFillStyle;
  for (const field of ['style', 'headerTextStyle', 'headerFillStyle']) {
    const prefix = path + '.' + field;
    for (const key of Object.keys(map)) if (key === prefix || key.startsWith(prefix + '.')) delete map[key];
  }
}

export function applySourceStatePaint(
  node: DiagramNode, index: number, paint: PaintSource | undefined, composite: boolean,
  location: SourceLocation, map: SourceMap, lines: readonly string[],
): Diagnostic[] {
  const path = 'nodes.' + index;
  if (node.style !== undefined || node.headerTextStyle !== undefined) clearInlineNodePaint(node, path, map);
  if (!paint) return [];
  const result = readNodePaint(paint, location, node.kind === 'state');
  if (!result.diagnostics.some(row => row.severity === 'error')) {
    // PlantUML State, “Change state color and style (inline style)”.
    // A brace body admits a plain background, a leading line modifier
    // or compact ## border paint. In native 1.2026.8 the first clause
    // selects the composite declaration form.
    // https://plantuml.com/state-diagram
    const first = paint.fill?.value.slice(1).split(';', 1)[0] ?? '';
    const namedFirst = /^(?:back|header|line|text)(?=[:.])/i.test(first);
    const leadingLine = /^line\.(?:bold|dashed|dotted)(?=:|$)/i.test(first);
    if (composite && !paint.border && namedFirst && !leadingLine) {
      return [withSourceContext({
        severity: 'error', code: 'text-syntax', path: '$',
        location: { ...location, column: location.column + paint.fill!.offset },
        message: 'Composite state paint requires a background or leading line-style modifier.',
        hint: 'Write #aliceblue;line:blue, #line.dotted;line:blue or compact ## border syntax before the state block.',
      }, lines)];
    }
    node.style = result.style;
    if (result.heading !== undefined) node.headerTextStyle = { color: result.heading };
    for (const [key, offset] of Object.entries(result.origins)) map[path + '.' + key] = { ...location, column: location.column + offset };
  }
  return result.diagnostics.map(row => withSourceContext(row, lines));
}


/** PlantUML Class, “Change class color and style (inline style)”.
 * Classifier reopening replaces its inline paint. A named header
 * property affects only the independent first-compartment fill.
 * https://plantuml.com/class-diagram
 * https://plantuml.com/color */
export function applySourceClassifierPaint(
  node: DiagramNode, index: number, paint: PaintSource | undefined, location: SourceLocation, map: SourceMap, lines: readonly string[],
): Diagnostic[] {
  const path = 'nodes.' + index;
  clearInlineNodePaint(node, path, map);
  if (!paint) return [];
  if (node.kind === 'object' && (paint.border || paint.fill?.value.includes(';') || paint.fill?.value.includes(':'))) {
    const token = paint.fill ?? paint.border!;
    return [withSourceContext({
      severity: 'error', code: 'text-syntax', path: '$', location: { ...location, column: location.column + token.offset },
      message: 'Object source accepts a simple background on its declaration.',
      hint: 'Use #color after the object name, or canonical styles for more paint properties.',
    }, lines)];
  }
  const result = readNodePaint(paint, location, false, node.kind !== 'package' && node.interfaceNotation !== 'circle');
  if (!result.diagnostics.some(row => row.severity === 'error')) {
    node.style = result.style;
    if (result.headerFill !== undefined) node.headerFillStyle = { background: result.headerFill };
    for (const [key, offset] of Object.entries(result.origins))
      map[path + '.' + key] = { ...location, column: location.column + offset };
  }
  return result.diagnostics.map(row => withSourceContext(row, lines));
}
