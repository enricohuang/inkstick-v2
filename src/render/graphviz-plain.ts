export interface GraphvizPlainLayout {
  width: number;
  height: number;
  positions: Map<string, { x: number; y: number }>;
}

/** Graphviz “Plain” uses unscaled inches measured from the lower left.
 * Read only the owned node identities and centers. Caption/edge tokens
 * can contain quoted or escaped text after the fields used by the reader.
 * https://graphviz.org/docs/outputs/plain/ */
export function readGraphvizPlain(source: string, fail: () => never): GraphvizPlainLayout {
  const lines = source.trim().split(/\r?\n/);
  const [record, scale, rawWidth, rawHeight, ...extra] = lines[0]?.trim().split(/\s+/) ?? [];
  const width = Number(rawWidth) * 72, height = Number(rawHeight) * 72;
  if (record !== 'graph' || !Number.isFinite(Number(scale)) || Number(scale) <= 0 ||
      ![width,height].every(value => Number.isFinite(value) && value >= 0) || extra.length || lines.at(-1)?.trim() !== 'stop')
    return fail();
  const positions = new Map<string, { x: number; y: number }>();
  for (const line of lines.slice(1,-1)) {
    const [kind, name, x, y, w, h] = line.trim().split(/\s+/, 6);
    if (kind === 'edge') continue;
    if (kind !== 'node' || !name || ![x,y,w,h].every(value => Number.isFinite(Number(value)) && Number(value) >= 0) || positions.has(name))
      return fail();
    positions.set(name,{ x: Number(x) * 72, y: height - Number(y) * 72 });
  }
  return { width,height,positions };
}
