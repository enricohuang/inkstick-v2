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
  left: number, right: number, top: number, align: 'left' | 'center' = 'left'): void {
  const x = align === 'center' ? (left + right) / 2 : left;
  for (const [index, section] of prose.sections.entries()) {
    const { separator } = section;
    if (separator !== 'none') canvas.group(`data-description-separator="${separator}"`, () => {
      const positions = separator === 'double' ? [top - 1.5, top + 1.5] : [top];
      for (const [stroke, y] of positions.entries()) canvas.line([{ x: left, y }, { x: right, y }],
        `${id}:description:${index}:${stroke}`, false, {
          ...(separator === 'dotted' && { line: 'dotted' }), ...(separator === 'thin' && { width: 0.75 }),
        });
    });
    let cursor = top + 7;
    for (const [rows, size] of [[section.title, titleSize], [section.body, FONT_SIZE]] as const) {
      for (const row of rows) {
        canvas.text(row.text, x, cursor, size, align, { structured: row.structured });
        cursor += row.height ?? LINE_HEIGHT;
      }
    }
    top += section.height;
  }
}
