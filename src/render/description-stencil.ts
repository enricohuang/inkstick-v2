import type { DescriptionShape, DiagramNode, GraphDiagram } from '../model.js';
import type { DrawingSurface } from './canvas.js';
import { componentGutter, componentView, drawArtifact, drawComponent, stencilBodyPaint } from './component.js';
import { descriptionInset, drawDescriptionProse, measureDescriptionProse } from './description-prose.js';
import type { PlacedNode } from './graph.js';
import { formatStereotypeLabel } from './stereotype-label.js';
import { drawStyledCaption } from './styled-caption.js';
import { escapeXml, LINE_HEIGHT, measureCaptionRows, type TextMetrics } from './text.js';

export function measureDescriptionStencil(node: DiagramNode, shape: DescriptionShape, text: TextMetrics,
  delimiters: GraphDiagram['stereotypeDelimiters']) {
  const style = componentView(node);
  const iconHeader = shape === 'artifact' || shape === 'component' && (style === undefined || style === 'uml2');
  const top = iconHeader ? 42 : 20;
  const lines = [
    ...(node.stereotypes ?? (node.stereotype ? [node.stereotype] : [])).map(value => formatStereotypeLabel(value, delimiters)),
    node.label ?? node.id,
    ...node.constraints.map(value => `{${value}}`),
  ];
  const header = lines.flatMap(value => measureCaptionRows(value, 280, text).map(row => ({ ...row, underline: false })));
  const headerWidth = Math.max(0, ...header.map(row => row.width ?? text.measure(row.text)));
  const headerHeight = header.reduce((height, row) => height + (row.height ?? LINE_HEIGHT), top + 12);
  const prose = node.descriptionSections && measureDescriptionProse(node.descriptionSections, text);
  const width = Math.max(144, Math.max(headerWidth, prose?.width ?? 0) + 2 * descriptionInset) +
    (style === 'uml1' ? componentGutter : 0);
  // An explicitly empty scope has the same header and interior
  // clearance as a scope whose children are placed by graph layout.
  const height = Math.max(72, headerHeight + (prose?.height ?? 0) + (node.container ? 50 : 8));
  return { node, header, width, height, headerHeight, compartments: [], descriptionTop: top,
    ...(shape === 'frame' && { descriptionTab: Math.max(70, headerWidth + 28) }),
    ...(prose && { descriptionProse: prose }) };
}

export function drawDescriptionStencil(canvas: DrawingSurface, placed: PlacedNode, shape: DescriptionShape): void {
  const { node, x, y, width, height, header, headerHeight } = placed;
  const style = componentView(node);
  const paint = stencilBodyPaint(node);
  const tab = placed.descriptionTab === undefined ? undefined : Math.min(width - 12, placed.descriptionTab);
  canvas.group(`data-description-shape="${shape}"`, () => {
    switch (shape) {
      case 'component': return drawComponent(canvas, placed, style ?? 'uml2');
      case 'artifact': return drawArtifact(canvas, placed);
      case 'label':
        if (paint) canvas.frameFill(x, y, width, height, node.id, paint);
        return;
      case 'agent':
      case 'card': return canvas.roundedRectangle(x, y, width, height, shape === 'card' ? 12 : 4, node.id, paint);
      case 'frame':
      case 'rectangle': canvas.rectangle(x, y, width, height, node.id, false, paint);
    }
    if (tab !== undefined) {
      // UML 2.5.1 Annex A, fig. A.1, uses a rectangular frame and a
      // cut-corner name tag. The tab sizes to the measured heading.
      // https://www.omg.org/spec/UML/2.5.1/PDF
      const bottom = y + headerHeight - 5;
      canvas.group('data-description-frame-tab="true"', () => canvas.line([
        { x, y: bottom }, { x: x + tab - 12, y: bottom }, { x: x + tab, y: bottom - 12 }, { x: x + tab, y },
      ], node.id + ':frame-tab'));
    }
  });
  let top = y + placed.descriptionTop!;
  const left = x + (style === 'uml1' ? componentGutter : 0);
  const headingRight = tab === undefined ? x + width : x + tab - 12;
  for (const row of header) {
    drawStyledCaption(canvas, row, left, headingRight, top, 'center', node.style?.background);
    top += row.height ?? LINE_HEIGHT;
  }
  if (placed.descriptionProse) drawDescriptionProse(canvas, placed.descriptionProse, node.id,
    left + descriptionInset, x + width - descriptionInset, y + headerHeight);
  if (node.regionLayout) {
    // UML 2.5.1 §14.2.4.4.1 separates the State header and its Regions.
    // A visual frame can present those same Regions below its heading.
    // https://www.omg.org/spec/UML/2.5.1/PDF
    const dividerY = y + headerHeight + (placed.descriptionProse?.height ?? 0);
    canvas.group(`data-state-region-header="${escapeXml(node.id)}"`, () =>
      canvas.line([{ x, y: dividerY }, { x: x + width, y: dividerY }], node.id + ':region-header'));
  }
}
