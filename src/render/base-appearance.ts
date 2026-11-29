import type { BackgroundPaint, DiagramTheme } from '../model.js';

import { frameSwatch, type FrameSwatch } from './document-frame.js';
import type { RendererName } from './backend.js';

interface BaseAppearance {
  background: string;
  contrastingInk?: string;
  mutedInk?: string;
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

export const baseAppearance = (theme: DiagramTheme = 'paper'): BaseAppearance => appearances[theme];

const classifierAccents = ['blue', 'green', 'violet', 'orange', 'red', 'yellow', 'gray'] as const;

export const classifierAccent = (index: number) => classifierAccents[index % classifierAccents.length]!;

export function themedClassifierSwatch(appearance: BaseAppearance, name: string, renderer: RendererName,
  page: BackgroundPaint = appearance.background): FrameSwatch {
  const [stroke, panel, pattern] = frameSwatch(name, renderer);
  // Dark pages use the lighter palette shade at the outer perimeter.
  // The darker palette shade supplies the sketch hatch inside the box.
  return appearance.contrastingInk ? [pattern, page, stroke] : [stroke, panel, pattern];
}
