import { SequenceAnchorNameSchema } from './model.js';

interface AnchorSyntaxIssue {
  message: string;
  hint: string;
  column: number;
  length?: number;
}

type AnchoredStatement =
  | { kind: 'message'; name: string; body: number }
  | { kind: 'duration'; from: string; to: string; toColumn: number; caption?: { text: string; column: number } };

const durationExample = 'Write {start} <-> {finish}: duration label.';

/** PlantUML Sequence, “Anchors and Duration”, attaches a brace name to
 * the sending row and reserves <-> for a separate display interval.
 * Keep scanner offsets in physical source units so model warnings can
 * point to each brace even after macro expansion.
 * https://plantuml.com/sequence-diagram */
export function readSequenceAnchorLine(source: string): AnchoredStatement | AnchorSyntaxIssue | undefined {
  if (source[0] !== '{') return;
  const skipSpace = (column: number) => source.length - source.slice(column).trimStart().length;
  const readName = (column: number): { name: string; next: number } | AnchorSyntaxIssue => {
    const close = source.indexOf('}', column + 1);
    if (close === -1) return {
      column, message: 'Unclosed sequence anchor.',
      hint: 'Close the name with }, for example {start} caller -> worker: request.',
    };
    const name = source.slice(column + 1, close);
    if (!SequenceAnchorNameSchema.safeParse(name).success) return {
      column: column + 1, length: Math.max(1, name.length), message: 'An anchor name uses letters, digits or underscores.',
      hint: 'Use a name such as start, phase_2 or 123; omit spaces and punctuation.',
    };
    return { name, next: skipSpace(close + 1) };
  };

  const first = readName(0);
  if ('message' in first) return first;
  const arrow = source[first.next];
  if (arrow !== '<' && arrow !== '-') return { kind: 'message', name: first.name, body: first.next };
  if (!source.startsWith('<->', first.next)) return {
    column: first.next, message: 'A duration annotation uses <-> between two anchors.',
    hint: durationExample + ' Message arrow colors and head variants do not apply to this source form.',
  };
  const toColumn = skipSpace(first.next + 3);
  if (source[toColumn] !== '{') return {
    column: toColumn, message: 'Expected the second named anchor.',
    hint: 'Use {start} <-> {finish}: duration label.',
  };
  const second = readName(toColumn);
  if ('message' in second) return second;
  if (second.next === source.length) return { kind: 'duration', from: first.name, to: second.name, toColumn };
  if (source[second.next] !== ':') return {
    column: second.next, message: 'Expected : followed by a duration label, or the end of the line.',
    hint: 'Put a colon after the second anchor, or omit the label.',
  };
  const column = skipSpace(second.next + 1);
  return { kind: 'duration', from: first.name, to: second.name, toColumn, caption: { text: source.slice(column), column } };
}
