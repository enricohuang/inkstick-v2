import { sliceSourceSpans, sourceSpanLocation } from '../diagnostics.js';
import { logicalLines, SourceReadError, type PhysicalLine, type ReaderLine } from './source.js';

interface Branch {
  row: ReaderLine;
  mode: 'if' | 'ifdef' | 'ifndef' | 'elseif' | 'else';
  expression?: string;
  body: ProgramNode[];
}

export interface FunctionParameter {
  name: string;
  default?: { expression: string; offset: number };
}

export interface ReturnFunction {
  kind: 'function';
  row: ReaderLine;
  name: string;
  parameters: FunctionParameter[];
  final: boolean;
  body: ProgramNode[];
}

export type ProgramNode =
  | { kind: 'statement'; row: ReaderLine }
  | ReturnFunction
  | { kind: 'conditional'; row: ReaderLine; branches: Branch[]; implicit: boolean }
  | { kind: 'while'; row: ReaderLine; expression: string; body: ProgramNode[] }
  | { kind: 'foreach'; row: ReaderLine; name: string; expression: string; body: ProgramNode[] };

export class ProgramReadError extends SourceReadError {
  constructor(message: string, row: ReaderLine, limited = false, at?: number) {
    const start = at ?? row.raw.length - row.raw.trimStart().length;
    super(message, sourceSpanLocation(row.origins, start) ?? row.location, undefined, limited);
  }
}

const functionDeclaration = /^![ \t]*(?:(final)[ \t]+)?function(?=\s|$)/;
const command = (row: ReaderLine | undefined) => {
  const text = row?.raw.trim() ?? '';
  if (text === '!end function') return 'endfunction';
  if (functionDeclaration.test(text)) return 'function';
  return /^!([A-Za-z][\w]*)(?=\s|$)/.exec(text)?.[1] ?? '';
};
const initialCondition = new Set(['if', 'ifdef', 'ifndef']);
const branchesEnd = ['elseif', 'else', 'endif'];
const strayClosers = new Set(['else', 'elseif', 'endif', 'endwhile', 'endfor', 'endfunction']);

/** PlantUML Preprocessing, “Conditions” and “While loop”.
 * Close lexical blocks before running them. Earlier complete statements
 * remain available for ordered logs and partial preprocessing receipts.
 * https://plantuml.com/preprocessing */
