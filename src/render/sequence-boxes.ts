import type { SequenceDiagram, Style } from '../model.js';
import { mergeStyles } from '../style-merge.js';
import type { DrawingSurface } from './canvas.js';
import { shadowDistance, type ShadowSilhouette } from './compact-shadow.js';
import { boxCorners, cornerBoxPath, type BoxCorners } from './corners.js';
import { measureSequenceCaption } from './sequence-caption.js';
import type { SequenceLayout } from './sequence.js';
import { drawStyledCaption, type StyledCaptionRow } from './styled-caption.js';
import { captionRowsHeight, escapeXml, LINE_HEIGHT, type TextMetrics } from './text.js';

type BoxInput = NonNullable<SequenceDiagram['boxes']>[number];
type Lifeline = SequenceLayout['lifelines'][number];

interface BoxScope {
  definition: BoxInput;
  participants: string[];
  ancestors: number[];
}

export interface SequenceParticipantBox {
  participants: string[];
  depth: number;
  x: number;
  y: number;
  width: number;
  height: number;
  lines: string[];
  captionRows: StyledCaptionRow[];
  style?: Style;
}

const captionSize = 15;

/** PlantUML Sequence “Participants encompass” draws participant
 * boxes behind Lifelines. Derive nesting from declared memberships
 * first, so sorting the lifelines and filtering inactive ones preserve
 * the scopes. Equal membership follows declaration order.
 * https://plantuml.com/sequence-diagram */
export function sequenceBoxScopes(boxes: SequenceDiagram['boxes'], lifelines: readonly Lifeline[]): BoxScope[] {
  const visible = new Set(lifelines.map(line => line.participant.id));
  const scopes = (boxes ?? []).flatMap(definition => {
    const participants = definition.participants.filter(id => visible.has(id));
    return participants.length ? [{ definition, participants }] : [];
  });
  const memberships = scopes.map(scope => new Set(scope.definition.participants));
  return scopes.map((scope, index) => ({
    ...scope,
    ancestors: memberships.flatMap((members, parent) => {
      const contained = scope.definition.participants.every(id => members.has(id));
      return contained && (members.size > scope.definition.participants.length ||
        members.size === scope.definition.participants.length && parent < index) ? [parent] : [];
    }),
  }));
}

export function measureSequenceBoxes(scopes: readonly BoxScope[], lifelines: readonly Lifeline[], top: number,
  text: TextMetrics, defaults?: Style) {
  const byId = new Map(lifelines.map(line => [line.participant.id, line]));
  const depth = Math.max(0, ...scopes.map(scope => scope.ancestors.length));
  const measured = scopes.map(scope => {
    const members = scope.participants.map(id => byId.get(id)!);
    const padding = 20 + (depth - scope.ancestors.length) * 10;
    const left = Math.min(...members.map(line => line.x - line.width / 2)) - padding;
    const right = Math.max(...members.map(line => line.x + line.width / 2)) + padding;
    const { label } = scope.definition;
    const style = defaults ? mergeStyles([defaults, scope.definition.style]) : scope.definition.style;
    const captionRows = label ? measureSequenceCaption(label, right - left - 24, text, captionSize, style?.text) : [];
    const header = Math.max(24, captionRowsHeight(captionRows) + 12);
    return { scope, left, width: right - left, style, captionRows, header };
  });
  let clearance = 0;
  const boxes = measured.map(({ scope, left, width, style, captionRows, header }): SequenceParticipantBox => {
    const above = scope.ancestors.reduce((sum, ancestor) => sum + measured[ancestor]!.header, 0);
    clearance = Math.max(clearance, above + header + 12);
    return { x: left, y: top + above, width, height: 0, depth: scope.ancestors.length, participants: scope.participants,
      lines: captionRows.map(row => row.text), captionRows, ...(style && { style }) };
  });
  return { boxes, clearance };
}

export function sizeSequenceBoxes(boxes: readonly SequenceParticipantBox[], lifelines: readonly Lifeline[], bottom: number,
  footboxes: boolean): SequenceParticipantBox[] {
  const byId = new Map(lifelines.map(line => [line.participant.id, line]));
  return boxes.map(box => {
    const footer = footboxes ? Math.max(0, ...box.participants.map(id => byId.get(id)?.headerHeight ?? 0)) : 0;
    return { ...box, height: bottom + footer + 20 - box.y };
  });
}

/** SVG 2 §§13.4–13.5 define fill and stroke independently. A
 * participant box casts only its outline. The box remains a passive
 * background, and its offset leaves the lifelines and captions in place.
 * https://www.w3.org/TR/SVG2/painting.html */
function boxShadow(box: SequenceParticipantBox, corners: BoxCorners): ShadowSilhouette | undefined {
  const distance = shadowDistance(box.style, box);
  if (!distance || box.style?.width === 0) return;
  return { box, distance, fill: false, strokeWidth: box.style?.width, radius: 0,
    ...(corners.radius || corners.cut ? { outline: cornerBoxPath(box, corners) } : {}) };
}

export function sequenceBoxPaintExtent(boxes: readonly SequenceParticipantBox[],
  size: { width: number; height: number }, strokeWidth: number): { width: number; height: number } {
  let { width, height } = size;
  for (const box of boxes) {
    const shadow = boxShadow(box, boxCorners(box, box.style));
    if (!shadow) continue;
    const padding = (shadow.strokeWidth ?? strokeWidth) / 2 + 2;
    width = Math.max(width, Math.ceil(box.x + box.width + shadow.distance + padding));
    height = Math.max(height, Math.ceil(box.y + box.height + shadow.distance + padding));
  }
  return { width, height };
}

export function drawSequenceBoxes(canvas: DrawingSurface, boxes: readonly SequenceParticipantBox[]): void {
  const ordered = boxes.map((box, index) => ({ box, index })).sort((a, b) => a.box.depth - b.box.depth);
  for (const { box, index } of ordered) canvas.group(
    `data-participant-box="${escapeXml(box.participants.join(','))}"`, () => {
      const { x, y, width, height, style, captionRows } = box;
      const corners = boxCorners(box, style);
      const shadow = boxShadow(box, corners);
      if (shadow) canvas.symbolShadow(shadow);
      canvas.rectangle(x, y, width, height, `participant-box-${index}`, false,
        { color: 'gray', fill: 'none', ...style }, undefined, corners);
      let top = y + 6;
      for (const row of captionRows) {
        if (row.appearance) drawStyledCaption(canvas, row, x + 12, x + width - 12, top, 'center', style?.background);
        else canvas.text(row.text, x + width / 2, top, captionSize, 'center', { structured: row.structured });
        top += row.height ?? LINE_HEIGHT;
      }
    });
}
