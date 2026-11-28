export class JsonReadError extends Error {
  constructor(message: string, readonly offset: number, readonly workLimit = false) {
    super(message);
    this.name = 'JsonReadError';
  }
}

export interface JsonReader<T> {
  string(value: string, offset: number): T;
  number(spelling: string, offset: number): T;
  literal(value: boolean | null, offset: number): T;
  array(items: T[], offset: number): T;
  object(entries: { key: string; keyOffset: number; value: T }[], offset: number): T;
}

const numberSyntax = String.raw`-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?`;
const numberAtStart = new RegExp(`^${numberSyntax}`);
export const jsonNumberPattern = new RegExp(`^${numberSyntax}$`);

/** Original reader for RFC 8259 §§3–7, with positioned syntax errors. */
export function readJsonWith<T>(source: string, start: number, reader: JsonReader<T>): { value: T; end: number } {
  let at = start;
  let count = 0;

  const space = () => {
    while (at < source.length && /[\x20\t\r\n]/.test(source[at]!)) at++;
  };
  const fail = (message: string, offset = at): never => {
    throw new JsonReadError(message, offset);
  };
  const string = (): string => {
    const beginning = at++;
    while (at < source.length) {
      const char = source[at++]!;
      if (char === '"') return JSON.parse(source.slice(beginning, at));
      if (char.charCodeAt(0) < 32) fail('Unescaped control character in JSON string.', at - 1);
      if (char !== '\\') continue;
      const escape = source[at++];
      if (escape === 'u') {
        if (!/^[\da-f]{4}$/i.test(source.slice(at, at + 4))) fail('Expected four hexadecimal digits after JSON \\u.', at);
        at += 4;
      } else if (!escape || !'"\\/bfnrt'.includes(escape)) {
        fail('Invalid JSON string escape.', at - 1);
      }
    }
    return fail('Unclosed JSON string.', beginning);
  };

  const value = (depth: number): T => {
    space();
    const beginning = at;
    const char = source[at];
    if (depth > 40) throw new JsonReadError('JSON nesting exceeds 40 levels.', at, true);
    if (++count > 25000) throw new JsonReadError('JSON data exceeds 25000 values.', at, true);
    if (char === '"') return reader.string(string(), beginning);
    if (char === '{' || char === '[') {
      const object = char === '{';
      const close = object ? '}' : ']';
      const entries: { key: string; keyOffset: number; value: T }[] = [];
      const items: T[] = [];
      const finish = () => object ? reader.object(entries, beginning) : reader.array(items, beginning);
      at++;
      space();
      if (source[at] === close) {
        at++;
        return finish();
      }
      while (at < source.length) {
        space();
        let key = '';
        const keyOffset = at;
        if (object) {
          if (source[at] !== '"') fail('Expected a quoted JSON property name.');
          key = string();
          space();
          if (source[at++] !== ':') fail('Expected : after JSON property name.', at - 1);
        }
        const child = value(depth + 1);
        if (object) entries.push({ key, keyOffset, value: child });
        else items.push(child);
        space();
        if (source[at] === close) {
          at++;
          return finish();
        }
        if (source[at] !== ',') fail(`Expected , or ${close} after JSON ${object ? 'property' : 'value'}.`);
        at++;
        space();
        if (source[at] === close) fail('JSON trailing commas are not allowed.');
      }
      return fail(`Unclosed JSON ${object ? 'object' : 'array'}; expected ${close}.`, beginning);
    }
    for (const [literal, data] of [['true', true], ['false', false], ['null', null]] as const) {
      if (!source.startsWith(literal, at)) continue;
      at += literal.length;
      return reader.literal(data, beginning);
    }
    const token = numberAtStart.exec(source.slice(at))?.[0];
    if (token) {
      at += token.length;
      return reader.number(token, beginning);
    }
    return fail('Expected a valid JSON value.');
  };
  return { value: value(0), end: at };
}
