import { counterSymbols } from './counter-symbols.js';
import type { Diagnostic } from './diagnostics.js';
import { fontReferences } from './fonts.js';
import { createRichTextContext, parseRichText, RichTextError, serializeRichRuns } from './rich-text.js';
import type { Message, SequenceDiagram, SequenceEvent, SequenceOperand } from './model.js';
import { compileCounterFormat, NumberFormatError } from './sequence-number-format.js';

interface MessageNumber {
  value: number | string;
  label: string;
  prefix: string;
}

const safeInteger = BigInt(Number.MAX_SAFE_INTEGER);

/** PlantUML Sequence, “Message sequence numbering”. The counter follows
 * the authored event order, including all operands and logical pages.
 * Guards and participant lifetimes do not advance or reset the counter.
 * https://plantuml.com/sequence-diagram */
export function resolveSequenceNumbering(diagram: SequenceDiagram) {
  const numbers = new Map<Message, MessageNumber>();
  const captions = new Map<SequenceEvent, string>();
  const secondaryLabels = new Map<SequenceEvent, string>();
  const guards = new Map<SequenceOperand, string>();
  const diagnostics: Diagnostic[] = [];
  let symbols: ReturnType<typeof counterSymbols>;
  try {
    symbols = counterSymbols(diagram.numberingFormat);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    diagnostics.push({ severity: 'error', code: 'numbering-locale', path: 'numberingFormat.locale',
      message: error.message, hint: 'Use a BCP 47 locale such as de-DE and an optional three-letter currency code.' });
    return { numbers, captions, secondaryLabels, guards, diagnostics };
  }
  let fields = [1n];
  let delimiters: string[] = [];
  let step = 1n;
  let started = diagram.numbering;
  let visible = started;
  let last = '';
  const allEvents = diagram.numberingText === 'all-events';
  let formatter: ReturnType<typeof compileCounterFormat> | undefined;

  const fontNames = diagram.textFormat === 'creole' ? fontReferences(diagram.fonts, diagram.fontAliases) : undefined;
  const displayPrefix = (label: string): string => {
    if (!fontNames) return label;
    // PlantUML Sequence's “Message sequence numbering” allows open HTML
    // tags in a number format. Resolve and close their styles before
    // appending the message, which has its own Creole caption scope.
    // https://plantuml.com/sequence-diagram
    try {
      const number = parseRichText(label, createRichTextContext(name => fontNames.has(name.toLowerCase())));
      return number.marked ? serializeRichRuns(number.runs) : label;
    } catch (error) {
      if (!(error instanceof RichTextError)) throw error;
      return label;
    }
  };

  const readFormat = (pattern: string | undefined, path: string): typeof formatter => {
    if (pattern === undefined) return;
    try {
      return compileCounterFormat(pattern, symbols);
    } catch (error) {
      if (!(error instanceof NumberFormatError)) throw error;
      diagnostics.push({
        severity: 'error', code: error.unsupported ? 'numbering-format-unsupported' : 'numbering-format',
        path: path + '.format', message: error.message,
        hint: error.unsupported ? 'Use a documented DecimalFormat digit/affix pattern.'
          : 'Use #/0 digits, grouping/fraction zeros, E followed by exponent zeros, and single-quoted literals. Quote special characters inside rich tag attributes.',
      });
    }
  };


  const substitute = (caption: string): string => {
    // PlantUML Sequence “Message sequence numbering” uses the last
    // displayed count. The exact lowercase bold tags of a number are
    // presentation of its prefix. Other markup follows caption scope.
    // A callback keeps replacement metacharacters in the count literal.
    // https://plantuml.com/sequence-diagram
    const value = fontNames ? last.replace(/<\/?b>/g, '') : last;
    return caption.replaceAll('%autonumber%', () => value);
  };

  const visit = (events: readonly SequenceEvent[], parent: string, depth: number): void => {
    if (depth > 20) return;
    for (const [index, event] of events.entries()) {
      const path = `${parent}.${index}`;
      if (event.type === 'numbering') {
        if (event.action === 'start') {
          const start = String(event.start ?? 1);
          fields = start.split(/[.;,:]/).map(value => BigInt(value));
          delimiters = start.match(/[.;,:]/g) ?? [];
          step = BigInt(event.increment ?? 1);
          formatter = readFormat(event.format, path);
          started = visible = true;
        } else if (event.action === 'stop') {
          visible = false;
        } else if (!started) {
          diagnostics.push({
            severity: 'error', code: 'numbering-context', path,
            message: 'Numbering must start before it can resume or increment.',
            hint: 'Use a numbering start event or autonumber before this control.',
          });
        } else if (event.action === 'resume') {
          visible = true;
          if (event.increment !== undefined) step = BigInt(event.increment);
          if (event.format !== undefined) formatter = readFormat(event.format, path);
        } else if (event.field >= fields.length) {
          diagnostics.push({
            severity: 'error', code: 'numbering-field', path: `${path}.field`,
            message: 'The requested numbering field does not exist.',
            hint: `Use a start with at least ${event.field + 1} integer fields.`,
          });
        } else {
          // PlantUML's field increments edit the next count. They also
          // reset every following field to one, including during a pause.
          fields[event.field] = fields[event.field]! + 1n;
          fields.fill(1n, event.field + 1);
        }
      } else if (event.type === 'message' && visible) {
        // Emit an exact string for hierarchical counts and for scalars
        // above the safe integer range. Only messages advance the last field.
        const exact = fields.map((field, index) =>
          (index === 0 ? '' : delimiters[index - 1]!) + field.toString()).join('');
        const scalar = fields.length === 1;
        const value = scalar && fields[0]! <= safeInteger ? Number(fields[0]) : exact;
        const label = scalar ? formatter ? formatter(fields[0]!) : symbols.numeric(exact) : exact;
        last = label;
        const prefix = scalar && formatter ? displayPrefix(label) : label;
        numbers.set(event, { value, label, prefix: prefix + (scalar && !formatter ? '. ' : ' ') });
        const trailingField = fields.length - 1;
        fields[trailingField] = fields[trailingField]! + step;
      }
      const expands = event.type === 'message' ? event.numberInterpolation !== false : event.type === 'note' || allEvents;
      if (expands && 'label' in event && event.label?.includes('%autonumber%')) {
        captions.set(event, substitute(event.label));
      }
      if (event.type === 'group') {
        if (allEvents && event.secondaryLabel?.includes('%autonumber%')) {
          secondaryLabels.set(event, substitute(event.secondaryLabel));
        }
        visit(event.events, path + '.events', depth + 1);
      } else if (event.type === 'fragment') {
        // The Inkstick opt-in gives each heading the value at the point
        // where the reader enters it, before any message in that operand.
        for (const [branch, operand] of event.operands.entries()) {
          if (allEvents && operand.guard?.includes('%autonumber%')) guards.set(operand, substitute(operand.guard));
          visit(operand.events, `${path}.operands.${branch}.events`, depth + 1);
        }
      }
    }
  };

  visit(diagram.events, 'events', 0);
  return { numbers, captions, secondaryLabels, guards, diagnostics };
}
