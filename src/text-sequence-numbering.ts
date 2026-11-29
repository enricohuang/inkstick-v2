import type { SequenceNumberingEvent } from './model.js';
import { compileCounterFormat, NumberFormatError } from './sequence-number-format.js';

type Argument = { value: string; offset: number; displayColumns?: number[][] };
type NumberingFields = Partial<Record<'start' | 'increment' | 'field' | 'format', number>>;

type NumberingIssue = {
  message: string;
  offset: number;
  hint: string;
  unsupported?: boolean;
};

type NumberingControl = { event: SequenceNumberingEvent; fields: NumberingFields; displayColumns?: number[][] };

function issue(message: string, offset: number, hint: string, unsupported = false): NumberingIssue {
  return { message, offset, hint, ...(unsupported && { unsupported }) };
}

function formatColumns(raw: string, offset: number): number[][] {
  const columns: number[][] = [[]];
  let carriage = false;
  // The JSON decoder already checked each escape. Each ordinary UTF-16
  // unit or entire escape contributes one display column and origin.
  for (const token of raw.slice(1, -1).matchAll(/\\(?:u[\da-f]{4}|.)|[\s\S]/gi)) {
    const unit = token[0].startsWith('\\') ? JSON.parse('"' + token[0] + '"') as string : token[0];
    if (unit === '\n' || unit === '\r') {
      if (!(unit === '\n' && carriage)) columns.push([]);
    } else columns.at(-1)!.push(offset + 1 + token.index);
    carriage = unit === '\r';
  }
  return columns;
}

function readArguments(source: string): Argument[] | NumberingIssue {
  const args: Argument[] = [];
  let cursor = 0;
  while (cursor < source.length) {
    if (/\s/.test(source[cursor]!)) {
      cursor++;
      continue;
    }
    const rest = source.slice(cursor);
    if (rest[0] === '"') {
      const token = /^"(?:[^"\\]|\\.)*"/.exec(rest)?.[0];
      if (!token) return issue('Unclosed number format.', cursor, 'Add a closing double quote.');
      let value: string;
      try {
        value = JSON.parse(token) as string;
      } catch {
        return issue('Invalid quoted number format.', cursor, 'Use JSON escapes inside the double-quoted format.');
      }
      args.push({ value, offset: cursor, displayColumns: formatColumns(token, cursor) });
      cursor += token.length;
      if (cursor < source.length && !/\s/.test(source[cursor]!)) {
        return issue('Numbering arguments need spaces between them.', cursor,
          'Separate the start, increment and quoted format with spaces.');
      }
    } else {
      const value = /^\S+/.exec(rest)![0];
      args.push({ value, offset: cursor });
      cursor += value.length;
    }
  }
  return args;
}

/** PlantUML Sequence, “Message sequence numbering”. Lower the control into
 * the same ordered model used by JSON and builders, retaining the spelling
 * of arbitrarily large integer starts and each argument's physical offset.
 * https://plantuml.com/sequence-diagram */
export function readSequenceNumbering(source: string): NumberingControl | NumberingIssue {
  const args = readArguments(source);
  if (!Array.isArray(args)) return args;
  const first = args[0];
  const command = first && !first.displayColumns ? first.value.toLowerCase() : undefined;
  const fields: NumberingFields = {};
  let position = command === undefined ? 0 : 1;
  let event: SequenceNumberingEvent;
  let displayColumns: number[][] | undefined;
  if (command === 'stop' || (command === 'off' && first!.value === 'off')) {
    event = { type: 'numbering', action: 'stop' };
  } else if (command === 'inc') {
    const field = args[position++];
    const name = field && !field.displayColumns ? field.value.toUpperCase() : undefined;
    if (name !== 'A' && name !== 'B') {
      return issue('autonumber inc expects A or B.', field?.offset ?? source.length,
        'Use A for the first field or B for the second field.', field !== undefined);
    }
    event = { type: 'numbering', action: 'increment', field: name === 'A' ? 0 : 1 };
    fields.field = field!.offset;
  } else {
    if (command === 'resume') {
      event = { type: 'numbering', action: 'resume' };
    } else {
      event = { type: 'numbering', action: 'start' };
      if (first && !first.displayColumns) {
        if (!/^\d+(?:[.;,:]\d+)*$/.test(first.value)) {
          return issue('Expected a starting integer or hierarchical number.', first.offset,
            'Use autonumber 7, or autonumber 2.1.1.');
        }
        event.start = first.value;
        fields.start = first.offset;
      }
    }

    const increment = args[position];
    if (increment && !increment.displayColumns) {
      const step = Number(increment.value);
      if (!/^\d+$/.test(increment.value) || !Number.isSafeInteger(step)) {
        return issue('The increment must be a nonnegative safe integer.', increment.offset,
          'Use an integer increment such as 1, 3 or 0.');
      }
      event.increment = step;
      fields.increment = increment.offset;
      position++;
    }

    const format = args[position];
    if (format) {
      if (!format.displayColumns) return issue('Number formats must be double-quoted.', format.offset, 'Use a format such as "[000]".');
      try {
        compileCounterFormat(format.value);
      } catch (error) {
        if (!(error instanceof NumberFormatError)) throw error;
        return issue(error.message, format.offset,
          'Use 0/# digits, grouping/fraction zeros, E followed by exponent zeros, and single-quoted literals. Quote special characters in rich tag attributes.',
          error.unsupported);
      }
      event.format = format.value;
      fields.format = format.offset;
      displayColumns = format.displayColumns;
      position++;
    }
  }
  const excess = args[position];
  if (excess) {
    return issue('Unexpected numbering argument.', excess.offset,
      'Use autonumber START [INCREMENT] ["FORMAT"], stop, resume [INCREMENT] ["FORMAT"], or inc A/B.');
  }
  return { event, fields, ...(displayColumns && { displayColumns }) };
}
