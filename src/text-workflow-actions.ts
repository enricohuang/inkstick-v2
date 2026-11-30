import { activityStereotypeShapes, type ActivityShape } from './activity-shapes.js';
import type { SourceLocation } from './diagnostics.js';
import { readInlineDisplay, type InlineDisplay } from './text-display.js';

interface Modifier {
  value: string;
  location: SourceLocation;
  tight: boolean;
}

export interface WorkflowActionSource {
  text: string;
  index: number;
  display?: InlineDisplay;
  stereotype?: Modifier;
  colors?: Modifier[];
  shape?: Modifier & { value: ActivityShape };
}

const names = new Set<string>(activityStereotypeShapes);
const aliases = new Map<string, ActivityShape>([
  ['objectsignal', 'object-signal'], ['acceptevent', 'accept-event'],
  ['timeevent', 'time-event'], ['sendsignal', 'send-signal'],
]);

/**
 * PlantUML Activity “SDL” and “UML Shape” put stereotypes after the
 * terminating semicolon. Scan a complete suffix run before treating
 * angle brackets as modifiers. An incomplete run is caption data.
 * https://plantuml.com/activity-diagram-beta
 */
function splitActionSuffix(row: string, location: SourceLocation): { caption: string; modifiers: Modifier[] } {
  const modifiers: Modifier[] = [];
  let caption = row.trimEnd();
  while (caption.endsWith('>>')) {
    const open = caption.lastIndexOf('<<');
    if (open < 0) break;
    const raw = caption.slice(open + 2, -2);
    const value = raw.trim();
    if (!value || /[<>]/.test(value)) break;
    modifiers.push({
      value, tight: raw === value,
      location: { ...location, column: location.column + open + 2 + raw.length - raw.trimStart().length },
    });
    caption = caption.slice(0, open).trimEnd();
  }
  return { caption, modifiers: modifiers.reverse() };
}

function captureAction(raw: string, index: number, modifiers: Modifier[], mode: 'colon' | 'list'): WorkflowActionSource {
  const text = raw.replace(/<<([^<>]+)>>/g, (_, value: string) => `«${value}»`);
  const capture: WorkflowActionSource = { text, index };
  for (const modifier of modifiers) {
    if (modifier.value.startsWith('#')) {
      (capture.colors ??= []).push(modifier);
      continue;
    }
    capture.stereotype ??= modifier;
    const word = modifier.value.toLowerCase();
    const name = aliases.get(word) ?? word;
    if (mode === 'colon' && !capture.shape && names.has(name)) capture.shape = { ...modifier, value: name as ActivityShape };
  }
  // PlantUML Activity, “Emoji as action (with icon stereotype)”,
  // selects this view for the entire tight suffix. A spaced or
  // mixed suffix retains ordinary stereotype and paint handling.
  // https://plantuml.com/activity-diagram-beta
  const [only] = modifiers;
  if (modifiers.length === 1 && only?.tight && only.value.toLowerCase() === 'icon')
    capture.shape = { ...only, value: 'icon' };
  return capture;
}

export function readWorkflowAction(
  first: string, index: number, location: SourceLocation, lines: readonly string[],
): WorkflowActionSource | undefined {
  const body: string[] = [];
  let row = first;
  let rowLocation = location;
  for (; index < lines.length; index++) {
    const { caption, modifiers } = splitActionSuffix(row, rowLocation);
    if (caption.endsWith(';')) {
      body.push(caption.slice(0, -1));
      return captureAction(body.join('\n').trim(), index, modifiers, 'colon');
    }
    body.push(row);
    const next = lines[index + 1];
    if (next === undefined || /^@enduml$/i.test(next.trim())) return;
    row = next.trim();
    rowLocation = { line: index + 2, column: next.length - next.trimStart().length + 1 };
  }
}

export function isWorkflowListMarker(value: string): boolean {
  return value.startsWith('-') || value.startsWith('*');
}

/** PlantUML Activity, “Other simple action defined as a list”, consumes
 * one marker. Additional stars are caption markers and semicolons are
 * literal. A list row owns one vertex on its physical line.
 * https://plantuml.com/activity-diagram-beta */
export function readWorkflowListAction(
  value: string, index: number, location: SourceLocation,
): WorkflowActionSource | undefined {
  if (!isWorkflowListMarker(value)) return;
  const written = value.slice(1);
  const label = written.trimStart();
  const origin = { ...location, column: location.column + value.length - label.length };
  const { caption, modifiers } = splitActionSuffix(label, origin);
  const display = readInlineDisplay(caption, origin);
  return { ...captureAction(display.text, index, modifiers, 'list'), display };
}

export function workflowActionKind(type: 'activity' | 'flowchart', source: WorkflowActionSource) {
  if (type === 'flowchart') return 'process';
  return source.shape?.value === 'object' || source.shape?.value === 'object-signal' ? 'object-node' : 'action';
}
