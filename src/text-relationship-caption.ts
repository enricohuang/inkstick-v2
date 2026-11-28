import type { SourceLocation } from './diagnostics.js';
import { structuralDisplay, type StructuralDisplay } from './text-structural-ends.js';

interface RelationshipCaption {
  label: StructuralDisplay;
  left?: StructuralDisplay;
  right?: StructuralDisplay;
  semanticText: string;
  direction?: { end: 'source' | 'target'; location: SourceLocation };
}

/** PlantUML “Label on relations” puts the relationship name after the
 * colon. An explicit arrow-end label wins over the alternate quoted
 * spelling. Locating the quoted ranges before decoding display escapes
 * keeps each endpoint on its own physical source token.
 * https://plantuml.com/class-diagram#label-on-relations */
export function readRelationshipCaption(raw: string, location: SourceLocation, separateEnds: boolean): RelationshipCaption {
  const quotes: number[] = [];
  if (separateEnds) for (let index = 0; index < raw.length && quotes.length < 5; index++)
    if (raw[index] === '"') quotes.push(index);
  const [first = -1, second = -1, third = -1, fourth = -1] = quotes;
  const display = (start: number, end: number) => structuralDisplay(raw.slice(start, end), { ...location, column: location.column + start });
  let start = 0, end = raw.length;
  let left: StructuralDisplay | undefined, right: StructuralDisplay | undefined;
  if (quotes.length === 4 && first === 0 && fourth === raw.length - 1 &&
    second > 1 && third - second > 1 && fourth - third > 1) {
    left = display(1, second);
    right = display(third + 1, fourth);
    start = second + 1;
    end = third;
  } else if (quotes.length === 2 && first === 0 && second > 1 && second < raw.length - 1) {
    left = display(1, second);
    start = second + 1;
  } else if (quotes.length === 2 && first > 0 && second === raw.length - 1 && second - first > 1) {
    right = display(first + 1, second);
    end = first;
  }
  let keywordText: string | undefined;
  if (left || right) {
    while (start < end && /\s/.test(raw[start]!)) start++;
    while (end > start && /\s/.test(raw[end - 1]!)) end--;
  } else {
    // A whole caption consumes at most two outer quote pairs. Extra pairs
    // belong to the Creole caption, including its monospaced spelling.
    for (let count = 0; count < 2 && end - start > 1; count++) {
      const open = raw[start], close = raw[end - 1];
      if (open !== '"' || close !== '"') {
        if (open !== '«' || close !== '»') break;
        keywordText ??= raw.slice(start, end);
      }
      start++;
      end--;
    }
  }
  const label = display(start, end);
  const direction = readNameDirection(label);
  const semanticText = keywordText ?? label.text;
  label.text = label.text
    .replace(/\[\[[^\]\r\n]*\]\]|<\/?[a-z][^<>]*>|<<([^<>\r\n]+)>>/gi,
      (token, stereotype: string | undefined) => stereotype === undefined ? token : '«' + (stereotype.trim() || ' ') + '»');
  return { label, semanticText, ...(left && { left }), ...(right && { right }), ...(direction && { direction }) };
}

/** PlantUML “Label on relations” uses a separated < or > beside the
 * name. Later display rows remain literal. Direction is lexical at
 * this point and is mapped to the owning edge's semantic ends.
 * https://plantuml.com/class-diagram#label-on-relations */
function readNameDirection(display: StructuralDisplay): RelationshipCaption['direction'] {
  const rows = display.text.split(/\r\n|\r|\n/);
  const first = rows[0]!;
  const initial = first[0], final = first.at(-1);
  const isMarker = (value: string | undefined) => value === '<' || value === '>';
  let index: number | undefined;
  if (isMarker(initial) && (first.length === 1 || /\s/.test(first[1]!))) index = 0;
  else if (isMarker(final) && first.length > 1 && /\s/.test(first.at(-2)!)) index = first.length - 1;
  if (index === undefined) {
    display.text = rows.join('\n');
    return;
  }
  const location = { ...display.location, column: display.columns[0]![index] ?? display.location.column + index };
  const end = first[index] === '>' ? 'target' : 'source';
  const withoutMarker = first.slice(0, index) + first.slice(index + 1);
  const leading = withoutMarker.length - withoutMarker.trimStart().length;
  rows[0] = withoutMarker.trim();
  const columns = display.columns[0]!;
  columns.splice(index, 1);
  display.rows[0] = { ...display.location, column: columns[leading] ?? display.location.column };
  display.text = rows.join('\n');
  return { end, location };
}
