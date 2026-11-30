import type { SourceLocation } from './diagnostics.js';
import type { Style } from './model.js';
import { matchDisplaySyntax, readInlineDisplay, type InlineDisplay } from './text-display.js';
import { readSequenceBackground, type SequencePaintIssue } from './text-sequence-paints.js';

export const sequenceBoxClose = /^end\s*box$/i;

interface BoxTitle {
  caption: InlineDisplay;
  style?: Style;
  literalCaption?: SourceLocation;
}

// PlantUML Sequence, “Participants encompass”. A box can have a
// quoted or bare caption, a color without a caption, or neither.
// https://plantuml.com/sequence-diagram
// https://plantuml.com/color
export function readSequenceBoxTitle(line: string, origin: SourceLocation): BoxTitle | SequencePaintIssue | undefined {
  const directive = /^box(?:\s+|$)/i.exec(line);
  if (!directive) return;
  const offset = directive[0].length;
  const body = line.slice(offset);
  if (/^#\S+\s+\S/.test(body)) return {
    code: 'text-syntax', column: offset,
    message: 'A participant-box background color must follow its caption.',
    hint: 'Write box "Delivery" #lightblue, or box #lightblue without a caption.',
  };

  const quoted = matchDisplaySyntax(/^"(?:[^"\\]|\\.)*"/d, body)?.[0];
  const afterQuote = quoted === undefined ? '' : body.slice(quoted.length);
  const quotedCaption = quoted !== undefined && /^\s*(?:#\S+)?$/.test(afterQuote);
  const suffix = quotedCaption ? /^\s*(#\S+)$/.exec(afterQuote) : /(?:^|\s+)(#\S+)$/.exec(body);
  const token = suffix?.[1];
  const caption = quotedCaption ? quoted! : body.slice(0, suffix?.index).trimEnd();
  const captionAt = { ...origin, column: origin.column + offset };
  const display = readInlineDisplay(caption, captionAt, quotedCaption);
  let style: Style | undefined;
  if (token) {
    const read = readSequenceBackground(token, line.length - token.length);
    if ('message' in read) return read;
    style = { background: read.paint, fill: 'solid' };
  }
  if (display.alignment) style = { ...style, text: { alignment: display.alignment.value } };
  return {
    caption: display,
    ...(style && { style }),
    ...(!quotedCaption && body.startsWith('"') && { literalCaption: captionAt }),
  };
}
