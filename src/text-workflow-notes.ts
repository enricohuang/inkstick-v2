import type { Diagnostic, SourceLocation } from './diagnostics.js';
import { withSourceContext } from './diagnostics.js';
import { readDisplayBody, readInlineDisplay, type InlineDisplay } from './text-display.js';

const noteLead = /^(floating\s+)?note(?=\s|:|$)/i;
const sideWord = /^(left|right|top|bottom)(?=\s|:|$)/i;
export const workflowNoteCloser = /^end\s*note$/i;
export const workflowNoteWord = (text: string): boolean => noteLead.test(text);

/** A note header can appear before the first Activity instruction.
 * Skip its display body during syntax detection. PlantUML Activity,
 * “Notes”, gives the inline and multiline source forms.
 * https://plantuml.com/activity-diagram-beta#f4c6f851b00d5518 */
export function bareWorkflowNoteBlock(value: string): boolean {
  return /^(?:floating\s+)?note$/i.test(value);
}

interface WorkflowNote {
  end: number;
  floating: boolean;
  side?: 'left' | 'right';
  caption: string;
  rows: InlineDisplay[];
}

export function readWorkflowNote(
  lines: readonly string[], index: number, value: string, at: SourceLocation,
): WorkflowNote | Diagnostic | undefined {
  const lead = noteLead.exec(value);
  if (!lead) return;
  let offset = lead[0].length;
  const skipSpaces = () => { offset += value.slice(offset).length - value.slice(offset).trimStart().length; };
  const location = () => ({ ...at, column: at.column + offset });
  const fail = (message: string, hint: string, code = 'text-syntax', origin = location()) =>
    withSourceContext({ severity: 'error', code, path: '$', message, hint, location: origin }, lines);
  skipSpaces();
  const side = sideWord.exec(value.slice(offset))?.[1]?.toLowerCase();
  if (side === 'top' || side === 'bottom') return fail('Activity text uses left and right note sides.',
    'Use note left/right in text, or a canonical attachment with top or bottom placement.', 'text-unsupported');
  if (side) {
    offset += side.length;
    skipSpaces();
  }
  const floating = Boolean(lead[1]);
  if (value[offset] === ':') {
    offset++;
    skipSpaces();
    const display = readInlineDisplay(value.slice(offset), location(), false, 'note-inline');
    return { end: index, floating, side: side as WorkflowNote['side'], caption: display.text, rows: [display] };
  }
  if (offset !== value.length)
    return fail('Malformed Activity note header.', 'Write note left: text, or put the body on following lines and close with end note.');
  const body: { raw: string; line: number }[] = [];
  for (let end = index + 1; end < lines.length; end++) {
    const raw = lines[end]!;
    if (workflowNoteCloser.test(raw.trim())) {
      const rows = readDisplayBody(body, 'note-body');
      return { end, floating, side: side as WorkflowNote['side'], caption: rows.map(row => row.text).join('\n'), rows };
    }
    if (/^@enduml$/i.test(raw.trim())) break;
    body.push({ raw, line: end + 1 });
  }
  return fail('Unclosed Activity note.', 'Close the note with end note.', 'text-syntax', at);
}
