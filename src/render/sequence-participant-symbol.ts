import { paletteColorNames } from '../colors.js';
import type { FrameStyle, Participant } from '../model.js';
import type { DrawingSurface } from './canvas.js';

type ParticipantSymbol = 'boundary' | 'control' | 'entity';
export const participantSymbolGeometry = { center: 22, radius: 17, boundaryStem: 26, caption: 64, extraHeight: 70 } as const;

/** The visible roster assigns colors after ordering and filtering. */
export function sequenceParticipantColor(index: number): typeof paletteColorNames[number] {
  return paletteColorNames[index % paletteColorNames.length]!;
}

export function sequenceParticipantSymbol(kind: Participant['kind']): ParticipantSymbol | undefined {
  if (kind === 'boundary' || kind === 'control' || kind === 'entity') return kind;
}

/** PlantUML Sequence, “Declaring participant”, gives these Lifelines
 * distinct heads. Their captions and glyphs share the same time axis
 * and participant identity. https://plantuml.com/sequence-diagram */
export function drawSequenceParticipantSymbol(
  canvas: DrawingSurface, kind: ParticipantSymbol, x: number, y: number, key: string, paint: FrameStyle,
): void {
  const { center, radius, boundaryStem } = participantSymbolGeometry;
  const diameter = radius * 2;
  canvas.ellipse({ x, y: y + center }, diameter, diameter, `${key}:symbol`, false,
    { fill: paint.background ?? 'none', outline: paint, fillStyle: paint.fill });
  switch (kind) {
    case 'boundary':
      canvas.line([{ x: x - boundaryStem, y: y + 5 }, { x: x - boundaryStem, y: y + 39 }], `${key}:stem`, false, paint);
      canvas.line([{ x: x - boundaryStem, y: y + center }, { x: x - radius, y: y + center }], `${key}:arm`, false, paint);
      break;
    case 'control':
      // The direction mark keeps its own pen when the circular outline
      // is hidden. See the silhouette in PlantUML Sequence, “Declaring
      // participant”.
      // https://plantuml.com/sequence-diagram#declaring-participant
      canvas.line([
        { x: x + 17, y: y + 12 }, { x: x + 5, y: y + 5 }, { x: x + 17, y: y - 2 },
      ], `${key}:direction`, false, { color: paint.color });
      break;
    case 'entity':
      canvas.line([{ x: x - 22, y: y + 44 }, { x: x + 22, y: y + 44 }], `${key}:base`, false, paint);
      break;
  }
}
