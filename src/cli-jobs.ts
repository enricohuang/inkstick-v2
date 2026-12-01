import { availableParallelism } from 'node:os';

/** PlantUML Command line, “Execution control”, provides --threads.
 * Inkstick's shared renderer uses a bounded number of async inputs.
 * https://plantuml.com/command-line */
export function cliJobLimit(value: string | undefined): number {
  if (value === undefined) return 1;
  if (value === 'auto') return Math.min(8, availableParallelism());
  const limit = Number(value);
  if (!/^\d+$/.test(value) || limit < 1 || limit > 64)
    throw new Error('--jobs/--threads needs an integer from 1 to 64, or auto.');
  return limit;
}

/** Run independent work in parallel and observe it in selection order.
 * The optional write barrier reserves the output turn even when an
 * earlier job is still planning its file names. Two jobs can lower to
 * the same path through a named envelope or a filesystem alias. */
export async function* orderedCliJobs<Input, Result>(
  inputs: readonly Input[], limit: number,
  run: (input: Input, beforeWrite: () => Promise<void>) => Promise<Result>,
): AsyncGenerator<{ input: Input; result: PromiseSettledResult<Result> }> {
  const active = new Map<number, Promise<PromiseSettledResult<Result>>>();
  let complete: Promise<void> = Promise.resolve();
  let next = 0;
  const launch = () => {
    const index = next++;
    const previous = complete;
    const task = Promise.resolve().then(() => run(inputs[index]!, () => previous));
    const settled = task.then<PromiseSettledResult<Result>, PromiseSettledResult<Result>>(
      value => ({ status: 'fulfilled', value }),
      reason => ({ status: 'rejected', reason }),
    );
    complete = Promise.all([previous, settled]).then(() => {});
    active.set(index, settled);
  };
  for (let count = 0; count < Math.min(limit, inputs.length); count++) launch();
  try {
    for (let index = 0; index < inputs.length; index++) {
      const result = await active.get(index)!;
      active.delete(index);
      yield { input: inputs[index]!, result };
      if (next < inputs.length) launch();
    }
  } finally {
    await Promise.all(active.values());
  }
}
