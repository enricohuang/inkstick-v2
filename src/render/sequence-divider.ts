import type { FillStyle, FrameStyle, SequenceDiagram, SequenceEvent, Style, StyleSelector, TextStyle } from '../model.js';
import type { RendererName } from './backend.js';
import type { DrawingSurface } from './canvas.js';
import { documentFramePaint, documentPaletteStroke } from './document-frame.js';
import { orderedDiagramRules } from './page-style.js';
import { mergeStyles } from './style-merge.js';
import { drawStyledCaption, measureStyledCaption, type StyledCaptionRow } from './styled-caption.js';
import {
  captionRowsHeight, LINE_HEIGHT, measureCaptionRows, type TextMetrics,
} from './text.js';

type Divider = Extract<SequenceEvent, { type: 'divider' }>;
interface DividerDefaults {
  rails?: Style;
  text?: TextStyle;
  badge?: FrameStyle;
  band?: FillStyle;
}

/** PlantUML “Style (or CSS like style)”, Current Working Model.
 * General rules supply caption typography. Explicit divider rules
 * own the double rails, and the badge and band have separate paint.
 * https://plantuml.com/style-evolution */
export function sequenceDividerDefaults(diagram: SequenceDiagram): DividerDefaults {
  const rules = orderedDiagramRules(diagram).filter(({ selector }: { selector: StyleSelector }) =>
    selector.id === undefined && selector.kind === undefined && selector.stereotype === undefined && selector.notation === undefined);
  const from = (...targets: StyleSelector['target'][]) => rules
    .filter(rule => targets.includes(rule.selector.target)).map(rule => rule.style);
  const badgeRules = from('divider-frame');
  return {
    rails: mergeStyles(from('divider')),
    text: mergeStyles(from('element', 'divider'))?.text,
    badge: badgeRules.length ? mergeStyles(badgeRules) ?? {} : undefined,
    band: mergeStyles(from('divider-fill')),
  };
}

export function styleSequenceDivider(event: Divider, defaults: DividerDefaults): Divider {
  const { rails, text, badge, band } = defaults;
  if (!rails && !text && !badge && !band) return event;
  const appearance = mergeStyles([rails, event.style]);
  const textStyle = mergeStyles([text && { text }, event.style?.text && { text: event.style.text }])?.text;
  const { padding, margin, ...stroke } = appearance ?? {};
  return { ...event,
    style: appearance || textStyle ? { ...stroke, text: textStyle } : undefined,
    labelStyle: mergeStyles([badge, event.labelStyle]) ?? badge ?? event.labelStyle,
    bandStyle: mergeStyles([band, event.bandStyle]) ?? event.bandStyle,
  };
}

export interface SequenceDividerRow {
  event: Divider;
  y: number;
  lines: string[];
  captions: StyledCaptionRow[];
  bounds: { x: number; width: number; height: number };
  index?: number;
  page?: number;
}

// Excalidraw's rail uses Open Color 1.9.1 gray 600. See the pinned
// palette and complete license in third_party/open-color.
const railColor = { inkstick: '#768295', excalidraw: '#868e96' } as const;
const dividerFont = 15;

/** PlantUML Sequence, “Divider or separator”. The rails span the
 * measured body, and only the badge wraps around the caption.
 * https://plantuml.com/sequence-diagram */
export function measureSequenceDivider(
  event: Divider, y: number, width: number, text: TextMetrics, label = event.label,
): SequenceDividerRow {
  const appearance = event.style?.text;
  // Wrapping, the badge and its glyphs use the same face. A zero width
  // lifts the width constraint while retaining normal caption spacing.
  const captions = appearance && !text.terminal
    ? measureStyledCaption(label, width - 140, text, {
      size: dividerFont, ...appearance, ...(appearance.wrapWidth === 0 && { wrapWidth: Infinity }),
    }, {})
    : measureCaptionRows(label, width - 140, text, dividerFont);
  const measured = Math.max(0, ...captions.map(row => row.width ?? text.measure(row.text, dividerFont))) + 12;
  return {
    event, y, captions, lines: captions.map(row => row.text),
    bounds: { x: (width - measured) / 2, width: measured, height: captionRowsHeight(captions) },
  };
}

export function drawSequenceDivider(
  canvas: DrawingSurface, row: SequenceDividerRow, width: number, index: number, renderer: RendererName,
): void {
  const { y, bounds, captions, event } = row;
  const { style, labelStyle, bandStyle } = event;
  const key = 'sequence-divider-' + index;
  canvas.group('data-event="divider"', () => {
    if (bandStyle) {
      canvas.frameFill(48, y + 10, width - 96, 4, key + ':band', { fill: 'solid', ...bandStyle });
    } else if (style?.width !== 0) {
      // Legacy rails use a scalar swatch. The badge and band own their
      // independent fills and gradient bounds.
      const rail = {
        color: style?.color === undefined ? railColor[renderer] : documentPaletteStroke(style.color, renderer),
        width: style?.width, line: style?.line, dash: style?.dash, roughness: style?.roughness,
      };
      for (const offset of [10, 14]) {
        canvas.line([{ x: 48, y: y + offset }, { x: width - 48, y: y + offset }], key + ':' + offset, false, rail);
      }
    }
    const badge: FrameStyle = { color: 'gray', fill: 'solid' };
    const background = documentFramePaint(badge, false, renderer).fill;
    if (bounds.height > 0) {
      if (labelStyle) {
        canvas.rectangle(bounds.x, y - 3, bounds.width, bounds.height, key + ':badge', false, { ...badge, background, ...labelStyle });
      } else {
        canvas.roundedRectangle(bounds.x, y - 3, bounds.width, bounds.height, 4, key + ':badge', { ...badge, width: 0 });
      }
    }
    let top = y;
    const surface = labelStyle?.background ?? background;
    for (const caption of captions) {
      canvas.withLinkSurface(surface, () => {
        if (caption.appearance) {
          drawStyledCaption(canvas, caption, bounds.x + 6, bounds.x + bounds.width - 6, top, 'center', surface);
        } else {
          canvas.text(caption.text, width / 2, top, dividerFont, 'center', { structured: caption.structured });
        }
      });
      top += caption.height ?? LINE_HEIGHT;
    }
  });
}
