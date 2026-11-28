import type { Diagnostic, SourceLocation } from './diagnostics.js';
import { TextWidthsSchema, type TextWidths } from './text-widths.js';

export const svgSizePragma = /^!pragma\s+svgsize(?:\s+(.*))?$/id;

interface Sample {
  target: string;
  widthLocation: SourceLocation;
  targetLocation: SourceLocation;
  table: TextWidths;
}

function note(message: string, location: SourceLocation, code = 'text-style-noop', hint?: string): Diagnostic {
  const warning = code === 'text-style-noop';
  return { severity:warning ? 'warning' : 'error', code, location,
    path:warning ? 'exportOptions.svg' : '$', message, ...(hint && {hint}) };
}

/** PlantUML SVG, “Using the svgSize Pragma Directive”. The source
 * spelling uses ordinary spaces between the two words. Quoted spellings
 * are literal samples. Convert only the uppercase Unicode escape form.
 * https://plantuml.com/svg */
export function readSvgWidthPragma(statement: string, start: SourceLocation, current?: TextWidths): {
  sample?: Sample; diagnostic?: Diagnostic;
} | undefined {
  const command = svgSizePragma.exec(statement);
  if (!command) return;
  const raw = command[1] ?? '';
  const targetLocation = { ...start, column:start.column + (command.indices![1]?.[0] ?? statement.length) };
  if (!raw) return { diagnostic:note('svgSize needs a target and width sample.', targetLocation,
    'text-syntax', 'Write !pragma svgSize <U+03A9> XX.') };

  const [first, second, extra] = raw.matchAll(/[^ ]+/g);
  if (!second) return { diagnostic:note('svgSize without a space-separated sample has no native effect.', targetLocation) };
  let target = first![0];
  if (target.startsWith('<U+')) {
    const digits = target.slice(3,-1);
    if (!target.endsWith('>') || !/^[\da-fA-F]{1,6}$/.test(digits)) return {
      diagnostic:note('Malformed Unicode svgSize targets have no native glyph-width effect.', targetLocation),
    };
    const point = Number.parseInt(digits,16);
    if (point < 0x20 || point > 0x10ffff || point >= 0xd800 && point <= 0xdfff || point === 0xfffe || point === 0xffff)
      return { diagnostic:note('This svgSize target is not printable Unicode and has no glyph-width effect.', targetLocation) };
    target = String.fromCodePoint(point);
  }
  const checked = TextWidthsSchema.safeParse({ ...current, [target]:second[0] });
  if (!checked.success) return { diagnostic:note('This SVG width table exceeds the supported printable-text bounds.', targetLocation,
    'text-unsupported', 'Use up to 512 printable targets and samples of at most 512 characters.') };
  const location = (offset: number) => ({ ...targetLocation, column:targetLocation.column + offset });
  return {
    sample:{target,targetLocation,widthLocation:location(second.index),table:checked.data},
    ...(extra && {diagnostic:note('svgSize consumes only the first width-sample word; remaining words have no native effect.', location(extra.index))}),
  };
}
