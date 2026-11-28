import { colorHex } from '../colors.js';
import type { BackgroundPaint, FrameStyle } from '../model.js';
import type { RendererName } from './backend.js';

type FramePalette = { outline: Record<string, string>; legendFill: string };

const palettes: Record<RendererName, FramePalette> = {
  inkstick: {
    outline: { red:'#a64b51', blue:'#315d91', green:'#327560', yellow:'#91772f', orange:'#976133', violet:'#7652a0', gray:'#566478' },
    legendFill: '#f0f3f6',
  },
  // Selected Open Color shades from Excalidraw COLOR_PALETTE at ed10ac7d.
  // https://github.com/excalidraw/excalidraw/blob/ed10ac7dca7e40f3f4a31269b4bfba980d0db41e/packages/common/src/colors.ts
  // Attribution and complete MIT texts are in THIRD_PARTY_NOTICES.md.
  excalidraw: {
    outline: { red:'#e03131', blue:'#1971c2', green:'#2f9e44', yellow:'#f08c00', orange:'#e8590c', violet:'#6741d9', gray:'#343a40' },
    legendFill: '#ced4da',
  },
};

function visibleColor(color: BackgroundPaint | undefined): boolean {
  return color !== undefined && (typeof color !== 'string' || !/^#[0-9a-f]{6}00$/i.test(colorHex(color)!));
}

/** Stroke settings affect an existing outline. Width, dashes and a
 * gradient alone do not create a box around unframed document text. */
export function hasDocumentFrame(style: FrameStyle | undefined): boolean {
  return Boolean(style && (visibleColor(style.background) || visibleColor(style.color) || style.fill === 'solid'));
}

export function documentFramePaint(style: FrameStyle, legend: boolean, renderer: RendererName) {
  const palette = palettes[renderer];
  const color = style.color ?? (legend ? 'gray' : 'transparent');
  const scalar = Object.hasOwn(palette.outline, color) ? palette.outline[color]! : color;
  const stroke = style.width === 0 ? undefined : style.strokeGradient ?? scalar;
  const fallback = style.fill === 'solid' && legend ? palette.legendFill : undefined;
  const fill = style.fill === 'none' ? undefined : style.background ?? fallback;
  return { stroke, fill };
}

export function visibleFrameStroke(stroke: BackgroundPaint | undefined): boolean {
  return stroke !== undefined && (typeof stroke === 'string' ? visibleColor(stroke) : visibleColor(stroke.from) || visibleColor(stroke.to));
}
