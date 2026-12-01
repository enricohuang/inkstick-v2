import { withSourceContext, type Diagnostic } from './diagnostics.js';
import { sourceLines } from './text-source.js';

const pipeFormats = ['png', 'svg', 'atxt', 'utxt'] as const;
type PipeFormat = typeof pipeFormats[number];
const formatToken = /^([\t ]*)@@@format(?=$|[\t ])/;
const isPipeFormat = (value: string): value is PipeFormat => pipeFormats.some(format => format === value);

/** PlantUML Command line, “Standard Input & Output”, treats stdin as
 * an artifact transport. Strip its format rows before source parsing
 * and keep their original line positions, including CRLF and tabs.
 * Raw source can still be recovered from passive artifact metadata.
 * https://plantuml.com/command-line */
export function readCliPipeSource(source: string): { source: string; format?: PipeFormat; diagnostics: Diagnostic[] } {
  const physical = sourceLines(source);
  const chunks = source.split(/(\r\n|\r|\n)/);
  const diagnostics: Diagnostic[] = [];
  let format: PipeFormat | undefined;
  for (const [index, line] of physical.entries()) {
    const marker = formatToken.exec(line);
    if (!marker) continue;
    const requested = line.slice(marker[0].length).trim();
    const candidate = requested.toLowerCase();
    const single = /^\S+$/.test(requested);
    if (single && isPipeFormat(candidate)) format = candidate;
    else diagnostics.push(withSourceContext({
      severity: 'error', code: single ? 'text-unsupported' : 'text-syntax', path: '$',
      location: { line: index + 1, column: marker[1]!.length + 1 },
      message: single ? `Unsupported pipe format "${requested}".` : 'Expected @@@format followed by one output format.',
      hint: 'Use @@@format png, svg, atxt or utxt with render -. Other formats can be selected with --format.',
    }, physical));
    const chunk = index * 2;
    chunks[chunk] = chunks[chunk]!.replace(/[^\t \uFEFF]/g, ' ');
  }
  return { source: chunks.join(''), format, diagnostics };
}
