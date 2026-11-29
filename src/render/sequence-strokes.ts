import type { PageBorder, StrokeStyle } from '../model.js';
import type { RendererName } from './backend.js';
import { pageBorderDash } from './page-border.js';
import { excalidrawStrokePattern } from './vendor/excalidraw.js';

/** The Excalidraw option adapter derives named dash gaps from the pen
 * before its default dash adjustment. Width and array declarations
 * keep their authored units. See the pinned packages/element/src/shape.ts
 * attribution in vendor/excalidraw.ts. */
export function sequenceStroke(renderer: RendererName, style: StrokeStyle = {}, line = style.line): PageBorder {
  const { color, dash: authoredDash, roughness, width } = style;
  const pattern = pageBorderDash({ line, dash: authoredDash });
  const defaultWidth = renderer === 'excalidraw' ? 2 : pattern ? 1.8 : 1.6;
  const base = width ?? (style.line === 'bold' ? 4 : defaultWidth);
  const dash = pattern && renderer === 'excalidraw' && !authoredDash
    ? excalidrawStrokePattern(line === 'dotted', base) : pattern;
  return { color, roughness, dash, width: width ?? (renderer === 'excalidraw' && dash ? base + 0.5 : base) };
}
