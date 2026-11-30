import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { DiagramError } from '../diagnostics.js';
import { checkBundledGraphviz } from './bundled-graphviz.js';
import { readGraphvizPlain } from './graphviz-plain.js';
import { findLayoutProgram, runLocalLayout } from './local-layout-process.js';

/** An explicit local execution capability for the SDK/server host. */
export interface GraphvizProcessOptions {
  executable: string;
  fallback?: 'error' | 'available';
  timeoutMs?: number;
  maxOutputBytes?: number;
  cacheKey?: string;
}

export class GraphvizProcessError extends DiagramError {
  constructor(code: string, message: string, hint: string) {
    super([{ severity: 'error', code: 'graphviz-' + code, path: 'layoutOptions.engine', message, hint }]);
    this.name = 'GraphvizProcessError';
  }
}

export function graphvizProcessOptions(input: GraphvizProcessOptions) {
  if (typeof input?.executable !== 'string' || !input.executable.trim() || input.executable.includes('\0'))
    throw new RangeError('Graphviz executable must be a nonempty local program path or PATH name.');
  if (input.fallback !== undefined && input.fallback !== 'error' && input.fallback !== 'available')
    throw new RangeError('Graphviz fallback must be error or available.');
  const timeoutMs = input.timeoutMs ?? 30_000, maxOutputBytes = input.maxOutputBytes ?? 32_000_000;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2_147_483_647)
    throw new RangeError('Graphviz timeoutMs must be a positive integer up to 2147483647.');
  if (!Number.isInteger(maxOutputBytes) || maxOutputBytes < 1 || maxOutputBytes > 64_000_000)
    throw new RangeError('Graphviz maxOutputBytes must be a positive integer up to 64000000.');
  if (input.cacheKey !== undefined && typeof input.cacheKey !== 'string')
    throw new RangeError('Graphviz cacheKey must be a string.');
  return { ...input, timeoutMs, maxOutputBytes };
}

function resolveDot(program: string): string {
  return findLayoutProgram(program, () => new GraphvizProcessError('executable', `Cannot execute Graphviz program ${program}.`,
    'Supply an executable dot path with --dot-path /path/to/dot, or select bundled Graphviz.'));
}

export function graphvizProcessIdentity(input: GraphvizProcessOptions) {
  const { executable: requestedExecutable, timeoutMs, maxOutputBytes, cacheKey, fallback: policy = 'error' } = graphvizProcessOptions(input);
  const common = { requestedExecutable, timeoutMs, maxOutputBytes, fallbackPolicy: policy, ...(cacheKey === undefined ? {} : { cacheKey }) };
  let executable: string;
  let fallback = false;
  try { executable = resolveDot(requestedExecutable); }
  catch (error) {
    if (policy === 'error') throw error;
    fallback = true;
    try { executable = resolveDot('dot'); }
    catch { return { ...common, kind: 'wasm' as const, fallback }; }
  }
  return { ...common, kind: 'process' as const, executable, realPath: realpathSync(executable),
    sha256: createHash('sha256').update(readFileSync(executable)).digest('hex'), fallback };
}

export type NativeGraphviz = Extract<ReturnType<typeof graphvizProcessIdentity>, { kind: 'process' }>;
export function runGraphvizProcess(identity: NativeGraphviz, args: string[], dot = '') {
  return runLocalLayout(identity.executable,args,dot,identity,(code,message) =>
    new GraphvizProcessError(code, 'Graphviz process failed. ' + message,
      'Check the local dot installation and plain output support, or adjust the configured process limits.'));
}

export function invalidGraphvizOutput(message = 'Graphviz returned malformed plain layout output.'): never {
  throw new GraphvizProcessError('output',message,'Choose a working dot executable with plain layout output support.');
}

/** Exercise both executable identity and the selected dot layout plugin.
 * https://graphviz.org/doc/info/command.html */
export async function checkGraphviz(options: GraphvizProcessOptions) {
  const identity = graphvizProcessIdentity(options);
  if (identity.kind === 'wasm') return { ...identity, ...await checkBundledGraphviz() };
  const { stdout,stderr } = await runGraphvizProcess(identity,['-V']);
  const { stdout: raw } = await runGraphvizProcess(identity,['-Kdot','-Tplain'],'digraph { node[label=""]; unit0 -> unit1; }');
  const output = readGraphvizPlain(raw,invalidGraphvizOutput);
  if (output.positions.size !== 2 || !output.positions.has('unit0') || !output.positions.has('unit1'))
    return invalidGraphvizOutput('Graphviz installation check omitted the requested boxes.');
  return { ...identity, version: (stderr + stdout).trim(), plainLayout: true as const };
}
