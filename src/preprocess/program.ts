import { sourceSpanLocation } from '../diagnostics.js';
import { logicalLines, SourceReadError, type PhysicalLine, type ReaderLine } from './source.js';

interface Branch {
  row: ReaderLine;
  mode: 'if' | 'ifdef' | 'ifndef' | 'elseif' | 'else';
  expression?: string;
  body: ProgramNode[];
}

export type ProgramNode =
  | { kind: 'statement'; row: ReaderLine }
  | { kind: 'conditional'; row: ReaderLine; branches: Branch[]; implicit: boolean }
  | { kind: 'while'; row: ReaderLine; expression: string; body: ProgramNode[] }
  | { kind: 'foreach'; row: ReaderLine; name: string; expression: string; body: ProgramNode[] };

export class ProgramReadError extends SourceReadError {
  constructor(message: string, row: ReaderLine, limited = false) {
    const start = row.raw.length - row.raw.trimStart().length;
    super(message, sourceSpanLocation(row.origins, start) ?? row.location, undefined, limited);
  }
}

const command = (row: ReaderLine | undefined) => /^!([A-Za-z][\w]*)(?=\s|$)/.exec(row?.raw.trim() ?? '')?.[1] ?? '';
const initialCondition = new Set(['if', 'ifdef', 'ifndef']);
const branchesEnd = ['elseif', 'else', 'endif'];
const strayClosers = new Set(['else', 'elseif', 'endif', 'endwhile', 'endfor']);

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
    if (closer.raw.trim() !== '!' + expected) throw new ProgramReadError('Block closer takes no arguments.', closer);
    index++;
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
