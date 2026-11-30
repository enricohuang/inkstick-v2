import { instance, type Viz } from '@viz-js/viz';

let runtime: Promise<Viz> | undefined;

export function bundledGraphviz(): Promise<Viz> {
  // Concurrent diagrams share one module instance. Reset a rejected
  // load so a later controlled retry can initialize a fresh instance.
  return runtime ??= instance().catch(error => {
    runtime = undefined;
    throw error;
  });
}

/** Check the pinned WebAssembly build using Graphviz dot's JSON layout
 * output. A version string alone cannot confirm a working layout plugin.
 * https://graphviz.org/docs/outputs/json/ */
export async function checkBundledGraphviz(): Promise<{ kind: 'wasm'; version: string; jsonLayout: true }> {
  const graphviz = await bundledGraphviz();
  const result = graphviz.renderJSON('digraph { holding -> dispatch }', { engine: 'dot' });
  if (!('bb' in result) || !('objects' in result) || !Array.isArray(result.objects) || result.objects.length !== 2)
    throw new Error('Bundled Graphviz installation check omitted graph bounds or nodes.');
  return { kind: 'wasm', version: graphviz.graphvizVersion, jsonLayout: true };
}
