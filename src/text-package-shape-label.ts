import { packageStyles, type PackageStyle } from './model.js';
import type { ClassifierLabels } from './text-classifier-labels.js';

const suppressedStencils = ['artifact', 'storage', 'agent'] as const;
export type SuppressedPackageStencil = typeof suppressedStencils[number];
export const suppressedPackageStencil = (token: string): SuppressedPackageStencil | undefined =>
  suppressedStencils.find(style => style === token);

/** PlantUML Class, “Packages style”, uses a single plain stereotype
 * to choose the visible Package stencil. Multiple groups and decorated
 * labels retain their caption role. The selected stencil says nothing
 * about the UML Package membership in UML 2.5.1 §12.2.4.
 * https://plantuml.com/class-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function packageShapeLabel(labels: ClassifierLabels): { value: PackageStyle; offset: number } | undefined {
  if (labels.groupCount !== 1 || labels.spot) return;
  const group = labels.groups[0];
  if (!group || typeof group.label !== 'string') return;
  const token = group.label.trim().toLowerCase();
  const value = packageStyles.find(style => style === token) ?? (suppressedPackageStencil(token) && 'package');
  if (value) return { value, offset: group.contentOffset };
}
