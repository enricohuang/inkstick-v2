import { counterSymbols, type CounterSymbols } from './counter-symbols.js';

interface Token {
  character: string;
  quoted: boolean;
}

interface DigitPattern {
  prefix: string;
  suffix: string;
  minimumInteger: number;
  maximumInteger: number;
  minimumFraction: number;
  maximumFraction: number;
  exponentDigits?: number;
  groupSize: number;
  decimalPoint: boolean;
  scale: bigint;
}

export class NumberFormatError extends Error {
  constructor(message: string, readonly unsupported = false) {
    super(message);
  }
}

function readTokens(pattern: string): Token[] {
  const tokens: Token[] = [];
  let quoted = false;
  for (let index = 0; index < pattern.length; index++) {
    const character = pattern[index]!;
    if (character !== "'") tokens.push({ character, quoted });
    else if (pattern[index + 1] === "'") {
      tokens.push({ character, quoted: true });
      index++;
    } else quoted = !quoted;
  }
  if (quoted) throw new NumberFormatError('Unclosed single-quoted literal in the number format.');
  return tokens;
}

function isDigitToken(token: Token): boolean {
  return !token.quoted && '0#.,'.includes(token.character);
}

function literal(tokens: readonly Token[]): string {
  return tokens.map(token => token.character).join('');
}

function formatAffix(tokens: readonly Token[], symbols: CounterSymbols): string {
  let text = '';
  const localized: Readonly<Record<string, string>> = {
    '%': symbols.percent, '‰': symbols.perMille, '-': symbols.minus,
  };
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index]!;
    if (token.quoted) text += token.character;
    else if (token.character !== '¤') text += localized[token.character] ?? token.character;
    else {
      const next = tokens[index + 1];
      // A doubled currency symbol stands for the ISO currency code.
      if (next?.character === '¤' && !next.quoted) {
        text += symbols.currency;
        index++;
      } else text += symbols.currencySymbol;
    }
  }
  return text;
}

