import type { Direction } from './model.js';

/** PlantUML Class Diagram, “Change diagram orientation”.
 * The declaration selects the sheet axis. The authored directional
 * hints are expressed in that frame; semantic endpoints never swap.
 * https://plantuml.com/class-diagram#change-diagram-orientation */
export function structuralSheetDirection(source: string): 'right' | 'down' | undefined {
  const found = /^(left to right|top to bottom) direction$/i.exec(source);
  return found ? found[1]!.toLowerCase() === 'left to right' ? 'right' : 'down' : undefined;
}

export const lateralHint: Record<Direction, Direction> = { down: 'right', up: 'left', left: 'up', right: 'down' };
