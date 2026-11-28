interface TabRun {
  text: string;
  left: number;
  width: number;
}

/** PlantUML “Newline” defines the source tab control. A tab advances to
 * the next eight-space stop in the active face without drawing a glyph.
 * Starting positions are relative to the caption row, including style spans.
 * https://plantuml.com/newline */
export function positionTabRuns(
  text: string, measure: (run: string) => number, space: number, origin = 0,
): { runs: TabRun[]; end: number } {
  const runs: TabRun[] = [];
  const stop = space * 8;
  let left = origin;
  for (const [index, run] of text.split('\t').entries()) {
    if (index > 0 && stop > 0) left = (1 + Math.floor(left / stop + 1e-10)) * stop;
    if (run.length === 0) continue;
    const width = measure(run);
    runs.push({ text: run, left, width });
    left += width;
  }
  return { runs, end: left };
}
