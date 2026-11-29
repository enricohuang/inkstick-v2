import { sourceIdentity } from './text-source.js';

export const participantIdentifier = '[A-Za-z_][A-Za-z0-9_-]*';
const identifier = new RegExp('^' + participantIdentifier);
const displayName = /^[\p{L}\p{M}\p{N}_.@]+/u;
const quotedName = /^"(?:[^"\\]|\\.)*"/;

/** PlantUML Sequence, “Declaring participant on multiline”.
 * Only a bare participant declaration opens a display block. Its captions
 * can look like source commands, so family inference uses this boundary too.
 * https://plantuml.com/sequence-diagram#declaring-participant-on-multiline */
export function sequenceParticipantHeaderBracket(line: string): number | undefined {
  if (!line.endsWith('[') || line.endsWith('[[')) return;
  const keyword = /^participant\s+/i.exec(line);
  if (!keyword) return;
  const body = line.slice(keyword[0].length, -1);
  const name = displayName.exec(body)?.[0];
  if (!name) return;
  // A paint token consumes adjacent punctuation. Leave a joined bracket
  // on that token so the declaration reader can report an invalid color.
  if (!body.endsWith(']]') && !body.endsWith('>>') && /#[^\s]*$/.test(body)) return;
  const tail = body.slice(name.length).trimStart();
  if (!tail || /^(?:<<|\[\[|#|order\s)/i.test(tail)) return line.length - 1;
}

export interface SequenceParticipantToken {
  name: string;
  quoted: boolean;
  column: number;
  token: string;
  end: number;
}

/** PlantUML Sequence, “Use non-letters in participants”. Side notes and
 * execution statements accept display names alongside ordinary aliases.
 * Keep the authored spelling for caption escapes and physical columns.
 * https://plantuml.com/sequence-diagram */
export function readSequenceParticipant(line: string, column: number, display = false): SequenceParticipantToken |
  { column: number; message: string; hint: string } {
  const quoted = line[column] === '"';
  const token = (quoted ? quotedName : display ? displayName : identifier).exec(line.slice(column))?.[0];
  const name = token && sourceIdentity(token);
  if (display && quoted && !name) return token ? {
    column, message: 'Participant names cannot be empty.',
    hint: 'Supply a participant name, or omit the endpoint entirely for a boundary message.',
  } : {
    column, message: 'Unclosed quoted name.', hint: 'Add a closing double quote on this line.',
  };
  if (!token || !name) return {
    column, message: 'Expected a participant ID or a double-quoted name.',
    hint: 'Use a stable ID such as service, or a quoted display name such as "Payment API".',
  };
  return { name, column, quoted, token, end: column + token.length };
}
