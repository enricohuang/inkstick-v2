import { colorHex } from '../colors.js';
import type { BackgroundPaint, FrameStyle } from '../model.js';
import type { RendererName } from './backend.js';

export type DocumentFramePattern = Exclude<NonNullable<FrameStyle['fill']>, 'solid' | 'none'>;
export type FrameSwatch = readonly [stroke: string, background: BackgroundPaint, pattern: string];
const inkstick: Record<string, FrameSwatch> = {
  red: ['#a64b51','#fceff0','#e8b6bc'], blue: ['#315d91','#edf5ff','#a9c8e9'], green: ['#327560','#edf8ef','#a1ceac'],
  yellow: ['#91772f','#fffae5','#e9d78c'], orange: ['#976133','#fff3e5','#e9c092'], violet: ['#7652a0','#f4effc','#c9b4e8'],
  gray: ['#566478','#f0f3f6','#c2cbd7'],
};

// Selected Open Color shades from Excalidraw COLOR_PALETTE at ed10ac7d.
// https://github.com/excalidraw/excalidraw/blob/ed10ac7dca7e40f3f4a31269b4bfba980d0db41e/packages/common/src/colors.ts
// Attribution and complete MIT texts are in THIRD_PARTY_NOTICES.md.
const excalidraw: Record<string, readonly [stroke: string, fill: string]> = {
  red: ['#e03131','#ffc9c9'], blue: ['#1971c2','#a5d8ff'], green: ['#2f9e44','#b2f2bb'], yellow: ['#f08c00','#ffec99'],
  orange: ['#e8590c','#ffd8a8'], violet: ['#6741d9','#d0bfff'], gray: ['#343a40','#ced4da'],
};

function tint(color: string, white: number): string {
  const tintChannel = (at: number) => {
    const channel = parseInt(color.slice(at, at + 2), 16);
    return Math.round(channel + (255 - channel) * white).toString(16).padStart(2, '0');
  };
  return '#' + tintChannel(1) + tintChannel(3) + tintChannel(5) + color.slice(7);
}

export function frameSwatch(name: string, renderer: RendererName): FrameSwatch {
  if (renderer === 'inkstick' && Object.hasOwn(inkstick, name)) return inkstick[name]!;
  if (renderer === 'excalidraw' && Object.hasOwn(excalidraw, name)) {
    const [stroke, fill] = excalidraw[name]!;
    return [stroke, fill, fill];
  }
  const literal = colorHex(name)!;
  return [literal, tint(literal, 0.92), tint(literal, 0.6)];
}

export const documentPaletteStroke = (color: string, renderer: RendererName): string => frameSwatch(color, renderer)[0];

function visibleColor(color: BackgroundPaint | undefined): boolean {
  return color !== undefined && (typeof color !== 'string' || !/^#[0-9a-f]{6}00$/i.test(colorHex(color)!));
}

/** Stroke settings affect an existing outline. Width, dashes and a
 * gradient alone do not create a box around unframed document text. */
export function hasDocumentFrame(style: FrameStyle | undefined): boolean {
  return Boolean(style && (visibleColor(style.background) || visibleColor(style.color) || (style.fill && style.fill !== 'none')));
}

export function documentFramePaint(style: FrameStyle, legend: boolean, renderer: RendererName,
  colors: FrameSwatch = frameSwatch(style.color ?? (legend ? 'gray' : 'transparent'), renderer)) {
  const [edge, background, patternInk] = colors;
  const stroke = style.width === 0 ? undefined : style.strokeGradient ?? edge;
  const pattern = style.fill !== 'none' && style.fill !== 'solid' ? style.fill : undefined;
  const underlay = style.fill === 'solid' || (pattern && renderer === 'inkstick') ? background : undefined;
  const fill = style.fill === 'none' ? undefined : style.background ?? underlay;
  const hatch = pattern && {
    kind: pattern,
    ink: renderer === 'excalidraw' && style.background === undefined && pattern !== 'dots' && typeof background === 'string'
      ? background : patternInk,
    width: renderer === 'excalidraw' ? (style.width === 0 ? 2 : style.width ?? (style.line === 'bold' ? 4 : 2)) / 2 : 0.6,
  };
  return { stroke, fill, hatch };
}

export function visibleFrameStroke(stroke: BackgroundPaint | undefined): boolean {
  return stroke !== undefined && (typeof stroke === 'string' ? visibleColor(stroke) : visibleColor(stroke.from) || visibleColor(stroke.to));
}
