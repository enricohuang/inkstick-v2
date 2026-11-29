import type { SequenceNumberingEvent } from './model.js';

type Argument = RegExpMatchArray & { index: number };
type NumberingFields = Partial<Record<'start' | 'increment' | 'field', number>>;

type NumberingIssue = {
  message: string;
  offset: number;
  hint: string;
  unsupported?: boolean;
};

function issue(message: string, offset: number, hint: string, unsupported = false): NumberingIssue {
  return { message, offset, hint, ...(unsupported && { unsupported }) };
}

/** PlantUML Sequence, “Message sequence numbering”. Lower the control into
 * the same ordered model used by JSON and builders, retaining the spelling
 * of arbitrarily large integer starts and each argument's physical offset.
 * https://plantuml.com/sequence-diagram */
export function readSequenceNumbering(source: string):
  { event: SequenceNumberingEvent; fields: NumberingFields } | NumberingIssue {
  const argumentsFound = [...source.matchAll(/\S+/g)] as Argument[];
  const first = argumentsFound[0];
  const command = first?.[0].toLowerCase();
  const fields: NumberingFields = {};
  let position = first ? 1 : 0;
  let event: SequenceNumberingEvent;
  if (command === 'stop' || first?.[0] === 'off') {
    event = { type: 'numbering', action: 'stop' };
  } else if (command === 'inc') {
    const field = argumentsFound[position++];
    const name = field?.[0].toUpperCase();
    if (name !== 'A' && name !== 'B') {
      return issue('autonumber inc expects A or B.', field?.index ?? source.length,
        'Use A for the first field or B for the second field.', field !== undefined);
    }
    event = { type: 'numbering', action: 'increment', field: name === 'A' ? 0 : 1 };
    fields.field = field!.index;
  } else {
    if (command === 'resume') {
      event = { type: 'numbering', action: 'resume' };
    } else {
      event = { type: 'numbering', action: 'start' };
      if (first?.[0].startsWith('"')) return needsFormat(first);
      if (first) {
        if (!/^\d+(?:[.;,:]\d+)*$/.test(first[0])) {
          return issue('Expected a starting integer or hierarchical number.', first.index, 'Use autonumber 7, or autonumber 2.1.1.');
        }
        event.start = first[0];
        fields.start = first.index;
      }
    }
    const increment = argumentsFound[position++];
    if (increment) {
      if (increment[0].startsWith('"')) return needsFormat(increment);
      const step = Number(increment[0]);
      if (!/^\d+$/.test(increment[0]) || !Number.isSafeInteger(step)) {
        return issue('The increment must be a nonnegative safe integer.', increment.index, 'Use an integer increment such as 1, 3 or 0.');
      }
      event.increment = step;
      fields.increment = increment.index;
    }
    const format = argumentsFound[position];
    if (format) {
      if (format[0].startsWith('"')) return needsFormat(format);
      return issue('Number formats must be double-quoted.', format.index, 'Use a format such as "[000]".');
    }
  }
  const excess = argumentsFound[position];
  if (excess) {
    return issue('Unexpected numbering argument.', excess.index,
      'Use autonumber START [INCREMENT] ["FORMAT"], stop, resume [INCREMENT] ["FORMAT"], or inc A/B.');
  }
  return { event, fields };
}

function needsFormat(argument: Argument): NumberingIssue {
  return issue('Quoted autonumber formats are outside the supported Sequence text subset.', argument.index,
    'Use an integer start and optional increment, or use a hierarchical start such as 2.1.1.', true);
}
