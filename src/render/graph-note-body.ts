import type { DiagramNode, FrameStyle } from '../model.js';
import { withTextAppearance } from '../text-appearance.js';
import { nodeStereotypeLabels } from '../stereotypes.js';
import type { RendererName } from './backend.js';
import type { DrawingSurface } from './canvas.js';
import { documentFramePaint, documentPaletteStroke } from './document-frame.js';
import type { PlacedNode } from './graph.js';
import { drawStyledCaption, measureStyledCaption, styledCaptionExtent } from './styled-caption.js';
import { escapeXml, LINE_HEIGHT, type TextMetrics } from './text.js';
import { graphNoteFold as fold, type NoteSide } from './graph-note-pointers.js';

const horizontalInset = 20;
const topInset = 12;

export function measureGraphNote(node: DiagramNode, text: TextMetrics, delimiters?: 'guillemet' | 'angle') {
  const caption = [...nodeStereotypeLabels(node, delimiters), node.label ?? node.id, ...node.body].join('\n');
  const appearance = text.terminal ? {} : withTextAppearance(node.style?.text, node.headerTextStyle ?? {});
  const header = measureStyledCaption(caption, 300, text, appearance, {});
  const { width, height } = styledCaptionExtent(header);
  return { node, header, headerHeight: height, compartments: [],
    width: Math.max(156, width + 2 * horizontalInset), height: height + 2 * topInset };
}

/** UML 2.5.1 §7.2.4, Figure 7.2, uses the folded corner for Comment.
 * PlantUML Class, “More on notes”, also offers rectangle and hexagon outlines.
 * The caption inset covers the fold and sloped sides so all outlines have the
 * same measured text rectangle and link bounds.
 * https://www.omg.org/spec/UML/2.5.1/PDF
 * https://plantuml.com/class-diagram */
export function drawGraphNote(canvas: DrawingSurface, note: PlacedNode, renderer: RendererName): void {
  const { x, y, width, height, node, header, notePointer } = note;
  const right = x + width, bottom = y + height, middle = y + height / 2;
  const key = 'graph-note:' + node.id;
  const shape = node.noteShape ?? 'folded';
  const defaultBackground = documentFramePaint({ color: 'yellow', fill: 'solid' }, false, renderer).fill;
  const authoredColor = node.style?.color ?? 'yellow';
  const color = documentPaletteStroke(authoredColor, renderer);
  const style: FrameStyle = { fill: 'solid', ...node.style, color,
    background: node.style?.background ?? defaultBackground };
  const background = style.fill === 'none' ? undefined : style.background;
  const pointerAttrs = notePointer?.routed
    ? ` data-callout-target="${escapeXml(notePointer.of)}" data-callout-side="${notePointer.side}"` : '';
  const wedge = (side: NoteSide, reverse = false) => {
    if (notePointer?.side !== side) return [];
    const [a, b] = notePointer.base;
    return reverse ? [b, notePointer.tip, a] : [a, notePointer.tip, b];
  };
  canvas.group(`data-node="${escapeXml(node.id)}" data-kind="note" data-note-shape="${shape}"${pointerAttrs}`, () => {
    if (shape === 'rectangle') canvas.rectangle(x, y, width, height, key, false, style);
    else if (shape === 'hexagon') canvas.outline([
      { x: x + fold, y }, { x: right - fold, y }, { x: right, y: middle },
      { x: right - fold, y: bottom }, { x: x + fold, y: bottom }, { x, y: middle },
    ], key, false, style);
    else {
      canvas.outline([{ x, y }, ...wedge('top'), { x: right - fold, y }, { x: right, y: y + fold },
        ...wedge('right'), { x: right, y: bottom }, ...wedge('bottom', true), { x, y: bottom },
        ...wedge('left', true)], key, false, style);
      if (style.width !== 0) canvas.line([{ x: right - fold, y }, { x: right - fold, y: y + fold },
        { x: right, y: y + fold }], key + ':fold', false, { color, roughness: style.roughness, width: style.width });
    }
    canvas.withLinkSurface(background, () => {
      let baseline = y + topInset;
      for (const row of header) {
        drawStyledCaption(canvas, row, x + horizontalInset, right - horizontalInset, baseline, 'left', background);
        baseline += row.height ?? LINE_HEIGHT;
      }
    });
  }, node.link, { x, y, width, height });
}
