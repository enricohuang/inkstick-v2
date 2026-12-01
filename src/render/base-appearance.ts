import type { BackgroundPaint, ColorScheme, Diagram, DiagramTheme } from '../model.js';

import { frameSwatch, type FrameSwatch } from './document-frame.js';
import type { RendererName } from './backend.js';

interface BaseAppearance {
  background: string;
  contrastingInk?: string;
  mutedInk?: string;
  neutralSurface?: string;
  roughness: number;
  patterned: boolean;
}

/** A diagram's base appearance is a paint default shared by renderers.
 * Explicit page and shape paint can override it. Text metrics, seed,
 * and the measured route remain those selected by the renderer. */
const appearances: Record<DiagramTheme, BaseAppearance> = {
  paper: { background: '#fcfaf5', roughness: 1, patterned: true },
  pastel: { background: '#ffffff', roughness: 1, patterned: false },
  blueprint: { background: '#122d48', contrastingInk: '#eff7ff', mutedInk: '#a2bdd4', roughness: 1, patterned: true },
  chalk: { background: '#22352e', contrastingInk: '#f4f4e9', mutedInk: '#afc2b6', roughness: 1.3, patterned: true },
  clean: { background: '#ffffff', roughness: 0, patterned: false },
};

export function baseAppearance(theme: DiagramTheme, scheme?: ColorScheme): BaseAppearance {
  const base = appearances[theme];
  // Blueprint and Chalk bring their own contrasting ink and surface.
  // The neutral dark scheme supplies defaults for the other base themes.
  if (scheme === 'dark' && base.contrastingInk === undefined)
    return { ...base, background: '#1b1b1b', contrastingInk: '#e7e7e7', mutedInk: '#a8a8a8', neutralSurface: '#313139' };
  return base;
}

// Excalidraw's muted guide ink uses Open Color 1.9.1 gray 600.
// The pinned palette and license are in third_party/open-color.
const muted = { inkstick: '#768295', excalidraw: '#868e96' } as const;

export function mutedInkFor(renderer: RendererName, diagram: Pick<Diagram, 'theme' | 'colorScheme'>): string {
  return baseAppearance(diagram.theme, diagram.colorScheme).mutedInk ?? muted[renderer];
}

const classifierAccents = ['blue', 'green', 'violet', 'orange', 'red', 'yellow', 'gray'] as const;

export function themedClassifierSwatch(appearance: BaseAppearance, index: number, renderer: RendererName,
  page: BackgroundPaint = appearance.background, color?: string): FrameSwatch {
  const name = color ?? classifierAccents[index % classifierAccents.length]!;
  const [stroke, panel, pattern] = frameSwatch(name, renderer);
  if (appearance.neutralSurface) {
    // Authored colors keep their ordinary swatch in the neutral scheme.
    return color === undefined ? [pattern, appearance.neutralSurface, pattern] : [stroke, panel, pattern];
  }
  // Dark themes use the lighter palette shade at the perimeter and
  // the darker palette shade in the hatched panel.
  return appearance.contrastingInk ? [pattern, page, stroke] : [stroke, panel, pattern];
}
