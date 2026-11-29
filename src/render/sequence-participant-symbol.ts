import type { Participant } from '../model.js';
import type { RendererName } from './backend.js';
import type { DrawingSurface } from './canvas.js';
import { documentPaletteStroke } from './document-frame.js';

type ParticipantSymbol = 'boundary' | 'control' | 'entity';
export const participantSymbolGeometry = { center: 22, radius: 17, boundaryStem: 26, caption: 64, extraHeight: 70 } as const;
const participantColors = ['blue', 'green', 'violet', 'orange', 'red', 'yellow', 'gray'] as const;

/** The visible roster assigns colors after ordering and filtering. */
export function sequenceParticipantStroke(index: number, renderer: RendererName): string {
  return documentPaletteStroke(participantColors[index % participantColors.length]!, renderer);
}

export function sequenceParticipantSymbol(kind: Participant['kind']): ParticipantSymbol | undefined {
  if (kind === 'boundary' || kind === 'control' || kind === 'entity') return kind;
}

/** PlantUML Sequence, “Declaring participant”, gives these Lifelines
 * distinct heads. Their captions and glyphs share the same time axis
 * and participant identity. https://plantuml.com/sequence-diagram */
export function drawSequenceParticipantSymbol(
  canvas: DrawingSurface, kind: ParticipantSymbol, x: number, y: number, key: string, color: string,
): void {
  const { center, radius, boundaryStem } = participantSymbolGeometry;
  const diameter = radius * 2;
  canvas.ellipse({ x, y: y + center }, diameter, diameter, `${key}:symbol`, false, { fill: 'none', stroke: color });
  const stroke = { color };
  switch (kind) {
    case 'boundary':
      canvas.line([{ x: x - boundaryStem, y: y + 5 }, { x: x - boundaryStem, y: y + 39 }], `${key}:stem`, false, stroke);
      canvas.line([{ x: x - boundaryStem, y: y + center }, { x: x - radius, y: y + center }], `${key}:arm`, false, stroke);
      break;
    case 'control':
      canvas.line([
        { x: x + 17, y: y + 12 }, { x: x + 5, y: y + 5 }, { x: x + 17, y: y - 2 },
      ], `${key}:direction`, false, stroke);
      break;
    case 'entity':
      canvas.line([{ x: x - 22, y: y + 44 }, { x: x + 22, y: y + 44 }], `${key}:base`, false, stroke);
      break;
  }
}
