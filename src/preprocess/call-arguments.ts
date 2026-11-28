import { ExpressionFailure } from './expression-failure.js';

export interface AuthoredArgument {
  name?: string;
  text: string;
  start: number;
  end: number;
}

const closing = { '(': ')', '[': ']', '{': '}' } as const;

/** Find argument boundaries before interpreting expressions or unquoted display
 * text. Quoted strings and nested brackets preserve embedded commas.
 * PlantUML Preprocessing, “Keyword arguments” and “Unquoted procedure or
 * function”. https://plantuml.com/preprocessing */
export function scanCallArguments(source: string, opening: number): { args: AuthoredArgument[]; end: number } {
  const args: AuthoredArgument[] = [];
  const delimiters: string[] = [];
  let quote: string | undefined;
  let start = opening + 1;

  const add = (end: number) => {
    const slice = source.slice(start, end);
    const text = slice.trim();
    const first = start + slice.length - slice.trimStart().length;
    if (!text) throw new ExpressionFailure('Expected an argument.', first);
    if (args.length === 64) throw new ExpressionFailure('Call exceeds 64 arguments.', first, true);
    const keyword = /^(\$?[A-Za-z_]\w*)\s*=(?!=)\s*/.exec(text);
    if (keyword) {
      args.push({ name: keyword[1], text: text.slice(keyword[0].length), start: first + keyword[0].length, end });
    } else {
      args.push({ text, start: first, end });
    }
  };

  for (let at = start; at < source.length; at++) {
    const char = source[at]!;
    if (quote) {
      if (char === '\\') at++;
      else if (char === quote) quote = undefined;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (Object.hasOwn(closing, char)) {
      delimiters.push(closing[char as keyof typeof closing]);
      if (delimiters.length > 40) throw new ExpressionFailure('Argument nesting exceeds 40 levels.', at, true);
    } else if (')]}'.includes(char)) {
      if (char === ')' && !delimiters.length) {
        if (args.length || source.slice(start, at).trim()) add(at);
        return { args, end: at + 1 };
      }
      if (delimiters.pop() !== char) throw new ExpressionFailure('Mismatched argument delimiter.', at);
    } else if (char === ',' && !delimiters.length) {
      add(at);
      start = at + 1;
    }
  }
  throw new ExpressionFailure('Unclosed preprocessing call.', opening);
}
