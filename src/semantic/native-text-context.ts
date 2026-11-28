import { SemanticDataError, type SemanticDiagnosticCategory } from './resources.js';
import { NativeAuthoringContext } from './native-authoring-context.js';
import type { NativeAuthoringSource } from './native-authoring-types.js';
export interface NativeTextToken {
  kind: 'word' | 'number' | 'string' | 'symbol' | 'newline' | 'eof';
  value: string;
  offset: number;
  end: number;
  line: number;
  column: number;
}
const alpha = (c: string) => c === '_' || (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z');
const digit = (c: string) => c >= '0' && c <= '9';
const operators = [
  '<|--',
  '--|>',
  '<|..',
  '..|>',
  '->>',
  '-->',
  '<--',
  '*--',
  '--*',
  'o--',
  '--o',
  '..>',
  '<..',
  '--',
  '..',
  '->',
  '<-',
  '::',
];
/**
 * Tokenize the compact native dialect with physical source spans.
 * Wrapper, declaration and arrow spellings use the public PlantUML
 * Class and Sequence syntax guides. Native interpretation happens
 * in the authoring builder after this independent scan.
 * https://plantuml.com/class-diagram
 * https://plantuml.com/sequence-diagram
 */
export class NativeTextContext {
  readonly tokens: NativeTextToken[] = [];
  at = 0;
  constructor(
    readonly text: string,
    readonly work: NativeAuthoringContext,
    readonly sourceName?: string,
  ) {
    work.spend(text.length);
    let i = 0,
      line = 1,
      column = 1;
    const emit = (
      kind: NativeTextToken['kind'],
      value: string,
      start: number,
      row: number,
      col: number,
    ) => {
      work.spend();
      this.tokens.push({ kind, value, offset: start, end: i, line: row, column: col });
    };
    while (i < text.length) {
      const ch = text[i]!,
        start = i,
        row = line,
        col = column;
      if (ch === ' ' || ch === '\t') {
        i++;
        column++;
        continue;
      }
      if (ch === '\r' || ch === '\n') {
        i += ch === '\r' && text[i + 1] === '\n' ? 2 : 1;
        emit('newline', '\n', start, row, col);
        line++;
        column = 1;
        continue;
      }
      if (ch === "'") {
        while (i < text.length && text[i] !== '\r' && text[i] !== '\n') {
          i++;
          column++;
        }
        continue;
      }
      if (ch === '"') {
        i++;
        column++;
        let escaped = false,
          closed = false;
        while (i < text.length) {
          const c = text[i]!;
          if (c === '\n' || c === '\r') break;
          i++;
          column++;
          if (!escaped && c === '"') {
            closed = true;
            break;
          }
          if (!escaped && c === '\\') escaped = true;
          else escaped = false;
        }
        if (!closed)
          this.fail(
            { kind: 'string', value: '', offset: start, end: i, line: row, column: col },
            'malformed-transport',
            'native-text-string',
            'Close the quoted string on the same physical line;use JSON escapes for newlines.',
          );
        let value: string;
        try {
          value = JSON.parse(text.slice(start, i));
        } catch {
          this.fail(
            { kind: 'string', value: '', offset: start, end: i, line: row, column: col },
            'malformed-transport',
            'native-text-string',
            'Use a valid JSON-escaped quoted string.',
          );
        }
        emit('string', value!, start, row, col);
        continue;
      }
      if (alpha(ch) || ch === '@') {
        i++;
        while (i < text.length && (alpha(text[i]!) || digit(text[i]!))) i++;
        column += i - start;
        emit('word', text.slice(start, i), start, row, col);
        continue;
      }
      if (digit(ch)) {
        i++;
        while (digit(text[i] ?? '')) i++;
        if (text[i] === '.' && text[i + 1] !== '.' && digit(text[i + 1] ?? '')) {
          i++;
          while (digit(text[i] ?? '')) i++;
        }
        column += i - start;
        emit('number', text.slice(start, i), start, row, col);
        continue;
      }
      const operator = operators.find((op) => text.startsWith(op, i));
      if (operator) {
        i += operator.length;
        column += operator.length;
        emit('symbol', operator, start, row, col);
        continue;
      }
      i++;
      column++;
      emit('symbol', ch, start, row, col);
    }
    this.tokens.push({ kind: 'eof', value: '', offset: i, end: i, line, column });
  }
  get token() {
    return this.tokens[this.at]!;
  }
  take() {
    this.work.spend();
    return this.tokens[this.at++]!;
  }
  is(value: string) {
    return this.token.kind !== 'string' && this.token.value === value;
  }
  accept(value: string) {
    if (this.is(value)) return this.take();
    return undefined;
  }
  expect(value: string) {
    if (!this.is(value))
      this.fail(
        this.token,
        'malformed-transport',
        'native-text-syntax',
        'Expected ' + value + '.',
      );
    return this.take();
  }
  arrow(supported: readonly string[], code: string, message: string) {
    const token = this.take();
    if (token.kind === 'symbol' && supported.includes(token.value)) return token;
    const recognized =
      token.kind === 'symbol' && token.value !== '::' && operators.includes(token.value);
    this.fail(
      token,
      recognized ? 'unsupported-capability' : 'malformed-transport',
      code,
      recognized ? message : 'Expected a documented relationship/message arrow.',
    );
  }
  identifier() {
    const t = this.token;
    if (t.kind !== 'word' || t.value.startsWith('@'))
      this.fail(
        t,
        'malformed-transport',
        'native-text-alias',
        'Use an explicit identifier alias.',
      );
    return this.take();
  }
  reference() {
    let name = this.identifier().value;
    while (this.accept('::')) name += '::' + this.identifier().value;
    return name;
  }
  label() {
    const t = this.token;
    if (t.kind !== 'word' && t.kind !== 'string')
      this.fail(
        t,
        'malformed-transport',
        'native-text-label',
        'Use an identifier or quoted label.',
      );
    return this.take().value;
  }
  separators() {
    while (this.token.kind === 'newline' || this.is(';')) this.take();
  }
  endStatement() {
    if (
      this.token.kind === 'newline' ||
      this.token.kind === 'eof' ||
      this.is(';') ||
      this.is('}') ||
      this.is('@enduml')
    )
      return;
    const unsupported =
      this.token.kind === 'symbol' && ['<', '>', '<<', '[', '!'].includes(this.token.value);
    this.fail(
      this.token,
      unsupported ? 'unsupported-capability' : 'malformed-transport',
      'native-text-statement',
      'Finish the documented statement before this token.',
    );
  }
  source(
    token: NativeTextToken,
    end = this.tokens[Math.max(0, this.at - 1)]?.end ?? token.end,
  ): NativeAuthoringSource {
    return {
      ...(this.sourceName ? { name: this.sourceName } : {}),
      offset: token.offset,
      line: token.line,
      column: token.column,
      endOffset: end,
    };
  }
  fail(
    token: NativeTextToken,
    category: SemanticDiagnosticCategory,
    code: string,
    message: string,
  ): never {
    throw new SemanticDataError([
      {
        severity: 'error',
        category,
        code,
        path: '/text',
        message,
        hint: 'Use the explicit native251 request and recorded native text spellings in docs/native-text-grammar-v1.txt;no partial workspace was returned.',
        source: this.source(token, token.end),
      },
    ]);
  }
}
