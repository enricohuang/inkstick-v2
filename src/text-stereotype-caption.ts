import type { Stereotype } from './model.js';

/** Preserve display spelling independently of the stereotype name.
 * A caption with its own angle delimiters carries them as literal text.
 * PlantUML Class “Notes and stereotypes” and Sequence “Stereotypes and Spots”.
 * https://plantuml.com/class-diagram
 * https://plantuml.com/sequence-diagram */
export function sourceAngleCaption(name: string, authored: string, literal: boolean): Stereotype | undefined {
  if (literal) return { name, label: `<<${authored}>>`, delimiters: 'none' };
  return name === authored ? undefined : { name, label: authored };
}
