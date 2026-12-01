interface TabRun {
  text: string;
  left: number;
  width: number;
}

/** PlantUML “Newline” defines the source tab control. A tab advances to
 * the next measured stop in the active face without drawing a glyph.
 * CSS Text Level 3 §4.2 describes the space-based scale and default 8.
 * Starting positions are relative to the caption row, including style spans.
 * https://plantuml.com/newline
 * https://www.w3.org/TR/css-text-3/#tab-size-property */
export function positionTabRuns(
  text: string, measure: (run: string) => number, space: number, origin = 0, columns = 8,
): { runs: TabRun[]; end: number } {
  const runs: TabRun[] = [];
  const stop = space * columns;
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
