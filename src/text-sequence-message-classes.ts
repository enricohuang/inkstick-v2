interface ClassIssue {
  message: string;
  hint: string;
  offset: number;
  expected?: string[];
}

export interface MessageClasses {
  start: number;
  end: number;
  names: string[];
  offsets: number[];
}

/** PlantUML “Style (or CSS like style)”, “Adding user defined style
 * targets (stereotype)”. A trailing group classifies the written message
 * for painting. It does not add an applied stereotype to either Lifeline.
 * Keep the order and UTF-16 source spans for the drawing rule cascade.
 * https://plantuml.com/style-evolution
 * https://plantuml.com/sequence-diagram */
export function readSequenceMessageClasses(source: string, start: number): MessageClasses | ClassIssue {
  const names: string[] = [], offsets: number[] = [];
  let end = start, empty: number | undefined;
  while (source.startsWith('<<', end)) {
    const opening = end;
    const content = opening + 2;
    const close = source.indexOf('>>', content + Number(source[content] === '<'));
    if (close === -1) return { message: 'Unclosed relationship stereotype group.',
      hint: 'Close the link selector with >> before its caption.', offset: opening, expected: ['>>'] };
    end = close + 2;
    while (source[end] === '>') end++;
    if (source[content] !== '<' && source.slice(content, close).includes('<<')) {
      const trailingClose = source.indexOf('>>', end);
      const nextOpen = source.indexOf('<<', end);
      if (trailingClose >= 0 && (nextOpen === -1 || trailingClose < nextOpen)) {
        end = trailingClose + 2;
        while (source[end] === '>') end++;
      }
    }
    const raw = source.slice(content, end - 2);
    if (raw.length === 0) empty = opening;
    names.push(raw.replace(/^ | $/g, ''));
    offsets.push(content + Number(raw.startsWith(' ')));
    if (names.length > 64) return { message: 'Relationship stereotype groups exceed the 64-class limit.',
      hint: 'Use at most 64 link style classes or split the diagram.', offset: opening };
    end = source.length - source.slice(end).trimStart().length;
    const next = source.indexOf('<<', end);
    if (next > end && source[end] !== ':') end = next;
  }
  if (names.length === 1 && empty !== undefined) return { message: 'A standalone empty relationship stereotype is malformed.',
    hint: 'Omit <<>> or use a nonempty link style class; empty groups are admitted in a list.', offset: empty };
  return { start, end, names, offsets };
}
