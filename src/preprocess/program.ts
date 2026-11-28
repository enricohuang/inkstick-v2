import { sliceSourceSpans, sourceSpanLocation } from '../diagnostics.js';
import { logicalLines, SourceReadError, type PhysicalLine, type ReaderLine } from './source.js';
import { scanCallArguments } from './call-arguments.js';
import { ExpressionFailure } from './expression-failure.js';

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

export interface CallableDefinition {
  kind: 'function' | 'procedure' | 'macro';
  row: ReaderLine;
  name: string;
  parameters: FunctionParameter[];
  final: boolean;
  unquoted: boolean;
  body: ProgramNode[];
}

export type ProgramNode =
  | { kind: 'statement' | 'literal'; row: ReaderLine }
  | CallableDefinition
  | { kind: 'conditional'; row: ReaderLine; branches: Branch[]; implicit: boolean }
  | { kind: 'while'; row: ReaderLine; expression: string; body: ProgramNode[] }
  | { kind: 'foreach'; row: ReaderLine; name: string; expression: string; body: ProgramNode[] };

export class ProgramReadError extends SourceReadError {
  constructor(message: string, row: ReaderLine, limited = false, at?: number) {
    const start = at ?? row.raw.length - row.raw.trimStart().length;
    super(message, sourceSpanLocation(row.origins, start) ?? row.location, undefined, limited);
  }
}

const callableDeclaration = /^![ \t]*((?:(?:final|unquoted)[ \t]+)*)(function|procedure|definelong)(?=\s|$)/;
const command = (row: ReaderLine | undefined) => {
  const text = row?.raw.trim() ?? '';
  if (text === '!end function') return 'endfunction';
  if (text === '!end procedure') return 'endprocedure';
  if (text === '!end definelong') return 'enddefinelong';
  const callable = callableDeclaration.exec(text)?.[2];
  if (callable) return callable;
  return /^!([A-Za-z][\w]*)(?=\s|$)/.exec(text)?.[1] ?? '';
};
const initialCondition = new Set(['if', 'ifdef', 'ifndef']);
const branchesEnd = ['elseif', 'else', 'endif'];
const strayClosers = new Set(['else', 'elseif', 'endif', 'endwhile', 'endfor', 'endfunction', 'endprocedure', 'enddefinelong', 'enddefine']);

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
    const name = command(closer);
    const legacy = expected === 'enddefinelong';
    if (!closer || (name !== expected && !(legacy && name === 'enddefine')))
      throw new ProgramReadError(`Unclosed preprocessing block; expected !${expected}.`, row);
    const text = closer.raw.trim();
    const callable = expected === 'endfunction' || expected === 'endprocedure' || legacy;
    const alias = callable && text === '!end ' + expected.slice(3);
    if (text !== '!' + expected && !alias && !(legacy && text === '!enddefine'))
      throw new ProgramReadError('Block closer takes no arguments.', closer);
    index++;
  }

  function readParameters(text: string, row: ReaderLine, opening: number) {
    const before = row.raw.length - row.raw.trimStart().length;
    let authored: ReturnType<typeof scanCallArguments>;
    try {
      authored = scanCallArguments(text, opening);
    } catch (error) {
      if (!(error instanceof ExpressionFailure)) throw error;
      throw new ProgramReadError(error.message, row, error.limit, before + error.offset);
    }

    const names = new Set<string>();
    let optional = false;
    const parameters: FunctionParameter[] = [];
    for (const argument of authored.args) {
      const { name = argument.text } = argument;
      if (!/^\$?[A-Za-z_]\w*$/.test(name))
        throw new ProgramReadError('Expected a parameter name or NAME = DEFAULT.', row);
      if (names.has(name)) throw new ProgramReadError('Duplicate parameter name.', row);
      if (optional && argument.name === undefined)
        throw new ProgramReadError('Only trailing parameters may have defaults.', row);
      names.add(name);
      if (argument.name !== undefined) {
        optional = true;
        parameters.push({ name, default: { expression: argument.text, offset: before + argument.start } });
      } else {
        parameters.push({ name });
      }
    }
    return { parameters, end: authored.end };
  }

  /** PlantUML Preprocessing, “Return function”. An inline !return
   * is a body row at its authored columns, just like a block body.
   * https://plantuml.com/preprocessing */
  function readCallable(text: string, row: ReaderLine, depth: number): CallableDefinition {
    const declaration = callableDeclaration.exec(text)!;
    const declared = declaration[2] as 'function' | 'procedure' | 'definelong';
    const kind = declared === 'definelong' ? 'macro' : declared;
    const header = /^\s+(\$?[A-Za-z_]\w*)\s*/.exec(text.slice(declaration[0].length));
    if (!header) throw new ProgramReadError('Expected a callable name and parameter list.', row);
    const opening = declaration[0].length + header[0].length;
    const hasParameters = text[opening] === '(';
    if (!hasParameters && kind !== 'macro') throw new ProgramReadError('Expected a callable parameter list.', row);
    if (!hasParameters && opening < text.length)
      throw new ProgramReadError('Expected a callable name and parameter list.', row);
    const { parameters, end } = hasParameters ? readParameters(text, row, opening) : { parameters: [], end: opening };
    const tail = text.slice(end).trim();
    const body: ProgramNode[] = [];
    if (tail) {
      if (kind !== 'function' || !/^!return\s/.test(tail)) throw new ProgramReadError('Only a return function can use an inline !return.', row);
      const start = row.raw.lastIndexOf(tail);
      const location = sourceSpanLocation(row.origins, start) ?? row.location;
      body.push({ kind: 'statement', row: { raw: tail, location, origins: sliceSourceSpans(row.origins, start, start + tail.length) } });
    } else {
      const closer = 'end' + declared;
      // PlantUML Preprocessing, “Migration notes”. A long macro is a
      // normal source block and a zero-argument invocation still has ().
      // https://plantuml.com/preprocessing
      readInto(body, kind === 'macro' ? [closer, 'enddefine'] : [closer], depth + 1);
      close(row, closer);
    }
    const flags = declaration[1]!.trim().split(/\s+/);
    return { kind, row, name: header[1]!, parameters, final: flags.includes('final'),
      unquoted: kind === 'macro' || flags.includes('unquoted'), body };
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
      } else if (name === 'function' || name === 'procedure' || name === 'definelong') {
        output.push(readCallable(text, row, depth));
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
