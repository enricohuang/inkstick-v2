import type { Diagram } from '../model.js';
import type { RendererName } from './backend.js';
import { baseAppearance } from './base-appearance.js';

// Excalidraw's muted Sequence ink uses Open Color 1.9.1 gray 600.
// See the pinned palette and license in third_party/open-color.
const muted = { inkstick: '#768295', excalidraw: '#868e96' } as const;

export function sequenceMutedInk(renderer: RendererName, diagram: Pick<Diagram, 'theme' | 'colorScheme'>): string {
  return baseAppearance(diagram.theme, diagram.colorScheme).mutedInk ?? muted[renderer];
}
