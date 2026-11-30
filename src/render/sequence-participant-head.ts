import type { ActorStyle, BackgroundPaint, FrameStyle, Participant } from '../model.js';
import { actorGeometry, drawActor, drawActorVariant } from './actor.js';
import type { RendererName } from './backend.js';
import { defaultNodeBackground, type DrawingSurface, type Point } from './canvas.js';
import { documentFramePaint, documentPaletteStroke } from './document-frame.js';
import { collectionHeadGeometry, drawSequenceCollections } from './sequence-participant-collections.js';
import { drawSequenceParticipantSymbol, participantSymbolGeometry, sequenceParticipantSymbol } from './sequence-participant-symbol.js';

interface HeadGeometry {
  widthPadding: number;
  heightPadding: number;
  nameTop: number;
  stereotypeTop: number;
  captionOffsetX: number;
  createX?: { left: number; right: number };
  createY?: number;
  createBias?: number;
}

const boxed: HeadGeometry = { widthPadding: 0, heightPadding: 22, nameTop: 11, stereotypeTop: 10, captionOffsetX: 0 };
const outline: HeadGeometry = {
  ...boxed,
  heightPadding: participantSymbolGeometry.extraHeight,
  nameTop: participantSymbolGeometry.caption,
  stereotypeTop: participantSymbolGeometry.caption,
  createY: participantSymbolGeometry.center,
  createX: { left: participantSymbolGeometry.radius, right: participantSymbolGeometry.radius },
};
const databaseIcon = { width: 44, height: 48, top: 3, cap: 18 } as const;
const queueCap = 16;

/** PlantUML Sequence, “Declaring participant”. The header silhouette
 * fixes attachment and caption insets. UML 2.5.1 §17.3.4.1 keeps the
 * participant's Lifeline and message occurrence roles independent.
 * https://plantuml.com/sequence-diagram */
export const sequenceHeadGeometry: Record<Participant['kind'], HeadGeometry> = {
  participant: boxed,
  actor: { ...boxed, heightPadding: actorGeometry.labelTop + 6, nameTop: actorGeometry.labelTop,
    stereotypeTop: actorGeometry.labelTop, createX: { left: 18, right: 18 } },
  boundary: { ...outline, createX: { left: participantSymbolGeometry.boundaryStem, right: participantSymbolGeometry.radius } },
  control: outline,
  entity: outline,
  database: { ...outline, createY: databaseIcon.top + databaseIcon.height / 2,
    createX: { left: databaseIcon.width / 2, right: databaseIcon.width / 2 } },
  collections: {
    ...boxed, widthPadding: collectionHeadGeometry.offset, heightPadding: boxed.heightPadding + collectionHeadGeometry.offset,
    captionOffsetX: -collectionHeadGeometry.offset / 2, nameTop: collectionHeadGeometry.caption,
    stereotypeTop: collectionHeadGeometry.caption, createBias: collectionHeadGeometry.offset / 2,
  },
  queue: { ...boxed, widthPadding: queueCap, nameTop: boxed.stereotypeTop },
};

export interface SequenceHeadPalette {
  color: string;
  stroke: string;
  renderer: RendererName;
}

export function drawSequenceParticipantHead(
  canvas: DrawingSurface, kind: Participant['kind'], area: Point & { width: number; height: number; centerX: number },
  key: string, palette: SequenceHeadPalette, paint: FrameStyle, actorStyle?: ActorStyle,
): BackgroundPaint | undefined {
  const center = area.centerX;
  const { background, fill } = paint;
  const hasPaint = Object.values(paint).some(value => value !== undefined);
  const pen = { ...paint, width: paint.width ?? (paint.line === 'bold' ? 4 : undefined) };
  const ink = paint.color && documentPaletteStroke(paint.color, palette.renderer);
  // Use each silhouette's fill operation for both heads and footboxes.
  // A transparent fill leaves the caption on the sheet.
  // PlantUML Sequence, “Declaring participant”, and PlantUML Color.
  // https://plantuml.com/sequence-diagram#declaring-participant
  // https://plantuml.com/color
  if (kind === 'actor') {
    // The actor wears its head paint. Its caption sits on the sheet
    // below the glyph and keeps the sheet's link contrast.
    canvas.group('data-sequence-actor="true"', () => {
      const icon = { x: center - 18, y: area.y, width: 36, height: 56 };
      const actorPaint = { ...pen, color: ink };
      if (!drawActorVariant(canvas, icon, key, actorStyle, actorPaint))
        drawActor(canvas, center, area.y, key, hasPaint ? { paint: actorPaint } : undefined);
    });
    return;
  }
  const symbol = sequenceParticipantSymbol(kind);
  if (symbol) {
    const surface = background ?? (fill && fill !== 'none' ? defaultNodeBackground : undefined);
    drawSequenceParticipantSymbol(canvas, symbol, center, area.y, key,
      { ...pen, color: ink ?? palette.stroke, background: surface });
    return fill === 'none' ? undefined : surface;
  }
  if (kind === 'collections') return drawSequenceCollections(canvas, area, key, palette.color, palette.renderer, pen);
  const style = { ...pen, color: paint.color ?? palette.color, fill: fill ?? 'hachure' } satisfies FrameStyle;
  if (kind === 'database') {
    canvas.cylinder({
      x: center - databaseIcon.width / 2, y: area.y + databaseIcon.top, width: databaseIcon.width,
      height: databaseIcon.height, axis: 'vertical', cap: databaseIcon.cap,
    }, key, style);
    return fill === 'none' ? undefined : background;
  }
  if (kind === 'queue') {
    canvas.cylinder({ ...area, axis: 'horizontal', cap: queueCap }, key, style);
    return documentFramePaint(style, false, palette.renderer).fill;
  }
  const boxPaint = background === undefined && fill === undefined
    ? { ...pen, color: paint.color ?? palette.color, fill: 'solid' as const } : pen;
  canvas.rectangle(area.x, area.y, area.width, area.height, key, false, hasPaint ? boxPaint : undefined);
  if (fill === 'none') return;
  return background ?? (hasPaint && boxPaint.color !== undefined
    ? documentFramePaint(boxPaint, false, palette.renderer).fill : defaultNodeBackground);
}