function readDigitPattern(tokens: Token[], symbols: CounterSymbols): DigitPattern {
  let begin = tokens.findIndex(isDigitToken);
  if (begin === -1) begin = tokens.length;
  let end = begin;
  while (end < tokens.length && (isDigitToken(tokens[end]!) || (!tokens[end]!.quoted && tokens[end]!.character === 'E'))) end++;
  if (end > begin && tokens[end - 1]!.character === 'E') {
    throw new NumberFormatError('An exponent must be followed immediately by one or more zeros.');
  }
  const after = tokens.slice(end);
  // DecimalFormat counts digit markers in unquoted suffixes. Quoting
  // punctuation and digits in an affix keeps their spelling intact.
  const markerText = literal(tokens.slice(begin, end)) + literal(after.filter(isDigitToken));
  const number = markerText || '#';
  const parts = /^([#0,]*)(?:\.([#0]*))?(?:E(0+))?$/.exec(number);
  if (!parts || !/[0#]/.test(number)) {
    throw new NumberFormatError('Use one digit pattern and an exponent followed by one or more zeros.');
  }
  const integer = parts[1]!;
  const fraction = parts[2];
  const exponentDigits = parts[3]?.length;
  const digits = integer.replaceAll(',', '');
  if (!/^#*0*$/.test(digits) || !/^0*#*$/.test(fraction ?? '')
    || integer.startsWith(',') || integer.endsWith(',') || integer.includes(',,')) {
    throw new NumberFormatError('Optional integer digits must precede mandatory digits; optional fraction digits must follow them.');
  }
  const prefix = tokens.slice(0, begin);
  const suffix = after.filter(token => !isDigitToken(token));
  const multiplier = [...prefix, ...suffix].filter(token => !token.quoted && '%‰'.includes(token.character));
  if (multiplier.length > 1) throw new NumberFormatError('Use at most one percent or per-mille multiplier.');

  let minimumInteger = digits.length - digits.replaceAll('0', '').length;
  let minimumFraction = (fraction?.match(/0/g) ?? []).length;
  if (!minimumInteger && !minimumFraction && (exponentDigits === undefined || fraction !== undefined)) {
    if (digits) minimumInteger = 1;
    else minimumFraction = 1;
  }
  const separator = integer.lastIndexOf(',');
  const groupSize = separator < 0 ? 0 : integer.length - separator - 1;
  const scale = multiplier[0]?.character === '%' ? 100n : multiplier[0]?.character === '‰' ? 1000n : 1n;
  return {
    prefix: formatAffix(prefix, symbols), suffix: formatAffix(suffix, symbols), minimumInteger, maximumInteger: digits.length,
    minimumFraction, maximumFraction: fraction?.length ?? 0, groupSize, decimalPoint: fraction === '', scale,
    ...(exponentDigits !== undefined && { exponentDigits }),
  };
}

function groupDigits(digits: string, groupSize: number): string {
  if (!groupSize) return digits;
  const groups: string[] = [];
  for (let end = digits.length; end > 0; end -= groupSize) {
    groups.push(digits.slice(Math.max(0, end - groupSize), end));
  }
  return groups.reverse().join(',');
}

/** Java SE 21 DecimalFormat, “Scientific Notation” and “Rounding”.
 * Half-even rounding can move the decimal point into the next exponent,
 * so derive the exponent only after rounding the exact significant digits.
 * https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/text/DecimalFormat.html#scientific-notation */
function scientificDigits(value: bigint, pattern: DigitPattern, exponentDigits: number): string {
  const precision = Math.max(1, pattern.maximumInteger + pattern.maximumFraction);
  const discarded = value.toString().length - precision;
  let rounded = value;
  if (discarded > 0) {
    const divisor = 10n ** BigInt(discarded);
    const kept = value / divisor;
    const twiceRemainder = 2n * (value % divisor);
    const roundUp = twiceRemainder > divisor || (twiceRemainder === divisor && kept % 2n === 1n);
    rounded = (kept + BigInt(roundUp)) * divisor;
  }

  const digits = rounded.toString();
  const engineering = pattern.maximumInteger > 1 && pattern.maximumInteger > pattern.minimumInteger;
  const minimumInteger = engineering ? 1 : pattern.minimumInteger;
  let exponent = 0;
  if (value !== 0n) {
    exponent = engineering ? Math.floor((digits.length - 1) / pattern.maximumInteger) * pattern.maximumInteger
      : digits.length - minimumInteger;
  }
  const boundary = digits.length - exponent;
  const whole = value === 0n ? '' : digits.slice(0, Math.max(0, boundary)).padEnd(boundary, '0');
  const integer = whole.padStart(minimumInteger, '0');
  const minimumFraction = Math.max(0, pattern.minimumInteger + pattern.minimumFraction - integer.length);
  const fractionalDigits = ('0'.repeat(Math.max(0, -boundary)) + digits.slice(Math.max(0, boundary)))
    .replace(/0+$/, '').padEnd(minimumFraction, '0');
  const point = pattern.decimalPoint || fractionalDigits.length ? '.' : '';
  const magnitude = String(Math.abs(exponent)).padStart(exponentDigits, '0');
  return integer + point + fractionalDigits + 'E' + (exponent < 0 ? '-' : '') + magnitude;
}

/** Original formatting from Java SE 21 DecimalFormat, “Patterns” and
 * “Special Pattern Characters”. Counters stay exact during grouping and
 * multiplication, including values beyond the safe integer range.
 * https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/text/DecimalFormat.html
 * PlantUML Sequence, “Message sequence numbering” uses these patterns.
 * https://plantuml.com/sequence-diagram */
export function compileCounterFormat(pattern: string, symbols = counterSymbols()): (value: bigint) => string {
  const tokens = readTokens(pattern);
  const separators = tokens.flatMap((token, index) => !token.quoted && token.character === ';' ? [index] : []);
  if (separators.length > 1) throw new NumberFormatError('Use one positive pattern and at most one negative pattern.');
  const split = separators[0];
  const monetary = tokens.some(token => !token.quoted && token.character === '¤');
  const positive = readDigitPattern(split === undefined ? tokens : tokens.slice(0, split), symbols);
  const negative = split === undefined ? undefined : readDigitPattern(tokens.slice(split + 1), symbols);
  const distinctNegative = negative && (negative.prefix !== positive.prefix || negative.suffix !== positive.suffix);
  const fraction = positive.minimumFraction || positive.decimalPoint ? '.' + '0'.repeat(positive.minimumFraction) : '';
  return value => {
    const negativeValue = value < 0n;
    const magnitude = (negativeValue ? -value : value) * positive.scale;
    const digits = magnitude === 0n && !positive.minimumInteger
      ? '' : magnitude.toString().padStart(positive.minimumInteger, '0');
    const prefix = negativeValue ? distinctNegative ? negative.prefix : symbols.minus + positive.prefix : positive.prefix;
    const suffix = negativeValue && distinctNegative ? negative.suffix : positive.suffix;
    const number = positive.exponentDigits === undefined ? groupDigits(digits, positive.groupSize) + fraction
      : scientificDigits(magnitude, positive, positive.exponentDigits);
    return prefix + symbols.numeric(number, monetary) + suffix;
  };
}
