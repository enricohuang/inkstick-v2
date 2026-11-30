import { createHash } from 'node:crypto';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DiagramError } from '../diagnostics.js';
import { findLayoutProgram, runLocalLayout } from './local-layout-process.js';

/** Host capability for an existing local runtime. It is supplied by the
 * caller outside diagram text and edition-specific model data. */
export interface SmetanaOptions {
  jar: string;
  javaExecutable?: string;
  timeoutMs?: number;
  maxOutputBytes?: number;
  cacheKey?: string;
}

export class SmetanaError extends DiagramError {
  constructor(code: string, message: string, hint = 'Supply a compatible local Smetana runtime through RenderOptions.smetana.') {
    super([{ severity: 'error', code: 'smetana-' + code, path: 'layoutOptions.engine', message, hint }]);
    this.name = 'SmetanaError';
  }
}

const bridge = fileURLToPath(new URL('../../assets/inkstick-smetana-bridge.jar', import.meta.url));
const digest = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
const pathValue = (value: unknown): value is string => typeof value === 'string' && Boolean(value.trim()) && !value.includes('\0');
function limit(value: number, maximum: number, field: string): number {
  if (!Number.isInteger(value) || value < 1 || value > maximum)
    throw new RangeError(`${field} must be a positive integer up to ${maximum}.`);
  return value;
}

export function smetanaIdentity(input: SmetanaOptions) {
  if (!pathValue(input?.jar)) throw new RangeError('Smetana jar must be a nonempty local file path.');
  const javaExecutable = input.javaExecutable ?? 'java';
  if (!pathValue(javaExecutable)) throw new RangeError('Smetana javaExecutable must be a nonempty local program path or PATH name.');
  const timeoutMs = limit(input.timeoutMs ?? 30_000, 2_147_483_647, 'Smetana timeoutMs');
  const maxOutputBytes = limit(input.maxOutputBytes ?? 32_000_000, 64_000_000, 'Smetana maxOutputBytes');
  const { cacheKey } = input;
  if (cacheKey !== undefined && typeof cacheKey !== 'string') throw new RangeError('Smetana cacheKey must be a string.');
  const jar = resolve(input.jar);
  try { if (!statSync(jar).isFile()) throw new Error('Expected a regular file.'); }
  catch { throw new SmetanaError('runtime', `Cannot read the local Smetana runtime ${input.jar}.`); }
  const java = findLayoutProgram(javaExecutable, (_code, message) => new SmetanaError('java', message,
    'Install Java 11 or newer, or supply javaExecutable.'));
  try {
    return { kind: 'smetana' as const, jar, jarRealPath: realpathSync(jar), jarSha256: digest(jar), java,
      javaRealPath: realpathSync(java), javaSha256: digest(java), bridgeSha256: digest(bridge),
      timeoutMs, maxOutputBytes, ...(cacheKey === undefined ? {} : { cacheKey }) };
  } catch { throw new SmetanaError('runtime', 'Cannot read the Smetana runtime, Java executable or Inkstick bridge.'); }
}

export function runSmetana(runtime: ReturnType<typeof smetanaIdentity>, protocol: string) {
  return runLocalLayout(runtime.java, ['-Xmx256m', '-Djava.awt.headless=true', '-jar', bridge, runtime.jar], protocol, runtime,
    (code, message) => new SmetanaError(code, 'Smetana process failed. ' + message,
      'Check Java 11 or newer, the runtime version, and configured process limits.'));
}

interface SmetanaPositions { width: number; height: number; points: Map<string, { x: number; y: number }> }
/** The owned bridge emits Graphviz plain's upward coordinates in inches.
 * The two box names are anonymous indices, even when captions are present.
 * https://graphviz.org/docs/outputs/plain/
 * https://plantuml.com/smetana02 */
export function readSmetanaPositions(output: string): SmetanaPositions {
  const lines = output.trim().split(/\r?\n/);
  const fail = () => { throw new SmetanaError('output', 'Smetana returned malformed measured-box output.'); };
  const head = lines[0]?.split(/\s+/) ?? [];
  if (lines.at(-1) !== 'stop' || head.length !== 4 || head[0] !== 'graph' || head[1] !== '1') return fail();
  const [width,height] = head.slice(2).map(value => Number(value) * 72);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width! < 0 || height! < 0) return fail();
  const points = new Map<string, { x: number; y: number }>();
  for (const row of lines.slice(1,-1)) {
    const [kind,name,...rest] = row.split(/\s+/);
    const [x,y,w,h] = rest.map(value => Number(value) * 72);
    if (kind !== 'node' || !/^unit\d+$/.test(name ?? '') || rest.length !== 4 || points.has(name!) ||
      ![x,y,w,h].every(value => Number.isFinite(value) && value! >= 0)) return fail();
    points.set(name!, { x: x!, y: height! - y! });
  }
  return { width: width!, height: height!, points };
}

export async function checkSmetana(input: SmetanaOptions) {
  const runtime = smetanaIdentity(input);
  const probe = 'inkstick-smetana 1\ngraph TB 24 48\nnode 0 96 48\nnode 1 96 48\nedge 0 1\nstop\n';
  const { stdout } = await runSmetana(runtime, probe);
  const { points } = readSmetanaPositions(stdout);
  const first = points.get('unit0'), second = points.get('unit1');
  if (points.size !== 2 || !first || !second || first.y >= second.y)
    throw new SmetanaError('output', 'Smetana installation check did not place the requested ranked boxes.');
  return { ...runtime, measuredBoxLayout: true as const, version: 'Smetana measured-box bridge v1' };
}
