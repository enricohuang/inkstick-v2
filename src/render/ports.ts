import type { ElkPort } from 'elkjs/lib/elk-api.js';
import type { BackgroundPaint, DiagramNode, Port, Style, StyleRule, TextStyle } from '../model.js';
import { withTextAppearance } from '../text-appearance.js';
import type { DrawingSurface, Point } from './canvas.js';
import { componentGutter, componentView } from './component.js';
import { matchingGraphTextRules, textFromRules } from './graph-text-rules.js';
import { drawStyledCaption, measureStyledCaption, styledCaptionExtent, type StyledCaptionRow } from './styled-caption.js';
import { escapeXml, wrapMeasured, type TextMetrics } from './text.js';

const portSize = 10;
const captionSize = 13;
const captionLeading = 18;

interface PortCaption {
  lines: string[];
  rows: StyledCaptionRow[];
  width: number;
  height: number;
}

export interface PortView {
  style: Style;
  caption?: PortCaption;
}

export interface PlacedPort extends Port, Point {
  width: number;
  height: number;
  caption?: Point & PortCaption;
  hidden?: boolean;
}

/** Match presentation classes when measuring the square and caption.
 * UML 2.5.1 §11.3.4 defines the Port and its connector reception.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
function portStyle(port: Port, rules: readonly StyleRule[]): Style {
  const matching = matchingGraphTextRules(rules, port, { kind: 'port' });
  const style: Style = {};
  for (const rule of matching) Object.assign(style, rule.style);
  Object.assign(style, port.style);
  const text = withTextAppearance(textFromRules(matching, ['element', 'port']), port.style?.text ?? {});
  return { ...style, ...(Object.keys(text).length && { text }) };
}

function measurePortCaption(port: Port, text: TextMetrics, style?: TextStyle): PortCaption | undefined {
  // UML 2.5.1 §11.3.4 puts the port specification near its square.
  // An omitted display label uses the authored ID in the view. An empty
  // display label reserves no space. Keep both forms distinct in JSON.
  // https://www.omg.org/spec/UML/2.5.1/PDF
  const label = port.label ?? port.id;
  if (!label) return undefined;
  const { size = captionSize, color, contrastBackground, italic } = style ?? {};
  // The port's side sets alignment. Preserve authored line breaks and
  // select any authored face through the caption's inline text spans.
  const alignment = port.side === 'west' ? 'right' : port.side === 'east' ? 'left' : 'center';
  const rows = text.terminal
    ? wrapMeasured(label, 180, text, captionSize).map(line => ({ text: line, width: text.measure(line, captionSize), height: captionLeading }))
    : measureStyledCaption(label, 0, text, { size, color, contrastBackground, italic, alignment }, {}, false);
  return { lines: rows.map(row => row.text), rows, ...styledCaptionExtent(rows) };
}

export function portLayoutInput(
  node: DiagramNode, ids: Map<string, string>, text: TextMetrics, rules: readonly StyleRule[], views: Map<string, PortView>,
): ElkPort[] {
  const owner = ids.get(node.id)!;
  return node.ports.map((port, index) => {
    const id = `${owner}:port-${index}`;
    ids.set(`${node.id}.${port.id}`, id);
    const style = portStyle(port, rules);
    const caption = measurePortCaption(port, text, style.text);
    views.set(id, { style, caption });
    const gutter = port.side === 'west' && componentView(node) === 'uml1' ? componentGutter : 0;
    // ELK 0.12 uses the caption extent to place the outside label independently
    // of the square and connector. A classic Component's west wall starts at
    // its icon gutter, so the offset includes that inset.
    // https://eclipse.dev/elk/reference/options/org-eclipse-elk-portLabels-placement.html
    // https://eclipse.dev/elk/reference/options/org-eclipse-elk-port-borderOffset.html
    return {
      id, width: portSize, height: portSize,
      layoutOptions: {
        'elk.port.side': port.side.toUpperCase(),
        'elk.port.borderOffset': String(port.notation === 'boundary' ? 0 : -portSize / 2 - gutter),
      },
      ...(caption && { labels: [{ text: caption.lines.join('\n'), width: caption.width, height: caption.height }] }),
    };
  });
}

export function placedPorts(
  node: DiagramNode, layout: readonly ElkPort[], position: Point, ids: ReadonlyMap<string, string>, views: ReadonlyMap<string, PortView>,
): PlacedPort[] {
  const located = new Map(layout.map(port => [port.id, port]));
  return node.ports.map(port => {
    const box = located.get(ids.get(`${node.id}.${port.id}`)!);
    if (box?.x === undefined || box.y === undefined) throw new Error(`Layout omitted port "${node.id}.${port.id}".`);
    const x = position.x + box.x;
    const y = position.y + box.y;
    const label = box.labels?.[0];
    const view = views.get(box.id)!;
    const { caption, style } = view;
    return {
      ...port, label: port.label ?? port.id, x, y, width: box.width ?? portSize, height: box.height ?? portSize,
      ...(Object.keys(style).length && { style }),
      ...(label && caption && { caption: { ...caption, x: x + (label.x ?? 0), y: y + (label.y ?? 0) } }),
    };
  });
}

export function drawPorts(canvas: DrawingSurface, owner: string, ports: readonly PlacedPort[], page?: BackgroundPaint): void {
  for (const port of ports) {
    if (port.hidden) continue;
    canvas.group(`data-port-owner="${escapeXml(owner)}" data-port="${escapeXml(port.id)}"`, () => canvas.link(port.link, () => {
      const { text: _text, padding: _padding, margin: _margin, ...square } = port.style ?? {};
      const paint = Object.keys(square).length ? { fill: 'solid' as const, roughness: .2, ...square } : undefined;
      // UML 2.5.1 §11.3.4 anchors the connector to the square. Stroke
      // and fill paint use its existing measured bounds, including for
      // a transparent fill or an explicitly cleared outline.
      // https://www.omg.org/spec/UML/2.5.1/PDF
      canvas.rectangle(port.x, port.y, port.width, port.height, `${owner}.${port.id}`, false, paint);
      const caption = port.caption;
      if (!caption) return;
      const { x, width, rows } = caption;
      let top = caption.y;
      for (const row of rows) {
        if (row.appearance) drawStyledCaption(canvas, row, x, x + width, top, 'left', page);
        else canvas.text(row.text, x, top, captionSize, 'left');
        top += row.height ?? captionLeading;
      }
    }, port));
  }
}
