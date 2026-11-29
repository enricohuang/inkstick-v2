import type { Stereotype } from '../model.js';

export function formatStereotypeLabel(value: Stereotype): string {
  if (typeof value === 'string') return `«${value}»`;
  const label = value.label ?? value.name;
  if (value.delimiters === 'none') return label;
  return value.delimiters === 'angle' ? `<<${label}>>` : `«${label}»`;
}