export function readProgram(source: readonly PhysicalLine[]): { nodes: ProgramNode[]; error?: SourceReadError } {
  const rows: ReaderLine[] = [];
  let physicalError: SourceReadError | undefined;
  try {
    for (const line of logicalLines(source)) rows.push(line);
  } catch (error) {
    if (!(error instanceof SourceReadError)) throw error;
    physicalError = error;
  }
  let last = rows.length - 1;
  while (last >= 0 && !rows[last]!.raw.trim()) last--;
  const envelopeClosed = rows[last]?.raw.trim() === '@enduml';
  const nodes: ProgramNode[] = [];
  let index = 0;

  function close(row: ReaderLine, expected: string): void {
    const closer = rows[index];
    if (!closer || command(closer) !== expected)
      throw new ProgramReadError(`Unclosed preprocessing block; expected !${expected}.`, row);
    const text = closer.raw.trim();
    if (text !== '!' + expected && !(expected === 'endfunction' && text === '!end function'))
      throw new ProgramReadError('Block closer takes no arguments.', closer);
    index++;
  }

  // Parameter splits obey the same nested quote/bracket boundaries as
  // authored defaults. Keep each expression's start for later evaluation.
  function readParameters(text: string, row: ReaderLine, opening: number) {
    const delimiters: string[] = [];
    const matching = { '(': ')', '[': ']', '{': '}' } as const;
    const parameters: FunctionParameter[] = [];
    const before = row.raw.length - row.raw.trimStart().length;
    let quote: string | undefined;
    let start = opening + 1;
    let hasDefault = false;
    const names = new Set<string>();

    const add = (end: number) => {
      const slice = text.slice(start, end);
      const first = start + slice.length - slice.trimStart().length;
      const spelling = slice.trim();
      if (!spelling) throw new ProgramReadError('Expected an argument.', row, false, before + first);
      const item = /^(\$?[A-Za-z_]\w*)(?:\s*=\s*(.*))?$/ds.exec(spelling);
      if (!item) throw new ProgramReadError('Expected a parameter name or NAME = DEFAULT.', row);
      const name = item[1]!;
      const expression = item[2];
      if (names.has(name)) throw new ProgramReadError('Duplicate parameter name.', row);
      if (hasDefault && expression === undefined)
        throw new ProgramReadError('Only trailing parameters may have defaults.', row);
      if (parameters.length === 64) throw new ProgramReadError('Call exceeds 64 arguments.', row, true, before + first);
      hasDefault ||= expression !== undefined;
      names.add(name);
      parameters.push({ name, ...(expression !== undefined && {
        default: { expression, offset: before + first + item.indices![2]![0] },
      }) });
    };
    for (let at = start; at < text.length; at++) {
      const char = text[at]!;
      if (quote) {
        if (char === '\\') at++;
        else if (char === quote) quote = undefined;
        continue;
      }
      if (char === "'" || char === '"') {
        quote = char;
        continue;
      }
      if (Object.hasOwn(matching, char)) {
        delimiters.push(matching[char as keyof typeof matching]);
        if (delimiters.length > 40)
          throw new ProgramReadError('Argument nesting exceeds 40 levels.', row, true, before + at);
      } else if (')]}'.includes(char)) {
        if (char === ')' && !delimiters.length) {
          if (parameters.length || text.slice(start, at).trim()) add(at);
          return { parameters, end: at + 1 };
        }
        if (delimiters.pop() !== char) throw new ProgramReadError('Mismatched argument delimiter.', row, false, before + at);
      } else if (char === ',' && !delimiters.length) {
        add(at);
        start = at + 1;
      }
    }
    throw new ProgramReadError('Unclosed preprocessing call.', row, false, before + opening);
  }

  /** PlantUML Preprocessing, “Return function”. An inline !return
   * is a body row at its authored columns, just like a block body.
   * https://plantuml.com/preprocessing */
  function readFunction(text: string, row: ReaderLine, depth: number): ReturnFunction {
    const declaration = functionDeclaration.exec(text)!;
    const header = /^\s+(\$?[A-Za-z_]\w*)\s*/.exec(text.slice(declaration[0].length));
    if (!header) throw new ProgramReadError('Expected a callable name and parameter list.', row);
    const opening = declaration[0].length + header[0].length;
    if (text[opening] !== '(') throw new ProgramReadError('Expected a callable parameter list.', row);
    const { parameters, end } = readParameters(text, row, opening);
    const tail = text.slice(end).trim();
    const body: ProgramNode[] = [];
    if (tail) {
      if (!/^!return\s/.test(tail)) throw new ProgramReadError('Only a return function can use an inline !return.', row);
      const start = row.raw.lastIndexOf(tail);
      const location = sourceSpanLocation(row.origins, start) ?? row.location;
      body.push({ kind: 'statement', row: { raw: tail, location, origins: sliceSourceSpans(row.origins, start, start + tail.length) } });
    } else {
      readInto(body, ['endfunction'], depth + 1);
      close(row, 'endfunction');
    }
    return { kind: 'function', row, name: header[1]!, parameters, final: declaration[1] === 'final', body };
  }

  function readInto(output: ProgramNode[], endings: readonly string[], depth: number): void {
    if (depth > 40) throw new ProgramReadError('Preprocessing blocks exceed 40 nesting levels.',
      rows[index] ?? rows[index - 1]!, true);
    while (index < rows.length) {
      const row = rows[index]!, name = command(row), text = row.raw.trim();
      if (endings.includes(name)) return;
      if (strayClosers.has(name)) throw new ProgramReadError(`Unexpected ${text}.`, row);
      index++;
      if (initialCondition.has(name)) {
        const first: Branch = {
          row, mode: name as 'if' | 'ifdef' | 'ifndef', expression: text.slice(name.length + 1).trim(), body: [],
        };
        const branches = [first];
        readInto(first.body, branchesEnd, depth + 1);
        while (command(rows[index]) === 'elseif') {
          const next = rows[index++]!;
          const branch: Branch = { row: next, mode: 'elseif', expression: next.raw.trim().slice(7).trim(), body: [] };
          branches.push(branch);
          readInto(branch.body, branchesEnd, depth + 1);
        }
        if (command(rows[index]) === 'else') {
          const next = rows[index++]!;
          if (next.raw.trim() !== '!else') throw new ProgramReadError('!else takes no expression.', next);
          const branch: Branch = { row: next, mode: 'else', body: [] };
          branches.push(branch);
          readInto(branch.body, ['endif'], depth + 1);
        }
        const implicit = index === rows.length && envelopeClosed;
        if (!implicit) close(row, 'endif');
        output.push({ kind: 'conditional', row, branches, implicit });
      } else if (name === 'while') {
        const body: ProgramNode[] = [];
        readInto(body, ['endwhile'], depth + 1);
        close(row, 'endwhile');
        output.push({ kind: 'while', row, expression: text.slice(6).trim(), body });
      } else if (name === 'function') {
        output.push(readFunction(text, row, depth));
      } else if (name === 'foreach') {
        const body: ProgramNode[] = [];
        readInto(body, ['endfor'], depth + 1);
        close(row, 'endfor');
        const header = /^!foreach\s+(\$?[A-Za-z_]\w*)\s+in\s+(.+)$/.exec(text);
        if (!header) throw new ProgramReadError('Expected !foreach VARIABLE in ARRAY.', row);
        output.push({ kind: 'foreach', row, name: header[1]!, expression: header[2]!, body });
      } else {
        output.push({ kind: 'statement', row });
      }
    }
  }

  try {
    readInto(nodes, [], 1);
    return { nodes, error: physicalError };
  } catch (error) {
    if (!(error instanceof ProgramReadError)) throw error;
    return { nodes, error: physicalError ?? error };
  }
}
