import type { SmetanaOptions } from './render/smetana-runtime.js';

/** Configuration from a trusted startup caller. The diagram authoring
 * input supplies engine selection without granting a process capability. */
export function smetanaHostOptions({ jar,javaExecutable,timeoutSeconds }:
  { jar?: string; javaExecutable?: string; timeoutSeconds?: string }): SmetanaOptions | undefined {
  if (jar === undefined) {
    if (javaExecutable !== undefined || timeoutSeconds !== undefined)
      throw new Error('--java-path and --smetana-timeout need --smetana-jar or INKSTICK_SMETANA_JAR.');
    return undefined;
  }
  if (!jar.trim() || jar.includes('\0')) throw new Error('Smetana jar must be a nonempty local file path.');
  if (javaExecutable !== undefined && (!javaExecutable.trim() || javaExecutable.includes('\0')))
    throw new Error('Smetana javaExecutable must be a nonempty local program path or PATH name.');
  const timeoutMs = Number(timeoutSeconds ?? 30) * 1000;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2_147_483_647)
    throw new Error('--smetana-timeout must convert to a positive whole number of milliseconds up to 2147483647.');
  return { jar, javaExecutable, timeoutMs };
}
