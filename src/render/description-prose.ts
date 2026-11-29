import type { DescriptionSection } from '../model.js';
import type { DrawingSurface } from './canvas.js';
import { captionRowsHeight, FONT_SIZE, LINE_HEIGHT, measureCaptionRows, type CaptionRow, type TextMetrics } from './text.js';

interface ProseSection {
  separator: DescriptionSection['separator'];
  title: CaptionRow[];
  body: CaptionRow[];
  height: number;
}

export interface DescriptionProse {
  width: number;
  height: number;
  sections: ProseSection[];
}

const contentLimit = 280;
const titleSize = 15;
export const descriptionInset = 22;

/** PlantUML Deployment “Declaring element” and Use Case “Usecases
 * description” show ordered literal descriptions and separators. A
 * separator still reserves a band when its section has no text.
 * https://plantuml.com/deployment-diagram
 * https://plantuml.com/use-case-diagram */
export function measureDescriptionProse(input: readonly DescriptionSection[], text: TextMetrics): DescriptionProse {
  let width = 0;
  let height = 0;
  const sections = input.map(({ separator, title, rows }) => {
    const heading = title ? measureCaptionRows(title, contentLimit, text, titleSize) : [];
    const body = rows.flatMap(row => measureCaptionRows(row, contentLimit, text));
    for (const row of [...heading, ...body]) width = Math.max(width, row.width ?? 0, text.measure(row.text));
    const blockHeight = Math.max(14, captionRowsHeight(heading) + captionRowsHeight(body)) + 16;
    height += blockHeight;
    return { separator, title: heading, body, height: blockHeight };
  });
  return { width, height, sections };
}

export function drawDescriptionProse(canvas: DrawingSurface, prose: DescriptionProse, id: string,
  left: number, right: number, top: number, options: { align?: 'left' | 'center'; titledSeparator?: boolean } = {}): void {
  const { align = 'left', titledSeparator } = options;
  const center = (left + right) / 2;
  const x = align === 'center' ? center : left;
  for (const [index, section] of prose.sections.entries()) {
    const { separator } = section;
    const captionHeight = captionRowsHeight(section.title);
    const titled = titledSeparator && section.title.length > 0;
    if (separator !== 'none') canvas.group(`data-description-separator="${separator}"`, () => {
      // PlantUML Use Case “Usecases description” places a title in
      // the separator. Split the stroke around its measured width.
      // https://plantuml.com/use-case-diagram
      const y = titled ? top + 7 + captionHeight / 2 : top;
      const gap = titled ? Math.max(...section.title.map(row => row.width ?? 0)) / 2 + 7 : 0;
      const spans: [number, number][] = titled ? [[left, center - gap], [center + gap, right]] : [[left, right]];
      const positions = separator === 'double' ? [y - 1.5, y + 1.5] : [y];
      for (const [span, [from, to]] of spans.entries()) {
        if (to <= from) continue;
        for (const [stroke, at] of positions.entries()) canvas.line([{ x: from, y: at }, { x: to, y: at }],
          `${id}:description:${index}:${stroke}${span ? ':' + span : ''}`, false, {
            ...(separator === 'dotted' && { line: 'dotted' }), ...(separator === 'thin' && { width: 0.75 }),
          });
      }
    });
    let cursor = top + 7;
    const titleAlign = titledSeparator ? 'center' : align;
    for (const [rows, size, at, alignment] of [
      [section.title, titleSize, titleAlign === 'center' ? center : x, titleAlign],
      [section.body, FONT_SIZE, x, align],
    ] as const) {
      for (const row of rows) {
        canvas.text(row.text, at, cursor, size, alignment, { structured: row.structured });
        cursor += row.height ?? LINE_HEIGHT;
      }
    }
    top += section.height;
  }
}
