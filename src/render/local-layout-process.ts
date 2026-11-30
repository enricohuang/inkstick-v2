import { execFile } from 'node:child_process';
import { accessSync, constants, statSync } from 'node:fs';
import { delimiter, resolve } from 'node:path';

type Failure = (code: string, message: string) => Error;
export interface LayoutProcessLimits { timeoutMs: number; maxOutputBytes: number }

export function findLayoutProgram(program: string, fail: Failure): string {
  const paths = /[/\\]/.test(program) ? [resolve(program)] :
    (process.env.PATH ?? '').split(delimiter).flatMap(directory => {
      const suffixes = process.platform === 'win32' && !/\.[a-z]+$/i.test(program)
        ? (process.env.PATHEXT ?? '.EXE;.CMD;.BAT;.COM').split(';') : [''];
      return suffixes.map(suffix => resolve(directory, program + suffix));
    });
  for (const path of paths) {
    try {
      accessSync(path, constants.X_OK);
      if (statSync(path).isFile()) return path;
    } catch { /* Try the next search directory. */ }
  }
  throw fail('executable', `Cannot execute program ${program}.`);
}

/** Invoke a literal host program with bounded streams and wall time.
 * Steps such as finding a local runtime and choosing flags belong to callers. */
export function runLocalLayout(program: string, args: string[], input: string,
  { timeoutMs, maxOutputBytes }: LayoutProcessLimits, fail: Failure): Promise<{ stdout: string; stderr: string }> {
  return new Promise((success, reject) => {
    const child = execFile(program, args, { shell: false, encoding: 'utf8', timeout: timeoutMs,
      killSignal: 'SIGKILL', maxBuffer: maxOutputBytes, windowsHide: true }, (error, stdout, stderr) => {
      if (!error) { success({ stdout, stderr }); return; }
      const code = error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' ? 'output-limit' : error.killed ? 'timeout' : 'process';
      reject(fail(code, String(stderr || error.message).slice(0, 2000)));
    });
    child.stdin?.on('error', () => { /* execFile reports early process exit. */ });
    child.stdin?.end(input);
  });
}

/** A configured graph may prepare independent scopes concurrently. Bound JVM
 * or native processes per render and stop its queued jobs after a failure. */
export function queueLocalLayouts<I, O>(run: (input: I) => Promise<O>) {
  let pending = Promise.resolve();
  return (input: I): Promise<O> => {
    const result = pending.then(() => run(input));
    pending = result.then(() => undefined);
    void pending.catch(() => undefined);
    return result;
  };
}
