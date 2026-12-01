import type { DiagramNode } from '../model.js';
import type { DrawingSurface } from './canvas.js';
import type { PlacedNode } from './graph.js';
import { drawMemberVisibility, memberCompartmentHeight, type MeasuredMember } from './members.js';
import { drawStyledCaption } from './styled-caption.js';
import { escapeXml, LINE_HEIGHT, type TextMetrics } from './text.js';

export function localContainerShape(node: DiagramNode): DiagramNode['containerShape'] {
  return node.containerShape ?? (node.kind === 'swimlane' ? 'partition' : undefined);
}

export function measureLocalContainer(node: DiagramNode, header: PlacedNode['header'], text: TextMetrics,
  shape: NonNullable<DiagramNode['containerShape']>, compartments: MeasuredMember[][]) {
  const titleWidth = Math.max(0, ...header.map(row => row.width ?? text.measure(row.text)));
  const titleHeight = header.reduce((height, row) => height + (row.height ?? LINE_HEIGHT), 22);
  const headerHeight = titleHeight + (shape === 'package' ? 18 : 0);
  const bodyHeight = compartments.reduce((height, rows) => height + memberCompartmentHeight(rows), 0);
  const memberWidth = Math.max(0, ...compartments.flat().map(row => (row.width ?? text.measure(row.text)) + row.leadingWidth));
  return { node, header, width: Math.max(144, titleWidth + 48, memberWidth + 40),
    height: headerHeight + bodyHeight + (node.container ? 48 : 0), headerHeight,
    containerTab: Math.max(60, titleWidth + 36), compartments };
}

/** UML 2.5.1 §§15.6.3.1 and 15.6.4.1 describe ActivityPartition
 * membership and notation. Measure the boundary's caption outside
 * the child area. PlantUML Activity, “Grouping” and “Partition”,
 * supply the compact visual alternatives.
 * https://www.omg.org/spec/UML/2.5.1/PDF
 * https://plantuml.com/activity-diagram-beta#772273da3919bcd1 */
export function drawLocalContainer(canvas: DrawingSurface, placed: PlacedNode): void {
  const { x, y, width, height, node, header, headerHeight } = placed;
  const shape = localContainerShape(node)!;
  const style = node.style;
  const tab = Math.min(width - 12, placed.containerTab ?? 60);
  const leftAlignedTab = shape === 'group' || shape === 'partition' || shape === 'package';
  canvas.group(`data-node="${escapeXml(node.id)}" data-kind="${node.kind}" data-container-shape="${shape}"`, () => {
    if (shape === 'package') {
      const fold = y + headerHeight - 18;
      canvas.outline([{ x, y }, { x: x + tab - 12, y }, { x: x + tab, y: fold },
        { x: x + width, y: fold }, { x: x + width, y: y + height }, { x, y: y + height }],
      node.id, false, style);
      canvas.line([{ x, y: fold }, { x: x + tab, y: fold }], node.id + ':tab', false, style);
    } else {
      if (shape === 'card') canvas.roundedRectangle(x, y, width, height, 10, node.id, style, true);
      else canvas.rectangle(x, y, width, height, node.id, false, style);
      if (leftAlignedTab)
        canvas.line([{ x, y: y + headerHeight }, { x: x + tab - 12, y: y + headerHeight },
          { x: x + tab, y: y + headerHeight - 12 }, { x: x + tab, y }], node.id + ':tab', false, style);
      else if (shape === 'card')
        canvas.line([{ x, y: y + headerHeight }, { x: x + width, y: y + headerHeight }], node.id + ':header', false, style);
    }
    let top = y + 11;
    for (const row of header) {
      drawStyledCaption(canvas, row, x + 6, x + (leftAlignedTab ? tab - 12 : width - 6),
        top, 'center', style?.background);
      top += row.height ?? LINE_HEIGHT;
    }
    let sectionTop = y + headerHeight;
    placed.compartments.forEach((rows, index) => {
      if (index > 0 || shape !== 'card')
        canvas.line([{ x, y: sectionTop }, { x: x + width, y: sectionTop }], node.id + ':body-' + index, false, style);
      let rowTop = sectionTop + 7;
      for (const row of rows) {
        canvas.group(`data-member-key="${row.key}"`, () => {
          drawMemberVisibility(canvas, row, x + 20, rowTop, node.id);
          canvas.link(row.link, () => drawStyledCaption(canvas, row, x + 20 + row.leadingWidth, x + width - 20,
            rowTop + (row.captionOffset ?? 0), 'left', style?.background));
        });
        rowTop += row.height ?? LINE_HEIGHT;
      }
      sectionTop += memberCompartmentHeight(rows);
    });
  }, node.link, placed);
}
