import { readdir, realpath, stat } from 'node:fs/promises';
import { extname, isAbsolute, parse, relative, resolve } from 'node:path';
import { DiagramError } from './diagnostics.js';

const sourceSuffixes = new Set([
  '.ink', '.json', '.puml', '.pu', '.uml', '.plantuml', '.txt', '.tex', '.java',
  '.htm', '.html', '.c', '.h', '.cpp', '.hpp', '.hh', '.md', '.apt',
]);
const moduleSuffixes = new Set(['.js', '.mjs', '.cjs', '.ts']);
export const hasCliModuleSuffix = (path: string): boolean => moduleSuffixes.has(extname(path).toLowerCase());
const wildcard = /[?*]/;
const portable = (path: string) => path.replaceAll('\\', '/');
const selectionError = (message: string, hint: string) =>
  new DiagramError([{ severity: 'error', code: 'cli', path: '$', message, hint }]);

/** PlantUML Command line, “Wildcards” and “Excluded files”. Translate
 * the three path tokens. A recursive directory token also admits an
 * empty directory prefix. Keep every other path character literal.
 * https://plantuml.com/command-line */
function pathMatcher(pattern: string, questionWildcard = true): (path: string) => boolean {
  const tokens = questionWildcard ? /\*{2,}\/?|[?*]|[^?*]+/gu : /\*{2,}\/?|\*|[^*]+/gu;
  const lexemes = portable(pattern).match(tokens) ?? [];
  const regex = lexemes.map(token => {
    if (token === '?' && questionWildcard) return '[^/]';
    if (token === '*') return '[^/]*';
    if (token.startsWith('**')) return token.endsWith('/') ? '(?:.*/)?' : '.*';
    return token.replace(/[.*+?^$\{\}()|[\]\\]/g, '\\$&');
  }).join('');
  const expression = new RegExp('^' + regex + '$', process.platform === 'win32' ? 'iu' : 'u');
  return path => expression.test(portable(path));
}

async function* walk(
  directory: string, remainingDepth: number, ancestors: ReadonlySet<string> = new Set(),
): AsyncGenerator<string> {
  const identity = await realpath(directory);
  if (ancestors.has(identity)) return;
  // Resolve only along this branch. Two explicit aliases can have
  // different include paths even when they resolve to the same file.
  const ancestry = new Set([...ancestors, identity]);
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    let info: Pick<typeof entry, 'isFile' | 'isDirectory'> = entry;
    if (entry.isSymbolicLink()) {
      try {
        info = await stat(path);
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code === 'ENOENT' || code === 'ELOOP') continue;
        throw error;
      }
    }
    if (info.isFile()) yield path;
    else if (info.isDirectory() && remainingDepth > 0) yield* walk(path, remainingDepth - 1, ancestry);
  }
}

async function expandPattern(absolute: string, preinclude?: string): Promise<string[]> {
  const pattern = portable(absolute);
  const lastPlainSlash = pattern.lastIndexOf('/', pattern.search(preinclude === undefined ? wildcard : /\*/));
  const root = pattern.slice(0, Math.max(portable(parse(absolute).root).length, lastPlainSlash));
  const tail = pattern.slice(lastPlainSlash + 1);
  const depth = tail.includes('**') ? Infinity : tail.split('/').length - 1;
  const matches: string[] = [];
  const selected = pathMatcher(pattern, preinclude === undefined);
  if (preinclude !== undefined && !(await stat(root)).isDirectory())
    throw new Error(`--include pattern needs a directory: ${preinclude}`);
  try {
    for await (const path of walk(root, depth)) {
      if (!selected(path)) continue;
      if (preinclude !== undefined && matches.length >= 1000)
        throw new Error('--include selects more than 1000 files. Split the source-default set.');
      matches.push(path);
    }
  } catch (error) {
    if (preinclude !== undefined || (error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  return matches;
}

/** PlantUML Command line, “Input & preprocessing”. Preincludes in
 * 1.2026.8 recognize star patterns and treat a question mark literally.
 * Repeat spellings are coalesced. Different operands preserve overlapping
 * matches, which may intentionally replay the same configuration rows.
 * https://plantuml.com/command-line */
export async function selectCliIncludes(operands: readonly string[]): Promise<string[]> {
  const files: string[] = [];
  for (const operand of new Set(operands)) {
    const absolute = resolve(portable(operand));
    if (operand.includes('*')) files.push(...(await expandPattern(absolute, operand)).sort());
    else {
      if (!(await stat(absolute)).isFile()) throw new Error(`--include needs a source file or * pattern: ${operand}`);
      files.push(absolute);
    }
  }
  return files;
}

export interface CliInputSelection {
  files: string[];
  batch: boolean;
}

/** Freeze selection and order before rendering or validating any
 * source. Discovery follows each input spelling and excludes by
 * both the supplied absolute path and its current-directory alias. */
export async function selectCliInputs(
  inputs: readonly string[],
  options: { cwd?: string; exclude?: readonly string[]; recursive?: boolean; module?: boolean } = {},
): Promise<CliInputSelection> {
  const cwd = resolve(options.cwd ?? process.cwd());
  const excluded = (options.exclude ?? []).map(pattern => pathMatcher(pattern));
  const files = new Map<string, string>();
  let batch = inputs.length > 1 || excluded.length > 0 || Boolean(options.recursive);
  if (inputs.includes('-')) {
    if (batch) throw selectionError('Stdin cannot be combined with batch inputs, --exclude or --recursive.',
      'Validate stdin by itself, or provide the input paths as arguments.');
    return { files: ['-'], batch: false };
  }
  for (const input of inputs) {
    const absolute = resolve(cwd, portable(input));
    let matches: string[];
    if (wildcard.test(input)) {
      batch = true;
      matches = await expandPattern(absolute);
    } else {
      const info = await stat(absolute);
      matches = [];
      if (info.isFile()) matches.push(absolute);
      else if (info.isDirectory()) {
        batch = true;
        for await (const path of walk(absolute, options.recursive ? Infinity : 0))
          if (options.module ? hasCliModuleSuffix(path) : sourceSuffixes.has(extname(path).toLowerCase())) matches.push(path);
      } else throw selectionError('Input is not a regular file or directory: ' + input, 'Supply a source file or directory.');
    }
    if (!matches.length) throw selectionError(`No source files match input "${input}".`, 'Check the path, pattern or source suffix.');
    for (const path of matches.sort()) {
      const local = relative(cwd, path);
      if (excluded.some(match => match(path) || match(local)) || files.has(path)) continue;
      files.set(path, isAbsolute(input) ? path : local);
    }
  }
  if (!batch) return { files: [...inputs], batch };
  if (!files.size) throw selectionError('No source files remain after exclusions.', 'Adjust --exclude or choose another input.');
  return { files: [...files.values()], batch };
}
